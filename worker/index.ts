import { Hono } from "hono";

// Cloudflare Worker entry. Requests to /api/* land here (see `run_worker_first`
// in wrangler.jsonc); every other request is served as a static asset.

// Secrets and vars aren't in the generated `Env`, so declare them here.
type Bindings = Env & {
  GEMINI_API_KEY?: string;
  GEMINI_MODEL?: string;
  ADMIN_TOKEN?: string;
  // Inquiry email alerts (optional). SEND_EMAIL is the Email Service binding in
  // wrangler.jsonc. ALERT_TO is the address that gets the alert: set it as a secret
  // so it stays out of this public repo, and verify it as a destination address in
  // Cloudflare (Email Service). ALERT_FROM must be an address on a domain onboarded
  // to Email Service; it defaults to alerts@atlasodysseytravels.com.
  SEND_EMAIL?: SendEmail;
  ALERT_TO?: string;
  ALERT_FROM?: string;
};

const app = new Hono<{ Bindings: Bindings }>();

app.get("/api/", (c) =>
  c.json({
    name: "Atlas Odyssey",
    status: "ok",
    time: new Date().toISOString(),
  }),
);

// ---------------------------------------------------------------------------
// Live cruise search: Gemini with Google Search grounding.
// ---------------------------------------------------------------------------
// gemini-2.5-flash was shut down on Dec 1, 2026. Grounding with Google Search needs a paid-tier key.
const DEFAULT_MODEL = "gemini-3.8-flash";

const SEARCH_PROMPT = `You are a cruise research assistant. Use Google Search to find real, currently bookable cruise sailings that match the traveller's preferences.

Reply with ONLY a JSON array (no prose, no markdown fences) of 3 to 6 objects with exactly these keys:
- "title": short itinerary name
- "cruiseLine": string
- "ship": string
- "nights": integer
- "departs": departure port, string
- "ports": array of the main ports of call, strings
- "departureMonth": e.g. "March 2027"
- "from": lowest per-person fare in USD as an integer, or null if you could not find one
- "highlight": one sentence on why it suits this traveller
- "url": the page you found it on, or null

Only include sailings you actually found. Never invent ships, dates or prices. If nothing matches, reply [].`;

type GeminiResponse = {
  candidates?: { content?: { parts?: { text?: string }[] } }[];
  error?: { message?: string };
};

type LiveCruise = {
  id: string;
  title: string;
  cruiseLine: string;
  ship: string;
  nights: number;
  departs: string;
  ports: string[];
  departureMonth: string;
  from: number | null;
  highlight: string;
  url: string | null;
};

function parseCruises(text: string): LiveCruise[] {
  // The model sometimes wraps JSON in fences or adds a sentence around it.
  const start = text.indexOf("[");
  const end = text.lastIndexOf("]");
  if (start < 0 || end <= start) return [];
  let raw: unknown;
  try {
    raw = JSON.parse(text.slice(start, end + 1));
  } catch {
    return [];
  }
  if (!Array.isArray(raw)) return [];

  const out: LiveCruise[] = [];
  for (const r of raw.slice(0, 6)) {
    const o = (r ?? {}) as Record<string, unknown>;
    const title = str(o.title, 120);
    const cruiseLine = str(o.cruiseLine, 80);
    if (!title || !cruiseLine) continue;
    const nights = Math.round(Number(o.nights));
    const from = Math.round(Number(o.from));
    const url = str(o.url, 500);
    out.push({
      id: crypto.randomUUID(),
      title,
      cruiseLine,
      ship: str(o.ship, 80),
      nights: nights > 0 && nights < 400 ? nights : 0,
      departs: str(o.departs, 80),
      ports: Array.isArray(o.ports)
        ? o.ports.slice(0, 8).map((p) => str(p, 60)).filter(Boolean)
        : [],
      departureMonth: str(o.departureMonth, 40),
      from: from > 0 && from < 1_000_000 ? from : null,
      highlight: str(o.highlight, 240),
      // Only pass through real web links.
      url: /^https?:\/\//i.test(url) ? url : null,
    });
  }
  return out;
}

