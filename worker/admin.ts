import { Hono } from "hono";
import {
  BOOKING_STATUSES,
  BOOKING_TYPES,
  COMMISSION_STATUSES,
  EXTRACT_MODES,
  WRITABLE_COLUMNS,
  ensureSchema,
  type Booking,
  type BookingInput,
  type PriceCheck,
} from "./db";
import { endSession, hasValidSession, passwordMatches, requireAdmin, secretsConfigured, startSession } from "./auth";
import { PriceCheckError } from "./priceError";
import { checkBooking, isAutomatic, readPrice, recordCheck, runSpy, todayISO } from "./priceSpy";
import { emailReady, sendTestEmail } from "./priceAlerts";

// Everything under /api/admin. Only /session and /login are reachable without a session.

type Env = { Bindings: Cloudflare.Env };
const admin = new Hono<Env>();

admin.use("*", async (c, next) => {
  await next();
  c.header("Cache-Control", "no-store");
  c.header("X-Robots-Tag", "noindex, nofollow");
});

// ---------- auth ----------

admin.get("/session", async (c) =>
  c.json({ configured: secretsConfigured(c.env), authenticated: await hasValidSession(c) }),
);

admin.post("/login", async (c) => {
  if (!secretsConfigured(c.env)) {
    return c.json({ error: "Admin is not configured: set ADMIN_PASSWORD and SESSION_SECRET." }, 503);
  }
  const body = await c.req.json<{ password?: unknown }>().catch(() => ({}) as { password?: unknown });
  const password = typeof body.password === "string" ? body.password : "";
  if (!(await passwordMatches(c.env, password))) {
    await new Promise((r) => setTimeout(r, 750)); // slow down guessing
    return c.json({ error: "Wrong password." }, 401);
  }
  await startSession(c);
  return c.json({ ok: true });
});

admin.post("/logout", (c) => {
  endSession(c);
  return c.json({ ok: true });
});

// ---------- everything below requires a session ----------

admin.use("*", requireAdmin);
admin.use("*", async (c, next) => {
  await ensureSchema(c.env.DB);
  await next();
});

// ---------- validation ----------

type ValidationResult = { ok: true; value: BookingInput } | { ok: false; error: string };

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function validateBooking(input: Record<string, unknown>): ValidationResult {
  const str = (k: string, max = 500) => (typeof input[k] === "string" ? (input[k] as string).trim().slice(0, max) : "");
  const date = (k: string) => {
    const v = str(k, 10);
    return DATE_RE.test(v) ? v : null;
  };
  const cents = (k: string) => {
    const v = Number(input[k]);
    return Number.isFinite(v) && v >= 0 ? Math.round(v) : 0;
  };
  const oneOf = <T extends string>(k: string, allowed: readonly T[], fallback: T): T =>
    allowed.includes(input[k] as T) ? (input[k] as T) : fallback;

  const value: BookingInput = {
    client_name: str("client_name", 200),
    client_email: str("client_email", 200),
    client_phone: str("client_phone", 50),
    booking_type: oneOf("booking_type", BOOKING_TYPES, "hotel"),
    supplier: str("supplier", 200),
    confirmation_number: str("confirmation_number", 100),
    destination: str("destination", 200),
    property_name: str("property_name", 200),
    room_category: str("room_category", 200),
    travelers: Math.max(1, Math.min(99, Math.round(Number(input.travelers) || 1))),
    travel_start: date("travel_start"),
    travel_end: date("travel_end"),
    booked_on: date("booked_on"),
    status: oneOf("status", BOOKING_STATUSES, "booked"),
    total_price_cents: cents("total_price_cents"),
    amount_paid_cents: cents("amount_paid_cents"),
    commission_cents: cents("commission_cents"),
    commission_status: oneOf("commission_status", COMMISSION_STATUSES, "pending"),
    final_payment_date: date("final_payment_date"),
    full_refund_date: date("full_refund_date"),
    notes: str("notes", 10_000),
    price_check_enabled: input.price_check_enabled ? 1 : 0,
    price_check_url: str("price_check_url", 2000),
    price_extract_mode: oneOf("price_extract_mode", EXTRACT_MODES, "selector"),
    price_extract_pattern: str("price_extract_pattern", 500),
  };

  if (!value.client_name) return { ok: false, error: "Client name is required." };
  if (value.travel_start && value.travel_end && value.travel_end < value.travel_start) {
    return { ok: false, error: "Travel end date is before the start date." };
  }
  if (value.price_check_url && !/^https?:\/\//i.test(value.price_check_url)) {
    return { ok: false, error: "Price check URL must start with http:// or https://." };
  }
  if (value.price_check_enabled) {
    // Without a pattern the price is checked by hand, and the daily email reminds the owner.
    if (value.price_extract_mode !== "hotel" && value.price_extract_pattern && !value.price_check_url) {
      return { ok: false, error: "A selector/pattern needs a price page URL." };
    }
    if (value.price_extract_mode === "hotel" && !(value.property_name && value.room_category && value.travel_start && value.travel_end)) {
      return { ok: false, error: "Hotel price tracking needs the hotel name, room type and travel dates." };
    }
    if (!value.full_refund_date) return { ok: false, error: "Price tracking needs a full refund date." };
    if (!value.total_price_cents) return { ok: false, error: "Price tracking needs the total price the client paid." };
  }
  return { ok: true, value };
}

