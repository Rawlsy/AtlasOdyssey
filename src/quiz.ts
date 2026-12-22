import { BUDGETS, LENGTHS, upcomingMonths, type Preferences } from "./inquiry";
import { suggestSailings, type Match } from "./sailings";

export type Travelers = "couple" | "family" | "group" | "solo";
export type Vibe = "beaches" | "scenery" | "culture" | "luxury" | "first";
export type Timing = "3-6m" | "6-12m" | "flexible";

export type QuizAnswers = {
  travelers: Travelers;
  vibe: Vibe;
  timing: Timing;
  budget: string;
};

export type LinePick = {
  name: string;
  reason: string;
};

export type QuizRecommendation = {
  summary: string;
  lines: LinePick[];
  suggestedPrefs: Preferences;
  matches: Match[];
};

const LINE_REASONS: Record<string, Record<Travelers | Vibe, string>> = {
  "Royal Caribbean": {
    couple: "Endless dining and entertainment with sleek Oasis- and Icon-class ships.",
    family: "Big-ship thrills, top-rated kids clubs, and easy private-island beach days.",
    group: "Something for every age bracket, from water slides to quiet solariums.",
    solo: "High-energy ships with great live music and flexible dining.",
    beaches: "Strong Caribbean and Bahamas routes anchored by Perfect Day at CocoCay.",
    scenery: "Great Alaska and Mediterranean itineraries with panoramic observation lounges.",
    culture: "Port-intensive European routes paired with lively evenings back onboard.",
    luxury: "Suite Neighborhood perks offer a boutique retreat on a mega-ship.",
    first: "Intuitive, stress-free first cruises with easy U.S. departure ports.",
  },
  Disney: {
    couple: "Impeccable service, Broadway-caliber shows, and quiet adults-only zones.",
    family: "Unmatched family magic, rotational dining, and Castaway Cay beach days.",
    group: "Multi-generational favorite where grandparents and grandkids both feel spoiled.",
    solo: "Warm, welcoming crew and curated adult lounges.",
    beaches: "Private island stops built for effortless, relaxing beach days.",
    scenery: "Wonderful Alaska sailings tailored for families.",
    culture: "Thoughtful excursions with family-friendly pacing.",
    luxury: "Concierge-level cabins and standout dining service.",
    first: "Seamless logistics and caring staff make first-time cruising effortless.",
  },
  Celebrity: {
    couple: "Modern resort aesthetic, standout food, and calm, grown-up ambiance.",
    family: "Refined spaces that still welcome older kids and teens.",
    group: "Upscale dining and stylish bars ideal for milestone celebrations.",
    solo: "Polished ships with Edge-class Infinite Verandas and great solo lounges.",
    beaches: "Elevated Southern Caribbean sailings with longer port days.",
    scenery: "Floor-to-ceiling ocean views designed for glaciers and coastlines.",
    culture: "Overnight stays and curated culinary tours in the Mediterranean.",
    luxury: "The Retreat offers suite-only dining, sun deck, and concierge perks.",
    first: "An easy step above mass-market cruising without feeling stuffy.",
  },
  Princess: {
    couple: "Classic, relaxed pacing with MedallionClass convenience and great dining.",
    family: "Balanced ships that keep multi-gen groups comfortable and connected.",
    group: "Strong group value and effortless onboard coordination for larger parties.",
    solo: "Friendly atmosphere, classic enrichment talks, and easy U.S. embarkation.",
    beaches: "Warm-weather escapes from Florida and California at solid value.",
    scenery: "Top-tier Alaska access—including Glacier Bay—plus Norwegian fjords.",
    culture: "Destination-rich Europe and Japan sailings with authentic local flavor.",
    luxury: "Reserve Collection suites pair privacy with smooth, classic service.",
    first: "Approachable, reliable, and widely loved by first-time cruisers.",
  },
  "Holland America": {
    couple: "Unhurried ships, live music walks, and attentive classic service.",
    family: "Best for quieter multi-gen trips focused on wildlife and ports.",
    group: "Spacious teak promenades and great Alaska cruisetour options.",
    solo: "Welcoming, destination-focused vibe with enrichment programming.",
    beaches: "Easy Half Moon Cay stops on unhurried Caribbean voyages.",
    scenery: "Deep Alaska and Denali access with Glacier Bay park rangers onboard.",
    culture: "Longer port calls and regionally inspired menus.",
    luxury: "Intimate mid-size ships with timeless hospitality.",
    first: "Calm, well-organized sailings without overwhelming crowds.",
  },
  Viking: {
    couple: "Adults-only serenity, included excursions, and Scandinavian design.",
    family: "Strictly 18+—ideal for adult family reunions and milestone trips.",
    group: "Intimate ships with no casinos or nickel-and-diming for adult groups.",
    solo: "Safe, intellectually curious voyages with welcoming dining.",
    beaches: "Focused more on harbors and culture than beach resorts.",
    scenery: "Unrivaled fjord, Iceland, and Danube/Rhine river views.",
    culture: "An included shore excursion in almost every port and rich lectures.",
    luxury: "All-veranda ships, fine wine with meals, and calm elegance.",
    first: "Clear, inclusive pricing makes budgeting your first big voyage simple.",
  },
  "Virgin Voyages": {
    couple: "Adults-only, no buffets, Michelin-inspired dining, and zero dress codes.",
    family: "Adults-only (18+)—great for parents taking a kid-free getaway.",
    group: "Vibrant, modern friend-trip energy with included specialty dining.",
    solo: "Dedicated solo cabins and social mixers built into the voyage.",
    beaches: "Long stays in Bimini and warm Caribbean islands.",
    scenery: "Scenic European sun-and-sea itineraries out of Barcelona and Athens.",
    culture: "Late-night port stays in classic Mediterranean cities.",
    luxury: "RockStar Quarters include priority access and private deck spaces.",
    first: "Feels like a stylish boutique hotel at sea, with tips and Wi-Fi included.",
  },
  Norwegian: {
    couple: "Freestyle dining with no fixed seat times and strong solo/couple perks.",
    family: "Flexible scheduling and fun ships that let families move at their own pace.",
    group: "Easy mix of cabin types and dining flexibility for varied tastes.",
    solo: "Industry-leading Studio cabins and dedicated Solo Cruiser Lounges.",
    beaches: "Easy Bahamas, Caribbean, and Mexican Riviera departures.",
    scenery: "Inter-island Hawaii sailing with zero flights between islands.",
    culture: "Port-packed European itineraries with flexible dining hours.",
    luxury: "The Haven delivers a private ship-within-a-ship sanctuary.",
    first: "Low-pressure dress codes and simple, flexible scheduling.",
  },
  Carnival: {
    couple: "Lively entertainment and standout short-escape value.",
    family: "Budget-friendly fun with casual dining everyone enjoys.",
    group: "Affordable fares make it easy for large friend or family groups to say yes.",
    solo: "Upbeat, social atmosphere with plenty of casual hangout spots.",
    beaches: "Frequent Caribbean, Bahamas, and Mexican Riviera beach getaways.",
    scenery: "Value-packed seasonal Alaska sailings out of Seattle.",
    culture: "Easy starter ports with relaxed shore days.",
    luxury: "Value-focused line rather than ultra-luxury.",
    first: "Lowest barrier to entry for a fun, easy 3- to 5-night trial run.",
  },
  MSC: {
    couple: "Glamorous European-style ships with strong pricing in the Med and Caribbean.",
    family: "Frequent kids-sail-free promos and a serene private reserve at Ocean Cay.",
    group: "Attractive group rates and stylish ships across major ports.",
    solo: "Strong fare value for international itineraries.",
    beaches: "Ocean Cay MSC Marine Reserve offers late-night lighthouse beach stays.",
    scenery: "Modern ships featuring sweeping ocean-view promenades.",
    culture: "Authentic Mediterranean routes departing Barcelona, Rome, and Genoa.",
    luxury: "MSC Yacht Club delivers private butler service and calm luxury.",
    first: "Great value when you want newer hardware at a lower starting price.",
  },
};

