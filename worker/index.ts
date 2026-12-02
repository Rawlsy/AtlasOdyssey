import { Hono } from "hono";

// Cloudflare Worker entry. Requests to /api/* land here (see `run_worker_first`
// in wrangler.jsonc); every other request is served as a static asset.

// Secrets and vars aren't in the generated `Env`, so declare them here.
type Bindings = Env & {
  GEMINI_API_KEY?: string;
  GEMINI_MODEL?: string;
  ADMIN_TOKEN?: string;
};

const DEFAULT_MODEL = "gemini-2.5-flash";

const SYSTEM_PROMPT = `You help travellers discover cruises. Use Google Search to find real, current options that match the request.
- Suggest 3-5 specific sailings or itineraries: cruise line, ship, route, length, typical departure ports/months, and a rough "from" price when you can find one.
- Keep it concise: a short bullet list, no preamble.
- Prices and availability change, so say they are indicative and that an agent will confirm them.
- If the request isn't about cruises, say you can only help with cruises.
- End by inviting the user to send an inquiry so an agent can check availability and book.`;

const app = new Hono<{ Bindings: Bindings }>();

app.get("/api/", (c) =>
  c.json({
    name: "Atlas Odyssey",
    status: "ok",
    time: new Date().toISOString(),
  }),
);

type GeminiResponse = {
  candidates?: {
    content?: { parts?: { text?: string }[] };
    groundingMetadata?: {
      groundingChunks?: { web?: { uri?: string; title?: string } }[];
    };
  }[];
  error?: { message?: string };
};

app.post("/api/search", async (c) => {
  if (!c.env.GEMINI_API_KEY) {
    return c.json({ error: "Search isn't configured yet." }, 503);
  }
  const body = await c.req.json<{ query?: unknown }>().catch(() => null);
  const query = typeof body?.query === "string" ? body.query.trim() : "";
  if (query.length < 3 || query.length > 500) {
    return c.json({ error: "Please describe the cruise you're after." }, 400);
  }

  const model = c.env.GEMINI_MODEL || DEFAULT_MODEL;
  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
    {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-goog-api-key": c.env.GEMINI_API_KEY,
      },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
        contents: [{ role: "user", parts: [{ text: query }] }],
        tools: [{ google_search: {} }],
      }),
    },
  );
  const data = (await res.json().catch(() => ({}))) as GeminiResponse;
  if (!res.ok) {
    console.error("Gemini error", res.status, data.error?.message);
    return c.json({ error: "Search is unavailable right now." }, 502);
  }

  const candidate = data.candidates?.[0];
  const answer = (candidate?.content?.parts ?? [])
    .map((p) => p.text ?? "")
    .join("")
    .trim();
  if (!answer) return c.json({ error: "No results, try rewording." }, 502);

  const seen = new Set<string>();
  const sources = (candidate?.groundingMetadata?.groundingChunks ?? [])
    .map((chunk) => chunk.web)
    .filter((w): w is { uri: string; title?: string } => !!w?.uri)
    .filter((w) => !seen.has(w.uri) && !!seen.add(w.uri))
    .slice(0, 6)
    .map((w) => ({ url: w.uri, title: w.title ?? w.uri }));

  return c.json({ answer, sources });
});

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const str = (v: unknown, max: number) =>
  typeof v === "string" ? v.trim().slice(0, max) : "";

app.post("/api/inquiry", async (c) => {
  const b = await c.req.json<Record<string, unknown>>().catch(() => null);
  if (!b) return c.json({ error: "Invalid request." }, 400);

  // Honeypot: real visitors never fill this hidden field.
  if (str(b.website, 100)) return c.json({ ok: true });

  const name = str(b.name, 120);
  const email = str(b.email, 200);
  if (!name || !EMAIL_RE.test(email)) {
    return c.json({ error: "Name and a valid email are required." }, 400);
  }

  await c.env.DB.prepare(
    `CREATE TABLE IF NOT EXISTS inquiries (
       id INTEGER PRIMARY KEY AUTOINCREMENT,
       created_at TEXT NOT NULL,
       name TEXT NOT NULL,
       email TEXT NOT NULL,
       phone TEXT,
       travelers TEXT,
       travel_dates TEXT,
       message TEXT,
       search_query TEXT,
       ai_answer TEXT
     )`,
  ).run();
  await c.env.DB.prepare(
    `INSERT INTO inquiries
       (created_at, name, email, phone, travelers, travel_dates, message, search_query, ai_answer)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  )
    .bind(
      new Date().toISOString(),
      name,
      email,
      str(b.phone, 60),
      str(b.travelers, 60),
      str(b.travelDates, 120),
      str(b.message, 4000),
      str(b.searchQuery, 500),
      str(b.aiAnswer, 8000),
    )
    .run();

  return c.json({ ok: true });
});

// Read inquiries: GET /api/inquiries with `Authorization: Bearer <ADMIN_TOKEN>`.
app.get("/api/inquiries", async (c) => {
  const token = c.env.ADMIN_TOKEN;
  if (!token || c.req.header("authorization") !== `Bearer ${token}`) {
    return c.json({ error: "Unauthorized" }, 401);
  }
  const exists = await c.env.DB.prepare(
    "SELECT 1 FROM sqlite_master WHERE type='table' AND name='inquiries'",
  ).first();
  if (!exists) return c.json({ inquiries: [] });
  const { results } = await c.env.DB.prepare(
    "SELECT * FROM inquiries ORDER BY id DESC LIMIT 200",
  ).all();
  return c.json({ inquiries: results });
});

app.notFound((c) => c.json({ error: "Not found" }, 404));

export default app;