function idParam(raw: string): number | null {
  const id = Number(raw);
  return Number.isInteger(id) && id > 0 ? id : null;
}

async function getBooking(db: D1Database, id: number) {
  return db.prepare("SELECT * FROM bookings WHERE id = ?").bind(id).first<Booking>();
}

// ---------- stats ----------

admin.get("/stats", async (c) => {
  const db = c.env.DB;
  const today = todayISO();
  const year = today.slice(0, 4);
  const in30 = new Date(Date.now() + 30 * 86_400_000).toISOString().slice(0, 10);

  const [totals, yearTotals, byStatus, deadlines, drops] = await db.batch([
    db.prepare(`
      SELECT
        COALESCE(SUM(total_price_cents), 0) AS sales_cents,
        COALESCE(SUM(commission_cents), 0) AS commission_cents,
        COALESCE(SUM(CASE WHEN commission_status = 'paid' THEN commission_cents END), 0) AS commission_paid_cents,
        COALESCE(SUM(CASE WHEN commission_status = 'pending' THEN commission_cents END), 0) AS commission_pending_cents,
        COALESCE(SUM(total_price_cents - amount_paid_cents), 0) AS client_balance_cents,
        COUNT(*) AS bookings
      FROM bookings WHERE status IN ('booked', 'completed')`),
    db
      .prepare(`
      SELECT COALESCE(SUM(total_price_cents), 0) AS sales_cents, COALESCE(SUM(commission_cents), 0) AS commission_cents, COUNT(*) AS bookings
      FROM bookings WHERE status IN ('booked', 'completed') AND substr(COALESCE(booked_on, created_at), 1, 4) = ?`)
      .bind(year),
    db.prepare(`SELECT status, COUNT(*) AS count FROM bookings GROUP BY status`),
    db
      .prepare(`
      SELECT id, client_name, property_name, supplier, full_refund_date, final_payment_date, price_check_enabled
      FROM bookings WHERE status = 'booked' AND (
        (full_refund_date BETWEEN ? AND ?) OR (final_payment_date BETWEEN ? AND ?)
      ) ORDER BY MIN(COALESCE(full_refund_date, '9999'), COALESCE(final_payment_date, '9999')) LIMIT 20`)
      .bind(today, in30, today, in30),
    db
      .prepare(`
      SELECT id, client_name, property_name, supplier, total_price_cents, last_price_cents, last_checked_at, full_refund_date,
        (total_price_cents - last_price_cents) AS drop_cents
      FROM bookings WHERE status = 'booked' AND last_price_cents IS NOT NULL AND last_price_cents < total_price_cents
        AND full_refund_date >= ?
      ORDER BY drop_cents DESC`)
      .bind(today),
  ]);

  const watched = await db
    .prepare(
      `SELECT COUNT(*) AS n, MAX(last_checked_at) AS last_run FROM bookings
       WHERE status = 'booked' AND price_check_enabled = 1 AND full_refund_date >= ?`,
    )
    .bind(today)
    .first<{ n: number; last_run: string | null }>();

  return c.json({
    year,
    all_time: totals.results[0],
    this_year: yearTotals.results[0],
    by_status: Object.fromEntries((byStatus.results as { status: string; count: number }[]).map((r) => [r.status, r.count])),
    upcoming_deadlines: deadlines.results,
    price_drops: drops.results,
    spy: { watching: watched?.n ?? 0, last_checked_at: watched?.last_run ?? null, email_ready: emailReady(c.env) },
  });
});