function pickDestination(vibe: Vibe, budget: string): string {
  if (vibe === "scenery") return "Alaska";
  if (vibe === "culture") return budget === BUDGETS[3] ? "River cruises" : "Mediterranean";
  if (vibe === "luxury") return budget === BUDGETS[3] ? "River cruises" : "Mediterranean";
  if (vibe === "first") return budget === BUDGETS[0] ? "Bahamas" : "Caribbean";
  return "Caribbean";
}

function pickLines(travelers: Travelers, vibe: Vibe, budget: string): string[] {
  const highBudget = budget === BUDGETS[2] || budget === BUDGETS[3];
  const lowBudget = budget === BUDGETS[0];

  if (vibe === "scenery") {
    return highBudget
      ? ["Princess", "Holland America", "Viking"]
      : ["Princess", "Holland America", "Norwegian"];
  }
  if (vibe === "culture") {
    if (travelers === "family") return ["Celebrity", "Royal Caribbean", "MSC"];
    return highBudget
      ? ["Viking", "Celebrity", "Princess"]
      : ["Celebrity", "MSC", "Norwegian"];
  }
  if (vibe === "luxury") {
    return travelers === "family"
      ? ["Celebrity", "Disney", "Princess"]
      : ["Viking", "Celebrity", "Virgin Voyages"];
  }
  if (vibe === "first") {
    if (travelers === "family") return ["Royal Caribbean", "Disney", "Carnival"];
    if (travelers === "solo") return ["Norwegian", "Virgin Voyages", "Celebrity"];
    return lowBudget
      ? ["Carnival", "Royal Caribbean", "MSC"]
      : ["Royal Caribbean", "Princess", "Celebrity"];
  }
  // beaches
  if (travelers === "family") return ["Royal Caribbean", "Disney", "MSC"];
  if (travelers === "group") return ["Royal Caribbean", "Celebrity", "Carnival"];
  if (travelers === "solo") return ["Norwegian", "Virgin Voyages", "Celebrity"];
  return highBudget
    ? ["Celebrity", "Virgin Voyages", "Royal Caribbean"]
    : ["Royal Caribbean", "Carnival", "MSC"];
}

