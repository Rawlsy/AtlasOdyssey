// Pure helpers for turning the place names on a cruise card into map coordinates.
// No I/O here (the route in index.ts does the database and Nominatim work), so all of it
// can be tested on its own. No AI is involved anywhere in the map pipeline.

export type Point = { lat: number; lon: number; name: string };
export type PortRow = [name: string, lat: number, lon: number, aliases?: string[]];
export type PortIndex = Map<string, Point>;

export const MAX_PLACES = 14;
export const MAX_PLACE_LENGTH = 80;

// Words that describe what the ship does at a stop rather than where the stop is.
const NOISE =
  /\b(scenic cruising|scenic cruise|scenic|cruising|overnight|tendered|tender|embark|disembark|embarkation|disembarkation)\b/g;

// Stops that aren't a place on the map at all.
const NOT_A_PLACE = /\b(at sea|sea day|days? at sea|ocean|inside passage|crossing|international waters)\b/;

/** Lowercase, accent-free, punctuation-free form used for every comparison. */
export function normalize(name: string): string {
  return name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\bsaint\b/g, "st")
    .replace(/[^a-z0-9]+/g, " ")
    .replace(NOISE, " ")
    .replace(/\s+/g, " ")
    .trim()
    // "Tendered at Santorini" is left as "at santorini" once the noise word is gone.
    .replace(/^(at|in|to|visit|overnight in) /, "");
}

/**
 * Ordered guesses for one stop. "Anchorage (Whittier)" means the ship docks at Whittier, so the
 * bracketed name comes first; then the part before a comma ("Juneau, Alaska"), the whole string,
 * and finally the remaining comma / "&" / "/" parts ("Hamilton, Bermuda" -> "Bermuda").
 */
export function candidates(raw: string): string[] {
  if (NOT_A_PLACE.test(raw.toLowerCase())) return [];
  const out: string[] = [];
  const add = (s: string) => {
    const n = normalize(s);
    if (n && !out.includes(n)) out.push(n);
  };
  const bracketed = [...raw.matchAll(/\(([^)]*)\)/g)].map((m) => m[1]);
  const base = raw.replace(/\([^)]*\)/g, " ");
  bracketed.forEach(add);
  const parts = base.split(/,|\/|&| and | - /i).map((p) => p.trim()).filter(Boolean);
  if (parts.length > 0) add(parts[0]);
  add(base);
  parts.slice(1).forEach(add);
  return out;
}

export function buildIndex(rows: PortRow[]): PortIndex {
  const index: PortIndex = new Map();
  for (const [name, lat, lon, aliases = []] of rows) {
    const point: Point = { lat, lon, name };
    for (const key of [name, ...aliases]) {
      const k = normalize(key);
      // First entry wins, so a curated name beats another port's alias.
      if (k && !index.has(k)) index.set(k, point);
    }
  }
  return index;
}

export function lookupPort(index: PortIndex, raw: string): Point | null {
  for (const c of candidates(raw)) {
    const hit = index.get(c);
    if (hit) return hit;
  }
  return null;
}

/** Trim, drop empties, cap the count and length. Returns null if the body isn't a usable list. */
export function sanitizePlaces(input: unknown): string[] | null {
  if (!Array.isArray(input)) return null;
  const out: string[] = [];
  for (const v of input.slice(0, MAX_PLACES)) {
    out.push(typeof v === "string" ? v.trim().slice(0, MAX_PLACE_LENGTH) : "");
  }
  return out;
}

export function distanceKm(a: { lat: number; lon: number }, b: { lat: number; lon: number }): number {
  const rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad;
  const dLon = (b.lon - a.lon) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLon / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(h)));
}

export function centroid(points: { lat: number; lon: number }[]): { lat: number; lon: number } | null {
  if (points.length === 0) return null;
  // Average on the unit sphere so a route that crosses the date line doesn't average to the wrong ocean.
  let x = 0, y = 0, z = 0;
  for (const p of points) {
    const la = (p.lat * Math.PI) / 180, lo = (p.lon * Math.PI) / 180;
    x += Math.cos(la) * Math.cos(lo);
    y += Math.cos(la) * Math.sin(lo);
    z += Math.sin(la);
  }
  const n = points.length;
  x /= n; y /= n; z /= n;
  return { lat: (Math.atan2(z, Math.hypot(x, y)) * 180) / Math.PI, lon: (Math.atan2(y, x) * 180) / Math.PI };
}

/** Of several same-named places ("Victoria" in Canada, Seychelles, Australia...), the one nearest the rest of the route. */
export function pickNearest<T extends { lat: number; lon: number }>(
  options: T[],
  near: { lat: number; lon: number } | null,
): T | null {
  if (options.length === 0) return null;
  if (!near) return options[0];
  return options.reduce((best, o) => (distanceKm(o, near) < distanceKm(best, near) ? o : best));
}