app.post("/api/search", async (c) => {
  if (!c.env.GEMINI_API_KEY) {
    return c.json({ error: "Live search isn't configured." }, 503);
  }
  const body = (await c.req.json().catch(() => null)) as { preferences?: unknown } | null;
  const prefs = (body?.preferences ?? {}) as Record<string, unknown>;
  const wants = (
    [
      ["Destination", "destination"],
      ["Departing around", "month"],
      ["Length", "length"],
      ["Guests", "guests"],
      ["Budget", "budget"],
      ["Preferred cruise line", "cruiseLine"],
    ] as const
  )
    .map(([label, key]) => [label, str(prefs[key], MAX.field)] as const)
    .filter(([, v]) => v)
    .map(([label, v]) => `${label}: ${v}`);

  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${c.env.GEMINI_MODEL || DEFAULT_MODEL}:generateContent`,
    {
      method: "POST",
      headers: { "content-type": "application/json", "x-goog-api-key": c.env.GEMINI_API_KEY },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: SEARCH_PROMPT }] },
        contents: [
          {
            role: "user",
            parts: [{ text: wants.length ? wants.join("\n") : "Any popular cruise, any destination." }],
          },
        ],
        tools: [{ google_search: {} }],
      }),
    },
  );
  const data = (await res.json().catch(() => ({}))) as GeminiResponse;
  if (!res.ok) {
    console.error("Gemini error", res.status, data.error?.message);
    // `detail` is Google's own status and message (never the key). It makes setup
    // problems such as a retired model or a missing billing plan diagnosable.
    return c.json(
      {
        error: "Live search is unavailable right now.",
        detail: `${res.status}: ${(data.error?.message ?? "no message").slice(0, 300)}`,
      },
      502,
    );
  }
  const text = (data.candidates?.[0]?.content?.parts ?? []).map((p) => p.text ?? "").join("");
  return c.json({ cruises: parseCruises(text) });
});

// Every cruise request comes through here. Nothing is ever booked automatically:
// each inquiry is a request for the owner to review and book by hand.
type InquiryKind = "search" | "help";

// Created on first use; Workers Builds only runs `wrangler deploy`, not D1 migrations.
const INQUIRIES_SCHEMA = `CREATE TABLE IF NOT EXISTS cruise_inquiries (
  id TEXT PRIMARY KEY,
  received_at TEXT NOT NULL,
  kind TEXT NOT NULL,
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  phone TEXT,
  contact_preference TEXT,
  message TEXT,
  destination TEXT,
  month TEXT,
  length TEXT,
  guests TEXT,
  budget TEXT,
  cruise_line TEXT
)`;

const MAX = { name: 120, email: 200, phone: 40, message: 4000, field: 120 };

function str(v: unknown, max: number): string {
  return typeof v === "string" ? v.trim().slice(0, max) : "";
}

app.post("/api/inquiries", async (c) => {
  let body: Record<string, unknown>;
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: "Invalid request." }, 400);
  }

  // Honeypot field: real visitors never fill it in.
  if (str(body.website, 200)) return c.json({ ok: true });

  const kind = body.kind as InquiryKind;
  if (kind !== "search" && kind !== "help") {
    return c.json({ error: "Invalid request." }, 400);
  }

  const name = str(body.name, MAX.name);
  const email = str(body.email, MAX.email);
  if (!name) return c.json({ error: "Please tell us your name." }, 400);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return c.json({ error: "Please enter a valid email address." }, 400);
  }

  const prefs = (body.preferences ?? {}) as Record<string, unknown>;
  const inquiry = {
    id: crypto.randomUUID(),
    receivedAt: new Date().toISOString(),
    kind,
    name,
    email,
    phone: str(body.phone, MAX.phone),
    contactPreference: str(body.contactPreference, MAX.field),
    message: str(body.message, MAX.message),
    preferences: {
      destination: str(prefs.destination, MAX.field),
      month: str(prefs.month, MAX.field),
      length: str(prefs.length, MAX.field),
      guests: str(prefs.guests, MAX.field),
      budget: str(prefs.budget, MAX.field),
      cruiseLine: str(prefs.cruiseLine, MAX.field),
    },
  };

  // Always log first: Workers Logs is the safety net if the database write fails.
  console.log(JSON.stringify({ event: "inquiry", ...inquiry }));

  try {
    await c.env.DB.batch([
      c.env.DB.prepare(INQUIRIES_SCHEMA),
      c.env.DB.prepare(
        `INSERT INTO cruise_inquiries
           (id, received_at, kind, name, email, phone, contact_preference, message,
            destination, month, length, guests, budget, cruise_line)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      ).bind(
        inquiry.id,
        inquiry.receivedAt,
        inquiry.kind,
        inquiry.name,
        inquiry.email,
        inquiry.phone,
        inquiry.contactPreference,
        inquiry.message,
        inquiry.preferences.destination,
        inquiry.preferences.month,
        inquiry.preferences.length,
        inquiry.preferences.guests,
        inquiry.preferences.budget,
        inquiry.preferences.cruiseLine,
      ),
    ]);
  } catch (err) {
    console.error("Failed to store inquiry", inquiry.id, err);
  }

  // Email the owner in the background so the visitor isn't kept waiting.
  c.executionCtx.waitUntil(sendInquiryAlert(c.env, inquiry));

  return c.json({ ok: true, id: inquiry.id });
});

