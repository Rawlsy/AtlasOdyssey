import { Hono } from "hono";

// Cloudflare Worker entry. Requests to /api/* land here (see `run_worker_first`
// in wrangler.jsonc); every other request is served as a static asset.
const app = new Hono<{ Bindings: Env }>();

app.get("/api/", (c) =>
  c.json({
    name: "Atlas Odyssey",
    status: "ok",
    time: new Date().toISOString(),
  }),
);

// Every cruise request comes through here. Nothing is ever booked automatically:
// each inquiry is a request for the owner to review and book by hand.
type InquiryKind = "search" | "help";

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

  // TODO(storage): inquiries are only written to Workers Logs for now.
  // Before launch, store them (e.g. a D1 table) and notify the owner by email.
  console.log(JSON.stringify({ event: "inquiry", ...inquiry }));

  return c.json({ ok: true, id: inquiry.id });
});

app.notFound((c) => c.json({ error: "Not found" }, 404));

export default app;
