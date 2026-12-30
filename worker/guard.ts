// Protects the paid AI calls (/api/search and /api/chat): usage limits, the bot check, and
// the emails that warn the owner when a limit is close. The routes in index.ts use these.

type MailEnv = { DB: D1Database; SEND_EMAIL?: SendEmail; ALERT_TO?: string; ALERT_FROM?: string };
type CheckEnv = MailEnv & { TURNSTILE_SITE_KEY?: string; TURNSTILE_SECRET_KEY?: string };

// ---------------------------------------------------------------------------
// Usage limits, counted in the D1 table search_limits.
// ---------------------------------------------------------------------------

/**
 * Takes one slot from `bucket` unless it already holds `cap`, and returns the new count or null.
 * One atomic statement, so simultaneous requests can't push the count past the cap.
 */
export async function takeSlot(db: D1Database, bucket: string, cap: number): Promise<number | null> {
  if (cap < 1) return null;
  const row = await db
    .prepare(
      `INSERT INTO search_limits (bucket, count) VALUES (?, 1)
       ON CONFLICT(bucket) DO UPDATE SET count = count + 1 WHERE count < ?
       RETURNING count`,
    )
    .bind(bucket, cap)
    .first<{ count: number }>();
  return row?.count ?? null;
}

export async function releaseSlot(db: D1Database, bucket: string) {
  await db
    .prepare("UPDATE search_limits SET count = count - 1 WHERE bucket = ? AND count > 0")
    .bind(bucket)
    .run()
    .catch(() => {});
}

export const wholeNumber = (v: string | undefined, fallback: number) => {
  const n = Number(v);
  return v !== undefined && v !== "" && Number.isInteger(n) && n >= 0 ? n : fallback;
};

