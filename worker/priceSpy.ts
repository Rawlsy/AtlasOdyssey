import type { Booking, ExtractMode } from "./db";
import { ensureSchema } from "./db";
import { fetchHotelPrice, type HotelEnv, type HotelStay } from "./hotelPrice";
import { PriceCheckError } from "./priceError";
import { sendDailyPriceEmail, type AlertEnv } from "./priceAlerts";

// Price-drop "spy": for every active booking that is still inside its full-refund
// window, fetch the supplier's public page, pull the current price out of it, store
// it in price_checks, and flag it when it's lower than what the client paid.
//
// Pages are fetched with a plain, identifiable request. If a site answers with a
// bot challenge / CAPTCHA / block, the check is recorded as failed so you can check
// that one by hand (and log the price manually) — it never tries to get around it.

const USER_AGENT = "AtlasOdysseyPriceCheck/1.0 (+travel advisor price monitor)";
const FETCH_TIMEOUT_MS = 15_000;
const MAX_BODY_CHARS = 3_000_000;
const CONCURRENCY = 3;

export type Trigger = "manual" | "scheduled";

export interface CheckResult {
  booking_id: number;
  label: string;
  ok: boolean;
  price_cents: number | null;
  paid_cents: number;
  /** Positive when the current price is below what was paid. */
  drop_cents: number;
  /** Which room the price is for, when a hotel search found it. */
  matched?: string;
  error: string | null;
}

/** "$1,234.56" / "USD 1 234" / "1234" -> cents. Takes the first price-looking number. */
export function parsePriceToCents(raw: string | number): number | null {
  if (typeof raw === "number") return Number.isFinite(raw) && raw >= 0 ? Math.round(raw * 100) : null;
  const text = raw.replace(/\u00a0/g, " ");
  const match = text.match(/\d{1,3}(?:[,\s]\d{3})+(?:\.\d{1,2})?|\d+(?:\.\d{1,2})?/);
  if (!match) return null;
  const value = Number(match[0].replace(/[,\s]/g, ""));
  return Number.isFinite(value) ? Math.round(value * 100) : null;
}

function getJsonPath(data: unknown, path: string): unknown {
  let current: unknown = data;
  for (const part of path.split(/\.|\[(\d+)\]/).filter(Boolean)) {
    if (current == null || typeof current !== "object") return undefined;
    current = (current as Record<string, unknown>)[part];
  }
  return current;
}

async function extractWithSelector(html: string, selector: string): Promise<string | null> {
  let found: string | null = null;
  let collecting = false;
  let buffer = "";
  const rewriter = new HTMLRewriter().on(selector, {
    element(el) {
      if (found !== null || collecting) return;
      // <meta itemprop="price" content="123">, data-price="123", etc.
      const attr = el.getAttribute("content") ?? el.getAttribute("data-price") ?? el.getAttribute("value");
      if (attr && parsePriceToCents(attr) !== null) {
        found = attr;
        return;
      }
      collecting = true;
      buffer = "";
      el.onEndTag(() => {
        if (found === null && buffer.trim()) found = buffer.trim();
        collecting = false;
      });
    },
    text(chunk) {
      if (collecting) buffer += chunk.text;
    },
  });
  await rewriter.transform(new Response(html)).arrayBuffer();
  return found;
}

export async function extractPrice(body: string, mode: ExtractMode, pattern: string): Promise<number> {
  if (!pattern.trim()) throw new PriceCheckError("No selector / pattern configured.");
  let raw: string | number | null = null;

  if (mode === "selector") {
    raw = await extractWithSelector(body, pattern);
    if (raw === null) throw new PriceCheckError(`Selector "${pattern}" matched nothing on the page.`);
  } else if (mode === "regex") {
    let re: RegExp;
    try {
      re = new RegExp(pattern, "i");
    } catch {
      throw new PriceCheckError("Invalid regular expression.");
    }
    const m = body.match(re);
    if (!m) throw new PriceCheckError("Regex matched nothing on the page.");
    raw = m[1] ?? m[0];
  } else {
    let data: unknown;
    try {
      data = JSON.parse(body);
    } catch {
      throw new PriceCheckError("Response was not JSON.");
    }
    const value = getJsonPath(data, pattern);
    if (typeof value !== "number" && typeof value !== "string") {
      throw new PriceCheckError(`JSON path "${pattern}" did not point at a number.`);
    }
    raw = value;
  }

  const cents = parsePriceToCents(raw);
  if (cents === null || cents === 0) throw new PriceCheckError(`Found "${String(raw).slice(0, 60)}" but it isn't a price.`);
  return cents;
}

function looksLikeBotWall(status: number, body: string): boolean {
  if (status === 403 || status === 429) return true;
  const head = body.slice(0, 20_000).toLowerCase();
  return (
    head.includes("captcha") ||
    head.includes("cf-chl") ||
    head.includes("challenge-platform") ||
    head.includes("are you a robot") ||
    head.includes("verify you are human") ||
    head.includes("access denied")
  );
}