function pickMonth(timing: Timing, destination: string): string {
  const months = upcomingMonths(18);
  if (timing === "3-6m") return months[4] ?? "";
  if (timing === "6-12m") {
    return destination === "Alaska" ? months[6] ?? "" : months[8] ?? "";
  }
  return "";
}

function pickLength(vibe: Vibe, travelers: Travelers): string {
  if (vibe === "first") return LENGTHS[0];
  if (vibe === "culture" || vibe === "luxury") return LENGTHS[2];
  if (travelers === "group" || travelers === "family") return LENGTHS[1];
  return LENGTHS[1];
}

const VIBE_LABELS: Record<Vibe, string> = {
  beaches: "sun-and-beach escape",
  scenery: "scenic glacier & fjord voyage",
  culture: "culture-rich itinerary",
  luxury: "elevated, relaxed sailing",
  first: "easy first-time cruise",
};

const TRAVELER_LABELS: Record<Travelers, string> = {
  couple: "for two",
  family: "for the whole family",
  group: "for your group",
  solo: "as a solo traveler",
};

export function recommendFromQuiz(answers: QuizAnswers): QuizRecommendation {
  const destination = pickDestination(answers.vibe, answers.budget);
  const lines = pickLines(answers.travelers, answers.vibe, answers.budget).map((name) => ({
    name,
    reason: LINE_REASONS[name]?.[answers.vibe] ?? LINE_REASONS[name]?.[answers.travelers] ?? "",
  }));

  const guestsMap: Record<Travelers, string> = {
    couple: "2",
    family: "4",
    group: "6+",
    solo: "1",
  };

  const suggestedPrefs: Preferences = {
    destination,
    month: pickMonth(answers.timing, destination),
    length: pickLength(answers.vibe, answers.travelers),
    guests: guestsMap[answers.travelers],
    budget: answers.budget,
    cruiseLine: "",
    travellers: answers.travelers === "family" ? "Family friendly" : "",
    focus: "",
    foodDrink: "",
    evenings: "",
  };

  let matches = suggestSailings(suggestedPrefs, BUDGETS, LENGTHS).slice(0, 3);
  if (matches.length === 0) {
    matches = suggestSailings(
      { ...suggestedPrefs, length: "", budget: "", month: "" },
      BUDGETS,
      LENGTHS,
    ).slice(0, 3);
  }

  return {
    summary: `Best fit: ${destination} · ${VIBE_LABELS[answers.vibe]} ${TRAVELER_LABELS[answers.travelers]}`,
    lines,
    suggestedPrefs,
    matches,
  };
}