async function shortHash(text: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(digest).slice(0, 8)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/**
 * The part of an address that identifies one connection. A home or phone on IPv6 is handed
 * a whole /64 (the first four groups) and can use any address in it, so counting full
 * addresses would let one visitor look like billions.
 */
export function networkOf(ip: string): string {
  if (!ip.includes(":") || ip.includes(".")) return ip;
  const [head, tail] = ip.toLowerCase().split("::");
  const left = head ? head.split(":") : [];
  const right = tail ? tail.split(":") : [];
  const gap = tail === undefined ? 0 : Math.max(0, 8 - left.length - right.length);
  const groups = [...left, ...Array<string>(gap).fill("0"), ...right];
  return groups.slice(0, 4).map((g) => g.replace(/^0+(?=.)/, "")).join(":");
}

/** Visitors are only ever stored as this short hash, never as an IP address. */
export const visitorHash = (ip: string | undefined) => shortHash(networkOf(ip ?? "unknown"));

export type Caps = { visitorHour: number; visitorDay: number; day: number; month: number };
/** What the limits count, as it appears in bucket names and in emails. */
export type Meter = { bucket: string; visitorBucket: string; noun: string };

export const SEARCH_METER: Meter = { bucket: "month", visitorBucket: "ip", noun: "live searches" };
export const CHAT_METER: Meter = { bucket: "chat", visitorBucket: "chatip", noun: "chat messages" };

export type Taken =
  | { ok: true; release: () => Promise<unknown> }
  | { ok: false; limit: "visitor-hour" | "visitor-day" | "day" | "month" };

/**
 * Takes one slot from every limit, or none if any of them is used up. Throws if the database
 * fails, so the caller can stop instead of running unmetered.
 */
export async function takeAll(
  env: MailEnv,
  meter: Meter,
  visitor: string,
  caps: Caps,
  now: Date,
  background: (work: Promise<unknown>) => void,
): Promise<Taken> {
  const iso = now.toISOString();
  const [hour, day, month] = [iso.slice(0, 13), iso.slice(0, 10), iso.slice(0, 7)];
  const steps = [
    { limit: "visitor-hour", bucket: `${meter.visitorBucket}:${visitor}:${hour}`, cap: caps.visitorHour },
    { limit: "visitor-day", bucket: `${meter.visitorBucket}:${visitor}:${day}`, cap: caps.visitorDay },
    { limit: "day", bucket: `${meter.bucket}-day:${day}`, cap: caps.day },
    { limit: "month", bucket: `${meter.bucket}:${month}`, cap: caps.month },
  ] as const;

  const taken: string[] = [];
  const release = () => Promise.all(taken.map((b) => releaseSlot(env.DB, b)));
  for (const { limit, bucket, cap } of steps) {
    const count = await takeSlot(env.DB, bucket, cap);
    // A cap of 0 is the owner switching it off on purpose, which needs no email.
    if ((limit === "day" || limit === "month") && cap > 0) {
      const level = usageLevel(limit, count ?? cap, cap);
      if (level) background(sendUsageAlert(env, meter, limit, level, bucket, caps, now));
    }
    if (count === null) {
      await release();
      return { ok: false, limit };
    }
    taken.push(bucket);
  }
  return { ok: true, release };
}

// ---------------------------------------------------------------------------
// Emails to the owner.
// ---------------------------------------------------------------------------
const HIGH_USAGE = 0.8;

type Level = "high" | "full";

/** The daily limit starts again by itself, so only reaching it is worth an email. */
export function usageLevel(limit: "day" | "month", count: number, cap: number): Level | null {
  if (count >= cap) return "full";
  return limit === "month" && count >= cap * HIGH_USAGE ? "high" : null;
}

/** Sends an email at most once per `key`. Does nothing until email alerts are set up. */
async function alertOnce(env: MailEnv, key: string, subject: string, lines: string[]): Promise<void> {
  if (!env.SEND_EMAIL || !env.ALERT_TO) return;
  const bucket = `alert:${key}`;
  try {
    if ((await takeSlot(env.DB, bucket, 1)) === null) return;
  } catch (err) {
    console.error("Usage alert guard failed", key, err);
    return;
  }
  try {
    await env.SEND_EMAIL.send({
      from: { name: "Atlas Odyssey website", email: env.ALERT_FROM || "alerts@atlasodysseytravels.com" },
      to: env.ALERT_TO,
      subject,
      text: lines.join("\n"),
    });
  } catch (err) {
    console.error("Failed to send usage alert", key, err);
    await releaseSlot(env.DB, bucket); // So the next request tries again.
  }
}

function sendUsageAlert(
  env: MailEnv,
  meter: Meter,
  limit: "day" | "month",
  level: Level,
  bucket: string,
  caps: Caps,
  now: Date,
): Promise<void> {
  const cap = caps[limit].toLocaleString("en-US");
  const period = limit === "day" ? "today" : "this month";
  const effect =
    meter === SEARCH_METER
      ? "Visitors can't run new live searches. The chat offers them the request form instead, and searches someone already ran in the last 24 hours still work."
      : "Visitors can't use the chat. They are offered the search form and the request form instead.";
  const hoursLeft = Math.ceil((Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1) - now.getTime()) / 3_600_000);
  const nextMonth = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1)).toLocaleDateString("en-US", {
    month: "long",
    day: "numeric",
    timeZone: "UTC",
  });
  const restarts =
    limit === "day"
      ? `The count starts again in about ${hoursLeft} ${hoursLeft === 1 ? "hour" : "hours"}.`
      : `The count starts again on ${nextMonth} (UTC).`;
  const setting = `${meter === SEARCH_METER ? "SEARCH" : "CHAT"}_${limit === "day" ? "DAILY" : "MONTHLY"}_CAP`;

  return alertOnce(
    env,
    `${level}:${bucket}`,
    level === "full"
      ? `Your website has used all its ${meter.noun} for ${period}`
      : `Your website has used 80% of its ${meter.noun} for ${period}`,
    [
      level === "full"
        ? `The website has reached its limit of ${cap} ${meter.noun} ${period}.`
        : `The website has used 80% of its ${cap} ${meter.noun} ${period}. Everything still works.`,
      "",
      ...(level === "full" ? [effect, ""] : []),
      restarts,
      "",
      `If these are real customers, for example from an ad, you can raise ${setting}. A higher limit also raises the most Google can charge you.`,
      "You get this email once per limit.",
    ],
  );
}

