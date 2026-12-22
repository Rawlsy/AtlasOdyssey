import type { Context, MiddlewareHandler } from "hono";
import { deleteCookie, getSignedCookie, setSignedCookie } from "hono/cookie";

// Single-user admin auth: one password (ADMIN_PASSWORD secret) exchanged for an
// HMAC-signed, HttpOnly session cookie (signed with SESSION_SECRET).

type Env = { Bindings: Cloudflare.Env };

const COOKIE = "ao_admin";
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 14; // 14 days

function secretsConfigured(env: Cloudflare.Env): boolean {
  return Boolean(env.ADMIN_PASSWORD) && Boolean(env.SESSION_SECRET) && env.SESSION_SECRET.length >= 16;
}

async function sha256(text: string): Promise<ArrayBuffer> {
  return crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
}

/** Constant-time password comparison (hash first so lengths always match). */
export async function passwordMatches(env: Cloudflare.Env, attempt: string): Promise<boolean> {
  if (!secretsConfigured(env)) return false;
  const [a, b] = await Promise.all([sha256(attempt), sha256(env.ADMIN_PASSWORD)]);
  return crypto.subtle.timingSafeEqual(a, b);
}

function cookieOptions(c: Context<Env>) {
  return {
    path: "/api/admin",
    httpOnly: true,
    secure: new URL(c.req.url).protocol === "https:",
    sameSite: "Strict" as const,
    maxAge: SESSION_TTL_SECONDS,
  };
}

export async function startSession(c: Context<Env>): Promise<void> {
  const expires = Date.now() + SESSION_TTL_SECONDS * 1000;
  await setSignedCookie(c, COOKIE, String(expires), c.env.SESSION_SECRET, cookieOptions(c));
}

export function endSession(c: Context<Env>): void {
  deleteCookie(c, COOKIE, { path: "/api/admin" });
}

export async function hasValidSession(c: Context<Env>): Promise<boolean> {
  if (!secretsConfigured(c.env)) return false;
  const value = await getSignedCookie(c, c.env.SESSION_SECRET, COOKIE);
  if (!value) return false;
  const expires = Number(value);
  return Number.isFinite(expires) && expires > Date.now();
}

export const requireAdmin: MiddlewareHandler<Env> = async (c, next) => {
  if (!secretsConfigured(c.env)) {
    return c.json({ error: "Admin is not configured: set ADMIN_PASSWORD and SESSION_SECRET." }, 503);
  }
  if (!(await hasValidSession(c))) return c.json({ error: "Unauthorized" }, 401);
  await next();
};

export { secretsConfigured };
