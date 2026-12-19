import { Hono } from "hono";

// Cloudflare Worker entry. Requests to /api/* land here (see `run_worker_first`
// in wrangler.jsonc); every other request is served as a static asset.

// Secrets and vars aren't in the generated `Env`, so declare them here.
type Bindings = Env & {
  GEMINI_API_KEY?: string;
  GEMINI_MODEL?: string;
  ADMIN_TOKEN?: string;
  // Spending guards, as plain-text vars. Both fall back to the defaults below.
  SEARCH_MONTHLY_CAP?: string;
  SEARCH_HOURLY_PER_IP?: string;
  // Inquiry email alerts (optional). SEND_EMAIL is the Email Service binding in
  // wrangler.jsonc. ALERT_TO is the address that gets the alert: set it as a secret
  // so it stays out of this public repo, and verify it as a destination address in
  // Cloudflare (Email Service). ALERT_FROM must be an address on a domain onboarded
  // to Email Service; it defaults to alerts@atlasodysseytravels.com.
  SEND_EMAIL?: SendEmail;
  ALERT_TO?: string;
  ALERT_FROM?: string;
  // Optional public reply-to email for client confirmation emails (never falls back to
  // ALERT_TO so the owner's private inbox is never exposed to visitors).
  REPLY_TO?: string;
  // Optional booking calendar link included in client confirmation emails.
  BOOKING_CALL_URL?: string;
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
// Flash-Lite is the cheapest stable model that supports grounding; extracting a few
// sailings from search results doesn't need a bigger one.
const DEFAULT_MODEL = "gemini-3.5-flash-lite";

// Spending guards. Every search that reaches Google costs money, so each one first
// takes a slot from a monthly budget and from a per-visitor hourly budget. Repeat
// searches are answered from a cache and cost nothing.
const DEFAULT_MONTHLY_CAP = 500;
const DEFAULT_HOURLY_PER_IP = 5;
const CACHE_TTL_SECONDS = 24 * 60 * 60;
// Hard ceiling on one reply (thinking tokens included), so one call has a bounded cost.
const MAX_OUTPUT_TOKENS = 2048;

const SEARCH_PROMPT = `You are a cruise research assistant. Use Google Search to find real, currently bookable cruise sailings that match the traveller's preferences.

Reply with ONLY a JSON array (no prose, no markdown fences) of 3 to 5 objects with exactly these keys:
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
  candidates?: {
    content?: { parts?: { text?: string }[] };
    groundingMetadata?: { webSearchQueries?: string[] };
  }[];
  usageMetadata?: unknown;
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

// Created on first use, like the inquiries table.
let searchTablesReady = false;
async function ensureSearchTables(db: D1Database) {
  if (searchTablesReady) return;
  await db.batch([
    db.prepare(
      "CREATE TABLE IF NOT EXISTS search_cache (key TEXT PRIMARY KEY, created_at INTEGER NOT NULL, cruises TEXT NOT NULL)",
    ),
    db.prepare(
      "CREATE TABLE IF NOT EXISTS search_limits (bucket TEXT PRIMARY KEY, count INTEGER NOT NULL)",
    ),
  ]);
  searchTablesReady = true;
}

// Takes one slot from `bucket` unless it already holds `cap`. One atomic statement, so
// simultaneous searches can't push the count past the cap.
async function takeSlot(db: D1Database, bucket: string, cap: number): Promise<boolean> {
  if (cap < 1) return false;
  const row = await db
    .prepare(
      `INSERT INTO search_limits (bucket, count) VALUES (?, 1)
       ON CONFLICT(bucket) DO UPDATE SET count = count + 1 WHERE count < ?
       RETURNING count`,
    )
    .bind(bucket, cap)
    .first();
  return row !== null;
}

async function releaseSlot(db: D1Database, bucket: string) {
  await db
    .prepare("UPDATE search_limits SET count = count - 1 WHERE bucket = ? AND count > 0")
    .bind(bucket)
    .run()
    .catch(() => {});
}

const wholeNumber = (v: string | undefined, fallback: number) => {
  const n = Number(v);
  return v !== undefined && v !== "" && Number.isInteger(n) && n >= 0 ? n : fallback;
};

// Visitors are only ever stored as a short hash, never as an IP address.
async function shortHash(text: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(digest).slice(0, 8)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

app.post("/api/search", async (c) => {
  if (!c.env.GEMINI_API_KEY) {
    return c.json({ error: "Live search isn't configured." }, 503);
  }
  const body = (await c.req.json().catch(() => null)) as { preferences?: unknown } | null;
  const prefs = (body?.preferences ?? {}) as Record<string, unknown>;
  // Number of guests doesn't change which sailings exist, so it's left out. That keeps
  // the cache key (and the prompt) the same for everyone searching the same trip.
  const wants = (
    [
      ["Destination", "destination"],
      ["Departing around", "month"],
      ["Length", "length"],
      ["Budget", "budget"],
      ["Preferred cruise line", "cruiseLine"],
    ] as const
  )
    .map(([label, key]) => [label, str(prefs[key], MAX.field)] as const)
    .filter(([, v]) => v);
  const cacheKey = wants.map(([label, v]) => `${label}=${v.toLowerCase()}`).join("|") || "any";

  const db = c.env.DB;
  const now = new Date();
  const monthBucket = `month:${now.toISOString().slice(0, 7)}`;
  const ipBucket = `ip:${await shortHash(c.req.header("cf-connecting-ip") ?? "unknown")}:${now.toISOString().slice(0, 13)}`;

  // Cache first: a repeated search costs nothing and uses no budget.
  // Any database failure below stops the search instead of letting it run unmetered.
  try {
    await ensureSearchTables(db);
    const hit = await db
      .prepare("SELECT cruises FROM search_cache WHERE key = ? AND created_at > ?")
      .bind(cacheKey, Math.floor(now.getTime() / 1000) - CACHE_TTL_SECONDS)
      .first<{ cruises: string }>();
    if (hit) return c.json({ cruises: JSON.parse(hit.cruises) as LiveCruise[], cached: true });

    const hourlyCap = wholeNumber(c.env.SEARCH_HOURLY_PER_IP, DEFAULT_HOURLY_PER_IP);
    if (!(await takeSlot(db, ipBucket, hourlyCap))) {
      return c.json({ error: "Too many searches. Please try again later." }, 429);
    }
    const monthlyCap = wholeNumber(c.env.SEARCH_MONTHLY_CAP, DEFAULT_MONTHLY_CAP);
    if (!(await takeSlot(db, monthBucket, monthlyCap))) {
      await releaseSlot(db, ipBucket);
      return c.json({ error: "Live search has reached its monthly limit." }, 429);
    }
  } catch (err) {
    console.error("Search guard failed", err);
    return c.json({ error: "Live search is unavailable right now." }, 503);
  }

  const model = c.env.GEMINI_MODEL || DEFAULT_MODEL;
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;
  const init: RequestInit = {
    method: "POST",
    headers: { "content-type": "application/json", "x-goog-api-key": c.env.GEMINI_API_KEY },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: SEARCH_PROMPT }] },
      contents: [
        {
          role: "user",
          parts: [
            {
              text: wants.length
                ? wants.map(([label, v]) => `${label}: ${v}`).join("\n")
                : "Any popular cruise, any destination.",
            },
          ],
        },
      ],
      tools: [{ google_search: {} }],
      generationConfig: { maxOutputTokens: MAX_OUTPUT_TOKENS },
    }),
  };

  let res = await fetch(url, init);
  if (res.status === 500 || res.status === 503) {
    // Google sometimes reports a brief overload; one retry is usually enough.
    await res.body?.cancel();
    await new Promise((resolve) => setTimeout(resolve, 1500));
    res = await fetch(url, init);
  }
  const data = (await res.json().catch(() => ({}))) as GeminiResponse;
  if (!res.ok) {
    console.error("Gemini error", res.status, data.error?.message);
    // A failed request isn't billed, so give the budget slots back.
    await Promise.all([releaseSlot(db, ipBucket), releaseSlot(db, monthBucket)]);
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

  // Logged so the real per-search cost can be read from Workers Logs.
  console.log(
    JSON.stringify({
      event: "search_usage",
      model,
      usage: data.usageMetadata,
      searchQueries: data.candidates?.[0]?.groundingMetadata?.webSearchQueries,
    }),
  );

  const text = (data.candidates?.[0]?.content?.parts ?? []).map((p) => p.text ?? "").join("");
  const cruises = parseCruises(text);
  if (cruises.length > 0) {
    await db
      .prepare("INSERT OR REPLACE INTO search_cache (key, created_at, cruises) VALUES (?, ?, ?)")
      .bind(cacheKey, Math.floor(Date.now() / 1000), JSON.stringify(cruises))
      .run()
      .catch((err) => console.error("Cache write failed", err));
  }
  return c.json({ cruises });
});

// Every cruise request comes through here. Nothing is ever booked automatically:
// each inquiry is a request for the owner to review and book by hand.
type InquiryKind = "search" | "help" | "call" | "quiz";

const INQUIRY_KINDS: Record<InquiryKind, { label: string; heading: string }> = {
  search: { label: "cruise request", heading: "New cruise request from the website." },
  help: { label: "help request", heading: "New help request from the website." },
  call: { label: "15-min call request", heading: "New 15-minute call request from the website." },
  quiz: { label: "cruise quiz match", heading: "New cruise quiz submission from the website." },
};

// Created on first use; Workers Builds only runs `wrangler deploy`, not D1 migrations.
// Keep these exact 14 columns so existing live D1 tables never break without migrations.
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

const SUBSCRIBERS_SCHEMA = `CREATE TABLE IF NOT EXISTS cruise_subscribers (
  id TEXT PRIMARY KEY,
  subscribed_at TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  name TEXT,
  interest TEXT,
  travel_window TEXT,
  source TEXT
)`;

const ALLOWED_EVENTS = new Set([
  "quiz_started",
  "quiz_completed",
  "card_opened",
  "search_fallback_inquiry",
  "call_cta_clicked",
  "deal_opened",
  "guide_unlocked",
  "partner_clicked",
  "destination_opened",
]);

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
  if (!(kind in INQUIRY_KINDS)) {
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

  // Email the owner and send the visitor a confirmation in the background.
  c.executionCtx.waitUntil(
    Promise.allSettled([
      sendInquiryAlert(c.env, inquiry),
      sendClientConfirmation(c.env, inquiry),
    ]),
  );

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

  const meta = INQUIRY_KINDS[inquiry.kind];
  const opt = (value: string, label: string) => (value ? `${label}: ${value}` : null);
  const lines = [
    meta.heading,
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
      subject: `New ${meta.label} from ${inquiry.name.replace(/\s+/g, " ")}`,
      text: lines.join("\n"),
    });
  } catch (err) {
    // The inquiry is already logged and stored, so a failed alert loses nothing.
    console.error("Failed to send inquiry alert", inquiry.id, err);
  }
}

async function sendClientConfirmation(env: Bindings, inquiry: Inquiry): Promise<void> {
  // Only attempt once Email Service is configured; never fall back replyTo to ALERT_TO.
  if (!env.SEND_EMAIL || !env.ALERT_TO) return;

  const firstName = inquiry.name.split(/\s+/)[0] || "there";
  const prefLines = PREF_LABELS.map(([key, label]) =>
    inquiry.preferences[key] ? `- ${label}: ${inquiry.preferences[key]}` : null,
  ).filter((l): l is string => l !== null);

  const lines = [
    `Hi ${firstName},`,
    "",
    "Thanks for reaching out to Atlas Odyssey! I received your request and I'm reviewing it personally.",
    "",
    "Here is what happens next:",
    "- I check real-time cabin availability, current fares, and eligible discounts (resident, past-guest, military, or onboard credit).",
    "- I'll send you clear options and honest recommendations, usually within one business day.",
    "- There is $0 booking or planning fee — you pay the same price as booking direct, and nothing is ever booked without your approval.",
    ...(prefLines.length ? ["", "What you shared:", ...prefLines] : []),
    ...(env.BOOKING_CALL_URL
      ? ["", `Prefer a quick chat? Pick a time for a free 15-minute cruise call: ${env.BOOKING_CALL_URL}`]
      : []),
    "",
    `Reference: ${inquiry.id}`,
    "",
    "Warm regards,",
    "Atlas Odyssey",
    "https://atlasodysseytravels.com",
  ];

  try {
    await env.SEND_EMAIL.send({
      from: { name: "Atlas Odyssey", email: env.ALERT_FROM || "alerts@atlasodysseytravels.com" },
      to: inquiry.email,
      ...(env.REPLY_TO ? { replyTo: env.REPLY_TO } : {}),
      subject: "We received your cruise request — Atlas Odyssey",
      text: lines.join("\n"),
    });
  } catch (err) {
    // Email Routing alone only allows verified destinations; full Email Service sends externally.
    console.warn("Skipped/failed client confirmation email", inquiry.id, err);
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

// ---------------------------------------------------------------------------
// Checklist & deal-alert email subscriptions.
// ---------------------------------------------------------------------------
app.post("/api/subscribe", async (c) => {
  let body: Record<string, unknown>;
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: "Invalid request." }, 400);
  }

  // Honeypot field: real visitors never fill it in.
  if (str(body.website, 200)) return c.json({ ok: true });

  const email = str(body.email, MAX.email).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return c.json({ error: "Please enter a valid email address." }, 400);
  }

  const sub = {
    id: crypto.randomUUID(),
    subscribedAt: new Date().toISOString(),
    email,
    name: str(body.name, MAX.name),
    interest: str(body.interest, MAX.field),
    travelWindow: str(body.travelWindow, MAX.field),
    source: str(body.source, MAX.field) || "checklist",
  };

  console.log(JSON.stringify({ event: "subscriber", ...sub }));

  try {
    await c.env.DB.batch([
      c.env.DB.prepare(SUBSCRIBERS_SCHEMA),
      c.env.DB.prepare(
        `INSERT INTO cruise_subscribers
           (id, subscribed_at, email, name, interest, travel_window, source)
         VALUES (?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(email) DO UPDATE SET
           subscribed_at = excluded.subscribed_at,
           name = COALESCE(NULLIF(excluded.name, ''), name),
           interest = COALESCE(NULLIF(excluded.interest, ''), interest),
           travel_window = COALESCE(NULLIF(excluded.travel_window, ''), travel_window),
           source = excluded.source`,
      ).bind(
        sub.id,
        sub.subscribedAt,
        sub.email,
        sub.name,
        sub.interest,
        sub.travelWindow,
        sub.source,
      ),
    ]);
  } catch (err) {
    console.error("Failed to store subscriber", sub.id, err);
  }

  if (c.env.SEND_EMAIL && c.env.ALERT_TO) {
    c.executionCtx.waitUntil(
      c.env.SEND_EMAIL.send({
        from: { name: "Atlas Odyssey website", email: c.env.ALERT_FROM || "alerts@atlasodysseytravels.com" },
        to: c.env.ALERT_TO,
        subject: `New deal-alert subscriber: ${sub.email}`,
        text: [
          "New checklist / deal-alert subscriber.",
          "",
          `Email: ${sub.email}`,
          sub.name ? `Name: ${sub.name}` : null,
          sub.interest ? `Interest: ${sub.interest}` : null,
          sub.travelWindow ? `Travel window: ${sub.travelWindow}` : null,
          `Source: ${sub.source}`,
          `Subscribed ${sub.subscribedAt}`,
        ]
          .filter((l): l is string => l !== null)
          .join("\n"),
      }).catch((err) => console.error("Failed to send subscriber alert", sub.id, err)),
    );
  }

  return c.json({ ok: true });
});

// Read subscribers: GET /api/subscribers with `Authorization: Bearer <ADMIN_TOKEN>`.
app.get("/api/subscribers", async (c) => {
  const token = c.env.ADMIN_TOKEN;
  if (!token || c.req.header("authorization") !== `Bearer ${token}`) {
    return c.json({ error: "Unauthorized" }, 401);
  }
  await c.env.DB.prepare(SUBSCRIBERS_SCHEMA).run();
  const { results } = await c.env.DB.prepare(
    "SELECT * FROM cruise_subscribers ORDER BY subscribed_at DESC LIMIT 200",
  ).all();
  return c.json({ subscribers: results });
});

// ---------------------------------------------------------------------------
// Lightweight, cookie-free funnel events (Workers Logs only, zero PII).
// ---------------------------------------------------------------------------
app.post("/api/events", async (c) => {
  const body = (await c.req.json().catch(() => null)) as Record<string, unknown> | null;
  const name = str(body?.name, 60);
  if (!ALLOWED_EVENTS.has(name)) {
    return c.json({ error: "Unknown event." }, 400);
  }
  console.log(
    JSON.stringify({
      event: "funnel",
      name,
      label: str(body?.label, 80),
      path: str(body?.path, 120),
      at: new Date().toISOString(),
    }),
  );
  return c.json({ ok: true });
});

app.notFound((c) => c.json({ error: "Not found" }, 404));

export default app;
