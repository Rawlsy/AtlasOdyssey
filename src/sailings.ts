import { upcomingMonths, type Preferences } from "./inquiry";

// Sample sailings used to build suggestions. Fares are "from" prices per person
// (double occupancy) and are confirmed by hand before anything is booked.
export type Sailing = {
  id: string;
  title: string;
  destination: string;
  cruiseLine: string;
  ship: string;
  nights: number;
  departs: string; // port
  ports: string[];
  monthOffset: number; // months from the current month
  from: number; // USD per person; 0 when a live result had no price
  highlight: string;
  sourceUrl?: string; // set on live results
  // Live results only: the exact dates and cabin the "from" price applies to.
  // "" means the search couldn't tell; undefined means a sample sailing.
  sailingDates?: string;
  cabin?: string;
};

export const SAILINGS: Sailing[] = [
  { id: "car-1", title: "Eastern Caribbean Escape", destination: "Caribbean", cruiseLine: "Royal Caribbean", ship: "Wonder of the Seas", nights: 7, departs: "Fort Lauderdale", ports: ["San Juan", "St. Thomas", "St. Maarten"], monthOffset: 2, from: 949, highlight: "One of the biggest ships afloat, with plenty for families." },
  { id: "car-2", title: "Western Caribbean Getaway", destination: "Caribbean", cruiseLine: "Carnival", ship: "Carnival Celebration", nights: 7, departs: "Miami", ports: ["Cozumel", "Roatan", "Grand Cayman"], monthOffset: 3, from: 699, highlight: "Great value and lively onboard fun." },
  { id: "car-3", title: "Southern Caribbean Explorer", destination: "Caribbean", cruiseLine: "Celebrity", ship: "Celebrity Beyond", nights: 10, departs: "Fort Lauderdale", ports: ["Aruba", "Curaçao", "Barbados", "St. Lucia"], monthOffset: 5, from: 1899, highlight: "Modern luxury with standout dining." },
  { id: "car-4", title: "Caribbean Island Hopper", destination: "Caribbean", cruiseLine: "Norwegian", ship: "Norwegian Prima", nights: 5, departs: "Port Canaveral", ports: ["Nassau", "Great Stirrup Cay"], monthOffset: 1, from: 599, highlight: "A short, easy escape with free-style dining." },
  { id: "bah-1", title: "Bahamas Long Weekend", destination: "Bahamas", cruiseLine: "Carnival", ship: "Carnival Jubilee", nights: 4, departs: "Galveston", ports: ["Nassau", "Half Moon Cay"], monthOffset: 1, from: 349, highlight: "The easiest first cruise there is." },
  { id: "bah-2", title: "Disney Bahamas Adventure", destination: "Bahamas", cruiseLine: "Disney", ship: "Disney Wish", nights: 4, departs: "Port Canaveral", ports: ["Nassau", "Castaway Cay"], monthOffset: 4, from: 1299, highlight: "Characters, shows, and a private island." },
  { id: "bah-3", title: "Bahamas & Ocean Cay", destination: "Bahamas", cruiseLine: "MSC", ship: "MSC Seascape", nights: 5, departs: "Miami", ports: ["Ocean Cay", "Nassau"], monthOffset: 2, from: 479, highlight: "Private marine reserve with great beaches." },
  { id: "ala-1", title: "Inside Passage Glacier Cruise", destination: "Alaska", cruiseLine: "Princess", ship: "Discovery Princess", nights: 7, departs: "Seattle", ports: ["Juneau", "Skagway", "Glacier Bay", "Ketchikan"], monthOffset: 6, from: 899, highlight: "Glacier Bay National Park, up close." },
  { id: "ala-2", title: "Alaska Wilderness", destination: "Alaska", cruiseLine: "Holland America", ship: "Koningsdam", nights: 7, departs: "Vancouver", ports: ["Ketchikan", "Juneau", "Icy Strait Point"], monthOffset: 6, from: 1049, highlight: "Classic, relaxed, and excellent for wildlife." },
  { id: "ala-3", title: "Alaska & Denali Cruisetour", destination: "Alaska", cruiseLine: "Holland America", ship: "Eurodam", nights: 14, departs: "Vancouver", ports: ["Glacier Bay", "Anchorage", "Denali (land)"], monthOffset: 7, from: 3299, highlight: "Cruise plus a rail journey into Denali." },
  { id: "med-1", title: "Greek Isles & Italy", destination: "Mediterranean", cruiseLine: "Celebrity", ship: "Celebrity Apex", nights: 10, departs: "Rome", ports: ["Santorini", "Mykonos", "Athens", "Naples"], monthOffset: 6, from: 2399, highlight: "Whitewashed islands and ancient ruins." },
  { id: "med-2", title: "Western Med Highlights", destination: "Mediterranean", cruiseLine: "MSC", ship: "MSC World Europa", nights: 7, departs: "Barcelona", ports: ["Marseille", "Genoa", "Civitavecchia", "Palma"], monthOffset: 5, from: 849, highlight: "Four countries in one week." },
  { id: "med-3", title: "Mediterranean Gems", destination: "Mediterranean", cruiseLine: "Viking", ship: "Viking Venus", nights: 11, departs: "Athens", ports: ["Kotor", "Dubrovnik", "Valletta", "Sorrento"], monthOffset: 8, from: 5199, highlight: "Adults-only, inclusive, destination-focused." },
  { id: "ne-1", title: "Norwegian Fjords", destination: "Northern Europe", cruiseLine: "Princess", ship: "Enchanted Princess", nights: 12, departs: "Southampton", ports: ["Geiranger", "Bergen", "Flåm", "Stavanger"], monthOffset: 7, from: 1699, highlight: "Dramatic fjords and storybook villages." },
  { id: "ne-2", title: "Baltic Capitals", destination: "Northern Europe", cruiseLine: "Norwegian", ship: "Norwegian Getaway", nights: 10, departs: "Copenhagen", ports: ["Stockholm", "Tallinn", "Helsinki"], monthOffset: 7, from: 1899, highlight: "Historic capitals on one itinerary." },
  { id: "ne-3", title: "Iceland & Norway Explorer", destination: "Northern Europe", cruiseLine: "Viking", ship: "Viking Mars", nights: 14, departs: "Bergen", ports: ["Reykjavik", "Akureyri", "Tromsø"], monthOffset: 9, from: 6499, highlight: "Midnight sun and northern lights country." },
  { id: "haw-1", title: "Hawaiian Islands", destination: "Hawaii", cruiseLine: "Norwegian", ship: "Pride of America", nights: 7, departs: "Honolulu", ports: ["Maui", "Hilo", "Kona", "Kauai"], monthOffset: 3, from: 1799, highlight: "Four islands, no flights between them." },
  { id: "haw-2", title: "Hawaii Roundtrip", destination: "Hawaii", cruiseLine: "Princess", ship: "Grand Princess", nights: 15, departs: "San Francisco", ports: ["Honolulu", "Maui", "Kona", "Ensenada"], monthOffset: 10, from: 2199, highlight: "A relaxed Pacific voyage." },
  { id: "mex-1", title: "Mexican Riviera", destination: "Mexican Riviera", cruiseLine: "Carnival", ship: "Carnival Panorama", nights: 7, departs: "Long Beach", ports: ["Cabo San Lucas", "Mazatlán", "Puerto Vallarta"], monthOffset: 2, from: 599, highlight: "Sun, beaches, and tacos on the Pacific." },
  { id: "mex-2", title: "Baja Getaway", destination: "Mexican Riviera", cruiseLine: "Princess", ship: "Emerald Princess", nights: 5, departs: "Los Angeles", ports: ["Ensenada", "Cabo San Lucas"], monthOffset: 1, from: 449, highlight: "A quick, affordable escape from the coast." },
  { id: "asi-1", title: "Japan Discovery", destination: "Asia", cruiseLine: "Princess", ship: "Diamond Princess", nights: 12, departs: "Tokyo", ports: ["Osaka", "Hiroshima", "Busan", "Nagasaki"], monthOffset: 9, from: 2999, highlight: "Temples, gardens, and bullet-train culture." },
  { id: "asi-2", title: "Southeast Asia Highlights", destination: "Asia", cruiseLine: "Celebrity", ship: "Celebrity Millennium", nights: 14, departs: "Singapore", ports: ["Bangkok", "Ho Chi Minh City", "Phuket"], monthOffset: 11, from: 2799, highlight: "Street food, temples, and beaches." },
  { id: "spa-1", title: "Tahiti & French Polynesia", destination: "South Pacific", cruiseLine: "Princess", ship: "Island Princess", nights: 14, departs: "Papeete", ports: ["Bora Bora", "Moorea", "Rangiroa"], monthOffset: 8, from: 3899, highlight: "Overwater-bungalow views from your balcony." },
  { id: "riv-1", title: "Danube Holiday Markets", destination: "River cruises", cruiseLine: "Viking", ship: "Viking Gullveig", nights: 8, departs: "Budapest", ports: ["Vienna", "Melk", "Passau", "Nuremberg"], monthOffset: 0, from: 2899, highlight: "Festive markets and castle towns." },
  { id: "riv-2", title: "Rhine Castles", destination: "River cruises", cruiseLine: "Viking", ship: "Viking Mimir", nights: 7, departs: "Basel", ports: ["Strasbourg", "Heidelberg", "Cologne"], monthOffset: 5, from: 3299, highlight: "Fairytale castles and wine villages." },
];

