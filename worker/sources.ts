// Source links for live search results. Pure helpers, no I/O (the route in index.ts does the fetching).
//
// Gemini often gives only a cruise line's home page as a cruise's link, or one of Google's own
// grounding-redirect links. Neither lets anyone check a card. So the pages Google actually searched are
// resolved to their real addresses and each cruise gets the one that best matches its ship and dates.

export type Source = { url: string; title: string };
export type GroundingChunk = { web?: { uri?: string; title?: string } };

const REDIRECT_HOST = "vertexaisearch.cloud.google.com";
const REDIRECT_PATH = "/grounding-api-redirect/";
const MAX_URL_LENGTH = 2000;

/** Only addresses of exactly this shape are ever fetched by the worker (never an arbitrary host). */
export function isGroundingRedirect(raw: string): boolean {
  try {
    const u = new URL(raw);
    return u.protocol === "https:" && u.hostname === REDIRECT_HOST && u.pathname.startsWith(REDIRECT_PATH);
  } catch {
    return false;
  }
}

/** A plain http(s) link, or null. Rejects anything else (javascript:, data:, very long strings). */
export function cleanLink(raw: unknown): string | null {
  if (typeof raw !== "string" || raw.length === 0 || raw.length > MAX_URL_LENGTH) return null;
  try {
    const u = new URL(raw.trim());
    if (u.protocol !== "https:" && u.protocol !== "http:") return null;
    u.username = "";
    u.password = "";
    return u.href;
  } catch {
    return null;
  }
}

export function hostOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
}

/** A site's front page tells you nothing about one sailing. */
export function isHomepage(url: string): boolean {
  try {
    const u = new URL(url);
    return u.pathname.replace(/\/+$/, "") === "";
  } catch {
    return true;
  }
}

/** Lowercase letters and digits only, so "Serenade of the Seas" matches "serenade-of-the-seas". */
const squash = (s: string) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]/g, "");

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

/** "Mar 20 - Mar 27, 2027" -> "20270320" (the first day, digits only), or null if it can't be read. */
export function startDateDigits(sailingDates: string): string | null {
  if (!sailingDates) return null;
  const parts = [...sailingDates.matchAll(/([A-Za-z]{3,9})\.?\s+(\d{1,2})(?:,?\s+(\d{4}))?/g)];
  if (parts.length === 0) return null;
  const month = (m: string) => MONTHS.indexOf(m.slice(0, 3).toLowerCase());
  const first = parts[0];
  const last = parts[parts.length - 1];
  const m1 = month(first[1]);
  if (m1 < 0) return null;
  let year = Number(first[3] ?? last[3] ?? sailingDates.match(/\b(20\d{2})\b/)?.[1]);
  if (!Number.isFinite(year)) return null;
  // "Dec 28 - Jan 4, 2027" starts in the year before the one that is written.
  if (!first[3] && parts.length > 1 && month(last[1]) >= 0 && m1 > month(last[1])) year -= 1;
  return `${year}${String(m1 + 1).padStart(2, "0")}${String(Number(first[2])).padStart(2, "0")}`;
}

type CruiseRef = { cruiseLine: string; ship: string; sailingDates: string };

/** How well a page matches one cruise. 3 or more means it is about that ship (or that line on those dates). */
export function scoreSource(cruise: CruiseRef, source: Source): number {
  if (isHomepage(source.url)) return 0;
  let u: URL;
  try {
    u = new URL(source.url);
  } catch {
    return 0;
  }
  const path = squash(decodeURIComponent(u.pathname + u.search).slice(0, 400));
  const host = squash(u.hostname.replace(/^www\./, ""));
  const ship = squash(cruise.ship);
  const line = squash(cruise.cruiseLine.replace(/\b(cruises?|cruise line|line)\b/gi, ""));
  let score = 0;
  if (ship.length >= 4 && path.includes(ship)) score += 3;
  if (line.length >= 4 && host.includes(line)) score += 2;
  const start = startDateDigits(cruise.sailingDates);
  const datesInPath = (u.pathname + u.search).match(/20\d{2}[-/._]?\d{2}[-/._]?\d{2}/g) ?? [];
  if (start && datesInPath.some((d) => d.replace(/\D/g, "") === start)) score += 2;
  // A page for the same ship on a different date is the wrong sailing.
  else if (start && datesInPath.length > 0) score -= 3;
  return score;
}

/**
 * The link to show on a cruise's card: the best-matching page Google searched, else the model's own link
 * if it points somewhere specific, else null (the card then says no page was found).
 */
export function pickLink(cruise: CruiseRef, sources: Source[], modelUrl: string | null): string | null {
  let best: Source | null = null;
  let bestScore = 2; // must reach 3
  for (const s of sources) {
    const score = scoreSource(cruise, s);
    if (score > bestScore) {
      best = s;
      bestScore = score;
    }
  }
  if (best) return best.url;
  const own = cleanLink(modelUrl);
  if (own && !isHomepage(own) && !isGroundingRedirect(own) && isPublicWebsite(own)) return own;
  return null;
}

/** https and a real domain name: not a bare IP address, localhost or an unencrypted link. */
function isPublicWebsite(url: string): boolean {
  try {
    const u = new URL(url);
    if (u.protocol !== "https:") return false;
    const host = u.hostname;
    if (!host.includes(".") || host.endsWith(".local") || host.endsWith(".internal")) return false;
    if (/^\d{1,3}(\.\d{1,3}){3}$/.test(host) || host.includes(":")) return false;
    return true;
  } catch {
    return false;
  }
}
