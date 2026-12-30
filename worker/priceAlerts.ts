import type { Booking } from "./db";
import type { CheckResult } from "./priceSpy";

// The owner's daily price email. Sent after the scheduled check, and only when there is
// something to act on: a price fell, or a watched price could not be read automatically.
// Goes to ALERT_TO only, never to the client: the owner confirms a drop before telling them.

export type AlertEnv = { DB: D1Database; SEND_EMAIL?: SendEmail; ALERT_TO?: string; ALERT_FROM?: string };

const ADMIN_URL = "https://atlasodysseytravels.com/admin";
// A price logged by hand counts for this long, so today's reminder skips it but tomorrow's doesn't.
const HAND_CHECK_FRESH_MS = 20 * 3_600_000;

export const emailReady = (env: AlertEnv) => Boolean(env.SEND_EMAIL && env.ALERT_TO);

const usd = (cents: number) => (cents / 100).toLocaleString("en-US", { style: "currency", currency: "USD" });
const day = (iso: string) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });

function tripLines(b: Booking): string[] {
  return [
    b.client_name,
    [b.property_name || b.supplier, b.room_category].filter(Boolean).join(", "),
    b.travel_start ? `${day(b.travel_start)}${b.travel_end ? ` to ${day(b.travel_end)}` : ""}` : "",
  ].filter(Boolean);
}

/** Throws when the email can't be sent, so callers decide what a failure means. */
async function sendToOwner(env: AlertEnv, subject: string, lines: string[]): Promise<void> {
  if (!env.SEND_EMAIL || !env.ALERT_TO) throw new Error("Email alerts are not set up (ALERT_TO).");
  await env.SEND_EMAIL.send({
    from: { name: "Atlas Odyssey website", email: env.ALERT_FROM || "alerts@atlasodysseytravels.com" },
    to: env.ALERT_TO,
    subject: subject.replace(/\s+/g, " "),
    text: lines.join("\n"),
  });
}

export const sendTestEmail = (env: AlertEnv) =>
  sendToOwner(env, "Test: price drop emails are working", [
    "This is a test from the Atlas Odyssey admin page.",
    "",
    "When a watched price falls below what the client paid, an email like this tells you.",
    "",
    ADMIN_URL,
  ]);

/** `bookings` are the watched rows as they were before today's check; `results` is what it found. */
export async function sendDailyPriceEmail(env: AlertEnv, bookings: Booking[], results: CheckResult[]): Promise<void> {
  const byId = new Map(results.map((r) => [r.booking_id, r]));
  const { results: alerted } = await env.DB.prepare("SELECT booking_id, price_cents FROM price_alerts").all<{
    booking_id: number;
    price_cents: number;
  }>();
  const lastAlerted = new Map(alerted.map((a) => [a.booking_id, a.price_cents]));

  // Each drop is reported once, then again only if the price falls further.
  const drops = bookings.flatMap((b) => {
    const r = byId.get(b.id);
    if (!r?.ok || r.price_cents === null || r.drop_cents <= 0) return [];
    const before = lastAlerted.get(b.id);
    return before === undefined || r.price_cents < before ? [{ b, price: r.price_cents, drop: r.drop_cents, matched: r.matched }] : [];
  });

  // The price came back up: forget the old alert, so the next fall is reported again.
  const recovered = results.filter((r) => r.ok && r.drop_cents === 0 && lastAlerted.has(r.booking_id));
  if (recovered.length) {
    await env.DB.batch(
      recovered.map((r) => env.DB.prepare("DELETE FROM price_alerts WHERE booking_id = ?").bind(r.booking_id)),
    );
  }

  const byHand = bookings.filter((b) => {
    if (byId.get(b.id)?.ok) return false;
    const checkedRecently =
      b.last_checked_at !== null && !b.last_check_error && Date.now() - Date.parse(b.last_checked_at) < HAND_CHECK_FRESH_MS;
    return !checkedRecently;
  });

  if (!drops.length && !byHand.length) return;

  const lines: string[] = [];
  if (drops.length) {
    lines.push("PRICE DROPS", "Confirm the new price and terms with the supplier before you tell the client.", "");
    for (const { b, price, drop, matched } of drops) {
      lines.push(
        ...tripLines(b),
        `Now ${usd(price)}, was ${usd(b.total_price_cents)}. That is ${usd(drop)} less.`,
        ...(matched ? [`Public price found: ${matched}`] : []),
        ...(b.full_refund_date ? [`Last day to rebook with a full refund: ${day(b.full_refund_date)}`] : []),
        ...(b.price_check_url ? [b.price_check_url] : []),
        "",
      );
    }
  }
  if (byHand.length) {
    lines.push("CHECK THESE BY HAND TODAY", "The site could not read these prices. Look them up, then log the price on the admin page.", "");
    for (const b of byHand) {
      const error = byId.get(b.id)?.error;
      lines.push(
        ...tripLines(b),
        `Paid ${usd(b.total_price_cents)}${b.supplier ? ` through ${b.supplier}` : ""}`,
        ...(error ? [`Why: ${error}`] : []),
        ...(b.price_check_url ? [b.price_check_url] : []),
        "",
      );
    }
  }
  lines.push(`Admin page: ${ADMIN_URL}`);

  const subject =
    drops.length === 1
      ? `Price drop: ${drops[0].b.client_name}, ${usd(drops[0].drop)} less`
      : drops.length
        ? `Price drops on ${drops.length} bookings`
        : `Check ${byHand.length} price${byHand.length === 1 ? "" : "s"} by hand today`;

  await sendToOwner(env, subject, lines);

  // Recorded only once sent, so a failed email is tried again tomorrow.
  if (drops.length) {
    await env.DB.batch(
      drops.map(({ b, price }) =>
        env.DB.prepare(
          `INSERT INTO price_alerts (booking_id, price_cents, sent_at) VALUES (?, ?, ?)
           ON CONFLICT(booking_id) DO UPDATE SET price_cents = excluded.price_cents, sent_at = excluded.sent_at`,
        ).bind(b.id, price, new Date().toISOString()),
      ),
    );
  }
}