type Inquiry = {
  id: string;
  receivedAt: string;
  kind: InquiryKind;
  name: string;
  email: string;
  phone: string;
  contactPreference: string;
  message: string;
  preferences: Record<string, string>;
};

const PREF_LABELS: [string, string][] = [
  ["destination", "Destination"],
  ["month", "When"],
  ["length", "Length"],
  ["guests", "Guests"],
  ["budget", "Budget"],
  ["cruiseLine", "Cruise line"],
];

async function sendInquiryAlert(env: Bindings, inquiry: Inquiry): Promise<void> {
  if (!env.SEND_EMAIL || !env.ALERT_TO) return; // Alerts not set up yet.

  const opt = (value: string, label: string) => (value ? `${label}: ${value}` : null);
  const lines = [
    inquiry.kind === "help" ? "New help request from the website." : "New cruise request from the website.",
    "",
    `Name: ${inquiry.name}`,
    `Email: ${inquiry.email}`,
    opt(inquiry.phone, "Phone"),
    opt(inquiry.contactPreference, "Best way to reach them"),
    ...PREF_LABELS.map(([key, label]) => opt(inquiry.preferences[key] ?? "", label)),
    ...(inquiry.message ? ["", "Message:", inquiry.message] : []),
    "",
    `Received ${inquiry.receivedAt} (reference ${inquiry.id}).`,
    "Reply to this email to answer them directly.",
  ].filter((l): l is string => l !== null);

  try {
    await env.SEND_EMAIL.send({
      from: { name: "Atlas Odyssey website", email: env.ALERT_FROM || "alerts@atlasodysseytravels.com" },
      to: env.ALERT_TO,
      replyTo: inquiry.email,
      subject: `New ${inquiry.kind === "help" ? "help request" : "cruise request"} from ${inquiry.name.replace(/\s+/g, " ")}`,
      text: lines.join("\n"),
    });
  } catch (err) {
    // The inquiry is already logged and stored, so a failed alert loses nothing.
    console.error("Failed to send inquiry alert", inquiry.id, err);
  }
}

// Read inquiries: GET /api/inquiries with `Authorization: Bearer <ADMIN_TOKEN>`.
app.get("/api/inquiries", async (c) => {
  const token = c.env.ADMIN_TOKEN;
  if (!token || c.req.header("authorization") !== `Bearer ${token}`) {
    return c.json({ error: "Unauthorized" }, 401);
  }
  await c.env.DB.prepare(INQUIRIES_SCHEMA).run();
  const { results } = await c.env.DB.prepare(
    "SELECT * FROM cruise_inquiries ORDER BY received_at DESC LIMIT 200",
  ).all();
  return c.json({ inquiries: results });
});

app.notFound((c) => c.json({ error: "Not found" }, 404));

export default app;