// ---------- bookings ----------

admin.get("/bookings", async (c) => {
  const { q, status, type } = c.req.query();
  const where: string[] = [];
  const params: string[] = [];
  if (q) {
    where.push(
      `(client_name LIKE ?1 OR client_email LIKE ?1 OR confirmation_number LIKE ?1 OR property_name LIKE ?1 OR destination LIKE ?1 OR supplier LIKE ?1)`,
    );
    params.push(`%${q}%`);
  }
  if (status && (BOOKING_STATUSES as readonly string[]).includes(status)) {
    where.push(`status = ?${params.length + 1}`);
    params.push(status);
  }
  if (type && (BOOKING_TYPES as readonly string[]).includes(type)) {
    where.push(`booking_type = ?${params.length + 1}`);
    params.push(type);
  }
  const sql = `SELECT * FROM bookings ${where.length ? `WHERE ${where.join(" AND ")}` : ""}
    ORDER BY COALESCE(travel_start, '9999-12-31') ASC, id DESC LIMIT 1000`;
  const { results } = await c.env.DB.prepare(sql).bind(...params).all<Booking>();
  return c.json({ bookings: results });
});

admin.post("/bookings", async (c) => {
  const body = await c.req.json<Record<string, unknown>>().catch(() => null);
  if (!body) return c.json({ error: "Invalid JSON." }, 400);
  const v = validateBooking(body);
  if (!v.ok) return c.json({ error: v.error }, 400);
  const cols = WRITABLE_COLUMNS;
  const row = await c.env.DB.prepare(
    `INSERT INTO bookings (${cols.join(", ")}) VALUES (${cols.map(() => "?").join(", ")}) RETURNING *`,
  )
    .bind(...cols.map((k) => v.value[k]))
    .first<Booking>();
  return c.json({ booking: row }, 201);
});

admin.get("/bookings/:id", async (c) => {
  const id = idParam(c.req.param("id"));
  if (!id) return c.json({ error: "Bad id." }, 400);
  const booking = await getBooking(c.env.DB, id);
  if (!booking) return c.json({ error: "Not found." }, 404);
  const { results } = await c.env.DB.prepare(
    "SELECT * FROM price_checks WHERE booking_id = ? ORDER BY checked_at DESC LIMIT 200",
  )
    .bind(id)
    .all<PriceCheck>();
  return c.json({ booking, price_checks: results });
});

admin.put("/bookings/:id", async (c) => {
  const id = idParam(c.req.param("id"));
  if (!id) return c.json({ error: "Bad id." }, 400);
  const body = await c.req.json<Record<string, unknown>>().catch(() => null);
  if (!body) return c.json({ error: "Invalid JSON." }, 400);
  const v = validateBooking(body);
  if (!v.ok) return c.json({ error: v.error }, 400);
  const cols = WRITABLE_COLUMNS;
  const row = await c.env.DB.prepare(
    `UPDATE bookings SET ${cols.map((k) => `${k} = ?`).join(", ")}, updated_at = ? WHERE id = ? RETURNING *`,
  )
    .bind(...cols.map((k) => v.value[k]), new Date().toISOString(), id)
    .first<Booking>();
  if (!row) return c.json({ error: "Not found." }, 404);
  return c.json({ booking: row });
});

