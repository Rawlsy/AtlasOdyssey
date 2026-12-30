import type { Booking } from "./db";
import { PriceCheckError } from "./priceError";

// Reads a hotel room's current public price from Google Hotels through SerpApi, which sells
// this data as a service. Used for bookings whose supplier page can't be read directly.
// Docs: https://serpapi.com/google-hotels-property-details
//
// Costs one search per booking a day, plus one the first time a hotel is looked up.

export type HotelEnv = { DB: D1Database; SERPAPI_KEY?: string };
export type HotelStay = Pick<
  Booking,
  "property_name" | "destination" | "room_category" | "travel_start" | "travel_end" | "travelers"
>;

type Rate = { extracted_after_taxes_fees?: number; extracted_lowest?: number };
type Room = { name?: string; total_rate?: Rate };
type HotelResponse = {
  error?: string;
  featured_prices?: { source?: string; rooms?: Room[] }[];
  properties?: { name?: string; property_token?: string }[];
};

const TIMEOUT_MS = 40_000;
// Sites word the same room differently ("Room, 1 King Bed"), so these don't count.
const FILLER = new Set(["room", "bed", "beds", "size", "with", "and", "the", "a", "of", "in", "1", "one"]);

const words = (text: string) =>
  new Set(
    text
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/\boceanview\b/g, "ocean view")
      .match(/[a-z0-9]+/g)
      ?.filter((w) => !FILLER.has(w)) ?? [],
  );

const hasAll = (have: Set<string>, need: Set<string>) => need.size > 0 && [...need].every((w) => have.has(w));

async function search(key: string, params: Record<string, string>): Promise<HotelResponse> {
  const query = new URLSearchParams({ engine: "google_hotels", currency: "USD", gl: "us", hl: "en", ...params, api_key: key });
  // The key is part of this address, so it must never end up in an error or a log.
  let res: Response;
  try {
    res = await fetch(`https://serpapi.com/search.json?${query}`, { signal: AbortSignal.timeout(TIMEOUT_MS) });
  } catch {
    throw new PriceCheckError("The hotel price service did not answer.");
  }
  const data = await res.json<HotelResponse>().catch(() => null);
  if (!res.ok || !data || data.error) {
    const why = data?.error ? data.error.replaceAll(key, "[key]").slice(0, 200) : `HTTP ${res.status}`;
    throw new PriceCheckError(`Hotel price service: ${why}`);
  }
  return data;
}

/** The cheapest total, taxes included, for the booked room and dates. */
export async function fetchHotelPrice(env: HotelEnv, stay: HotelStay): Promise<{ price_cents: number; matched: string }> {
  const key = env.SERPAPI_KEY;
  if (!key) throw new PriceCheckError("Hotel price checks are not set up yet (SERPAPI_KEY).");
  if (!stay.property_name || !stay.room_category || !stay.travel_start || !stay.travel_end) {
    throw new PriceCheckError("Hotel price checks need the hotel name, room type and travel dates.");
  }
  const dates = {
    check_in_date: stay.travel_start,
    check_out_date: stay.travel_end,
    adults: String(stay.travelers),
  };
  const name = [stay.property_name, stay.destination].filter(Boolean).join(" ");

  await env.DB.prepare("CREATE TABLE IF NOT EXISTS hotel_tokens (name TEXT PRIMARY KEY, token TEXT NOT NULL)").run();
  let token = (await env.DB.prepare("SELECT token FROM hotel_tokens WHERE name = ?").bind(name).first<{ token: string }>())?.token;
  let details: HotelResponse | null = null;
  if (!token) {
    const found = await search(key, { q: name, ...dates });
    const wanted = words(stay.property_name);
    token = found.properties?.find((p) => p.property_token && hasAll(words(p.name ?? ""), wanted))?.property_token;
    if (token) {
      await env.DB.prepare("INSERT OR REPLACE INTO hotel_tokens (name, token) VALUES (?, ?)").bind(name, token).run();
    } else if (found.featured_prices) {
      details = found; // An exact name can answer with the hotel's own page straight away.
    } else {
      throw new PriceCheckError(`Google Hotels has no hotel called "${stay.property_name}".`);
    }
  }
  details ??= await search(key, { property_token: token!, q: name, ...dates });

  const rooms = (details.featured_prices ?? []).flatMap((s) =>
    (s.rooms ?? []).flatMap((r) => {
      // Without taxes a price would look lower than what the client paid, so those are skipped.
      const total = r.total_rate?.extracted_after_taxes_fees ?? r.total_rate?.extracted_lowest;
      return r.name && total ? [{ name: r.name, source: s.source ?? "Google Hotels", total }] : [];
    }),
  );
  if (!rooms.length) throw new PriceCheckError("No room prices are listed for these dates.");

  const wanted = words(stay.room_category);
  const matches = rooms
    .map((r) => ({ ...r, words: words(r.name) }))
    .filter((r) => hasAll(r.words, wanted))
    // The closest name first ("Ocean View" before "Ocean View Swim Out"), then the cheapest.
    .sort((a, b) => a.words.size - b.words.size || a.total - b.total);
  if (!matches.length) {
    const offered = [...new Set(rooms.map((r) => r.name))].slice(0, 6).join("; ");
    throw new PriceCheckError(`No room matches "${stay.room_category}". Listed: ${offered}`.slice(0, 480));
  }
  return { price_cents: Math.round(matches[0].total * 100), matched: `${matches[0].name} on ${matches[0].source}` };
}