export type Match = {
  sailing: Sailing;
  departureMonth: string;
  score: number;
  reasons: string[]; // what matched
  misses: string[]; // close, but not exact
};

// Indexes line up with BUDGETS and LENGTHS in inquiry.ts.
const BUDGET_RANGE: [number, number][] = [[0, 1000], [1000, 2500], [2500, 5000], [5000, Infinity]];
const LENGTH_RANGE: [number, number][] = [[2, 5], [6, 9], [10, 14], [15, 99]];

export function suggestSailings(prefs: Preferences, budgets: string[], lengths: string[]): Match[] {
  const months = upcomingMonths(18);
  const lengthIdx = lengths.indexOf(prefs.length);
  const budgetIdx = budgets.indexOf(prefs.budget);
  const wantMonth = months.indexOf(prefs.month);

  return SAILINGS.map((sailing) => {
    let score = 0;
    const reasons: string[] = [];
    const misses: string[] = [];

    if (prefs.destination) {
      if (sailing.destination === prefs.destination) {
        score += 40;
        reasons.push(prefs.destination);
      } else score -= 100;
    }
    if (prefs.cruiseLine) {
      if (sailing.cruiseLine === prefs.cruiseLine) {
        score += 20;
        reasons.push(prefs.cruiseLine);
      } else misses.push(`Sails with ${sailing.cruiseLine}`);
    }
    if (lengthIdx >= 0) {
      const [lo, hi] = LENGTH_RANGE[lengthIdx];
      if (sailing.nights >= lo && sailing.nights <= hi) {
        score += 20;
        reasons.push(`${sailing.nights} nights`);
      } else {
        score -= Math.min(Math.abs(sailing.nights - lo), Math.abs(sailing.nights - hi)) * 2;
        misses.push(`${sailing.nights} nights`);
      }
    }
    if (budgetIdx >= 0) {
      const [lo, hi] = BUDGET_RANGE[budgetIdx];
      if (sailing.from >= lo && sailing.from < hi) {
        score += 15;
        reasons.push("In your budget");
      } else if (sailing.from < lo) {
        score += 5; // cheaper than asked is fine
        reasons.push("Under your budget");
      } else {
        score -= 10;
        misses.push("Above your budget");
      }
    }
    if (wantMonth >= 0) {
      const diff = Math.abs(sailing.monthOffset - wantMonth);
      if (diff === 0) {
        score += 20;
        reasons.push("Sails when you want");
      } else score -= diff * 3;
    }
    return { sailing, departureMonth: months[sailing.monthOffset] ?? "", score, reasons, misses };
  })
    .filter((m) => m.score > -50)
    .sort((a, b) => b.score - a.score || a.sailing.from - b.sailing.from)
    .slice(0, 6);
}