// ---------------------------------------------------------------------------
// Bot check: Cloudflare Turnstile.
// ---------------------------------------------------------------------------
// The browser solves one check, swaps it here for a signed pass, and sends the pass with each
// chat message and search. A pass works for one hour and only from the same connection, so
// a pass can't be shared around to get past the per-visitor limits.
//
// The check is off until both keys are set, so the site works without them.
const PASS_TTL_MS = 60 * 60 * 1000;
export const PASS_HEADER = "x-visitor-pass";

/** The public key for the browser, or null while the check is off. */
export const botCheckKey = (env: CheckEnv): string | null =>
  env.TURNSTILE_SITE_KEY && env.TURNSTILE_SECRET_KEY ? env.TURNSTILE_SITE_KEY : null;

const passKey = (secret: string) =>
  crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, [
    "sign",
    "verify",
  ]);
const passData = (expires: number, visitor: string) => new TextEncoder().encode(`visitor-pass|${expires}|${visitor}`);

export async function makePass(secret: string, visitor: string, now = Date.now()): Promise<string> {
  const expires = now + PASS_TTL_MS;
  const sig = await crypto.subtle.sign("HMAC", await passKey(secret), passData(expires, visitor));
  return `${expires}.${[...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, "0")).join("")}`;
}

export async function hasPass(env: CheckEnv, visitor: string, pass: string | undefined, now = Date.now()) {
  if (!botCheckKey(env)) return true;
  const [, expires, sig] = /^(\d{13})\.([0-9a-f]{64})$/.exec(pass ?? "") ?? [];
  if (!sig || Number(expires) <= now) return false;
  const bytes = Uint8Array.from(sig.match(/../g)!, (h) => parseInt(h, 16));
  return crypto.subtle.verify("HMAC", await passKey(env.TURNSTILE_SECRET_KEY!), bytes, passData(Number(expires), visitor));
}

/**
 * Asks Cloudflare whether the browser's answer is genuine. If Cloudflare can't say (an outage, or
 * a wrong secret key), visitors are let through: the usage limits still hold, and turning
 * away every customer would be worse. A wrong key also emails the owner.
 */
export async function verifyVisitor(
  env: CheckEnv,
  token: string,
  ip: string | undefined,
  background: (work: Promise<unknown>) => void,
): Promise<boolean> {
  let codes: string[];
  try {
    const res = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ secret: env.TURNSTILE_SECRET_KEY, response: token, ...(ip ? { remoteip: ip } : {}) }),
      signal: AbortSignal.timeout(5000),
    });
    const data = (await res.json()) as { success?: boolean; "error-codes"?: string[] };
    if (data.success === true) return true;
    codes = data["error-codes"] ?? [];
  } catch (err) {
    console.error("Bot check unavailable", err);
    return true;
  }
  if (codes.some((c) => c === "invalid-input-secret" || c === "missing-input-secret")) {
    console.error("Bot check secret key is wrong", codes);
    background(
      alertOnce(env, `botcheck:${new Date().toISOString().slice(0, 10)}`, "The bot check on your website isn't working", [
        "Cloudflare rejected the site's TURNSTILE_SECRET_KEY, so visitors are being let through without a bot check.",
        "",
        "Copy the secret key again from Turnstile in your Cloudflare dashboard, and save it as TURNSTILE_SECRET_KEY in the atlasodyssey Worker's Variables and Secrets.",
      ]),
    );
    return true;
  }
  if (codes.includes("internal-error")) return true;
  console.log(JSON.stringify({ event: "bot_check_failed", codes }));
  return false;
}