admin.delete("/bookings/:id", async (c) => {
  const id = idParam(c.req.param("id"));
  if (!id) return c.json({ error: "Bad id." }, 400);
  await c.env.DB.batch([
    c.env.DB.prepare("DELETE FROM price_checks WHERE booking_id = ?").bind(id),
    c.env.DB.prepare("DELETE FROM price_alerts WHERE booking_id = ?").bind(id),
    c.env.DB.prepare("DELETE FROM bookings WHERE id = ?").bind(id),
  ]);
  return c.json({ ok: true });
});

/** Run the price check for one booking right now (ignores the refund-window filter). */
admin.post("/bookings/:id/check", async (c) => {
  const id = idParam(c.req.param("id"));
  if (!id) return c.json({ error: "Bad id." }, 400);
  const booking = await getBooking(c.env.DB, id);
  if (!booking) return c.json({ error: "Not found." }, 404);
  if (!isAutomatic(booking)) {
    return c.json({ error: "This price is checked by hand. Set how to find it in Edit to check it automatically." }, 400);
  }
  return c.json({ result: await checkBooking(c.env, booking, "manual") });
});

/** Log a price you found yourself (e.g. when the site blocks automated checks). */
admin.post("/bookings/:id/price-checks", async (c) => {
  const id = idParam(c.req.param("id"));
  if (!id) return c.json({ error: "Bad id." }, 400);
  const booking = await getBooking(c.env.DB, id);
  if (!booking) return c.json({ error: "Not found." }, 404);
  const body = await c.req.json<{ price_cents?: unknown }>().catch(() => ({}) as { price_cents?: unknown });
  const price = Number(body.price_cents);
  if (!Number.isFinite(price) || price <= 0) return c.json({ error: "Enter a price." }, 400);
  await recordCheck(c.env.DB, booking, "logged", { price_cents: Math.round(price), error: null });
  return c.json({ ok: true });
});

// ---------- price spy ----------

admin.post("/spy/run", async (c) => c.json(await runSpy(c.env, "manual")));

/** Prove that alert emails arrive, without waiting for a price to fall. */
admin.post("/spy/test-email", async (c) => {
  try {
    await sendTestEmail(c.env);
    return c.json({ ok: true });
  } catch (err) {
    console.error("price test email failed", err);
    return c.json({ error: err instanceof Error ? err.message : "Could not send the email." }, 502);
  }
});

/** Try a price lookup without saving anything, for setting up a booking. */
admin.post("/spy/test", async (c) => {
  const body = await c.req.json<Record<string, unknown>>().catch(() => ({}) as Record<string, unknown>);
  const str = (k: string) => (typeof body[k] === "string" ? (body[k] as string).trim() : "");
  const mode = EXTRACT_MODES.find((m) => m === body.price_extract_mode) ?? "selector";
  try {
    const found = await readPrice(c.env, {
      price_check_url: str("price_check_url"),
      price_extract_mode: mode,
      price_extract_pattern: str("price_extract_pattern"),
      property_name: str("property_name"),
      destination: str("destination"),
      room_category: str("room_category"),
      travel_start: DATE_RE.test(str("travel_start")) ? str("travel_start") : null,
      travel_end: DATE_RE.test(str("travel_end")) ? str("travel_end") : null,
      travelers: Math.max(1, Number(body.travelers) || 1),
    });
    return c.json({ ok: true, ...found });
  } catch (err) {
    if (!(err instanceof PriceCheckError)) console.error("price test failed", err);
    return c.json({ ok: false, error: err instanceof PriceCheckError ? err.message : "Unexpected error." });
  }
});

export default admin;