export async function fetchCurrentPrice(url: string, mode: ExtractMode, pattern: string): Promise<number> {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    throw new PriceCheckError("Invalid URL.");
  }
  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") throw new PriceCheckError("URL must be http(s).");

  let res: Response;
  try {
    res = await fetch(parsed.toString(), {
      headers: {
        "User-Agent": USER_AGENT,
        Accept: mode === "json" ? "application/json" : "text/html,application/xhtml+xml",
      },
      redirect: "follow",
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    });
  } catch (err) {
    throw new PriceCheckError(err instanceof Error && err.name === "TimeoutError" ? "Site timed out." : "Could not reach site.");
  }
  const body = (await res.text()).slice(0, MAX_BODY_CHARS);

  if (looksLikeBotWall(res.status, body)) {
    throw new PriceCheckError(`Site blocked the automated check (HTTP ${res.status}). Check this one manually.`);
  }
  if (!res.ok) throw new PriceCheckError(`Site returned HTTP ${res.status}.`);
  return extractPrice(body, mode, pattern);
}

export function todayISO(): string {
  return new Date().toISOString().slice(0, 10);
}

function label(b: Booking): string {
  return [b.client_name, b.property_name || b.supplier].filter(Boolean).join(" — ");
}

export async function recordCheck(
  db: D1Database,
  booking: Booking,
  trigger: Trigger | "logged",
  result: { price_cents: number | null; error: string | null },
): Promise<void> {
  const now = new Date().toISOString();
  const ok = result.error === null ? 1 : 0;
  await db.batch([
    db
      .prepare(`INSERT INTO price_checks (booking_id, checked_at, price_cents, ok, error, trigger) VALUES (?, ?, ?, ?, ?, ?)`)
      .bind(booking.id, now, result.price_cents, ok, result.error, trigger === "logged" ? "manual" : trigger),
    ok
      ? db
          .prepare(`UPDATE bookings SET last_price_cents = ?, last_checked_at = ?, last_check_error = NULL WHERE id = ?`)
          .bind(result.price_cents, now, booking.id)
      : db.prepare(`UPDATE bookings SET last_checked_at = ?, last_check_error = ? WHERE id = ?`).bind(now, result.error, booking.id),
  ]);
}

export type PriceSource = HotelStay & Pick<Booking, "price_check_url" | "price_extract_mode" | "price_extract_pattern">;

/** Whether the site can look this price up itself, or the owner has to. */
export const isAutomatic = (b: PriceSource) =>
  b.price_extract_mode === "hotel" || Boolean(b.price_check_url && b.price_extract_pattern);

export async function readPrice(env: HotelEnv, b: PriceSource): Promise<{ price_cents: number; matched?: string }> {
  if (b.price_extract_mode === "hotel") return fetchHotelPrice(env, b);
  return { price_cents: await fetchCurrentPrice(b.price_check_url, b.price_extract_mode, b.price_extract_pattern) };
}

export async function checkBooking(env: HotelEnv, booking: Booking, trigger: Trigger): Promise<CheckResult> {
  let price: number | null = null;
  let matched: string | undefined;
  let error: string | null = null;
  try {
    ({ price_cents: price, matched } = await readPrice(env, booking));
    // Hotel prices come in whole dollars, so cents of difference are rounding, not a drop.
    if (booking.price_extract_mode === "hotel" && Math.abs(price - booking.total_price_cents) < 100) {
      price = booking.total_price_cents;
    }
  } catch (err) {
    error = err instanceof PriceCheckError ? err.message : "Unexpected error while checking price.";
    if (!(err instanceof PriceCheckError)) console.error("price check failed", booking.id, err);
  }
  await recordCheck(env.DB, booking, trigger, { price_cents: price, error });
  return {
    booking_id: booking.id,
    label: label(booking),
    ok: error === null,
    price_cents: price,
    paid_cents: booking.total_price_cents,
    drop_cents: price !== null ? Math.max(0, booking.total_price_cents - price) : 0,
    matched,
    error,
  };
}

/**
 * Bookings being watched: booked, tracking on, and refund date not passed. Those without a
 * page to read are included, because the daily email asks the owner to check them by hand.
 */
export async function eligibleBookings(db: D1Database, ids?: number[]): Promise<Booking[]> {
  const where = [
    "status = 'booked'",
    "price_check_enabled = 1",
    "full_refund_date IS NOT NULL",
    "full_refund_date >= ?",
  ];
  const params: (string | number)[] = [todayISO()];
  if (ids?.length) {
    where.push(`id IN (${ids.map(() => "?").join(",")})`);
    params.push(...ids);
  }
  const { results } = await db
    .prepare(`SELECT * FROM bookings WHERE ${where.join(" AND ")} ORDER BY full_refund_date`)
    .bind(...params)
    .all<Booking>();
  return results;
}

export async function runSpy(env: AlertEnv & HotelEnv, trigger: Trigger, ids?: number[]) {
  await ensureSchema(env.DB);
  const watched = await eligibleBookings(env.DB, ids);
  const bookings = watched.filter(isAutomatic);
  const results: CheckResult[] = [];
  for (let i = 0; i < bookings.length; i += CONCURRENCY) {
    const batch = bookings.slice(i, i + CONCURRENCY);
    results.push(...(await Promise.all(batch.map((b) => checkBooking(env, b, trigger)))));
  }
  const drops = results.filter((r) => r.drop_cents > 0);
  if (drops.length) {
    console.log(`price spy (${trigger}): ${drops.length} price drop(s)`, drops.map((d) => `${d.label}: -${d.drop_cents / 100}`));
  }
  if (trigger === "scheduled") {
    // Prices are already saved, so a failed email must not fail the run.
    await sendDailyPriceEmail(env, watched, results).catch((err) => console.error("price email failed", err));
  }
  return {
    ran_at: new Date().toISOString(),
    checked: results.length,
    by_hand: watched.length - bookings.length,
    failed: results.filter((r) => !r.ok).length,
    drops: drops.length,
    results,
  };
}
