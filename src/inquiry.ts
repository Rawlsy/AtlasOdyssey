export type Preferences = {
  destination: string;
  month: string;
  length: string;
  guests: string;
  budget: string;
  cruiseLine: string;
  // What matters most. "" means no preference. The values come from PRIORITIES below.
  travellers: string;
  focus: string;
  foodDrink: string;
  evenings: string;
  // Only the chat sets these. The three limits hold the exact numbers behind `length` and
  // `budget`, which in the chat are in the visitor's own terms rather than from the lists below.
  departurePort?: string;
  details?: string;
  minNights?: number | null;
  maxNights?: number | null;
  maxPerPerson?: number | null;
  party?: string; // who is going and in how many cabins, in words
  kids?: string; // the children's rough ages, for the search
  cabins?: number | null;
  fares?: number | null; // how many full fares the party is likely to pay
};

// What the visitor wants arranged. The worker accepts only these exact values (worker/index.ts,
// TRIP_TYPES), so keep the two lists in sync.
export const TRIP_TYPES = ["Cruise", "All-inclusive resort", "Full trip planning", "Not sure yet"] as const;
export type TripType = (typeof TRIP_TYPES)[number];

export type InquiryKind = "search" | "help" | "call";

export type Inquiry = {
  kind: InquiryKind;
  tripType?: TripType; // left out on requests that are about a cruise by nature
  name: string;
  email: string;
  phone?: string;
  contactPreference?: string;
  message?: string;
  preferences?: Partial<Preferences>;
  website?: string; // honeypot
};

export type Subscription = {
  email: string;
  name?: string;
  interest?: string;
  travelWindow?: string;
  source?: string;
  website?: string; // honeypot
};

export type FunnelEvent =
  | "card_opened"
  | "search_fallback_inquiry"
  | "call_cta_clicked"
  | "deal_opened"
  | "guide_unlocked"
  | "partner_clicked"
  | "destination_opened"
  | "service_clicked"
  | "chat_started"
  | "chat_results"
  | "chat_handoff";

export type SubmitState =
  | { state: "idle" }
  | { state: "sending" }
  | { state: "sent" }
  | { state: "error"; message: string };

export async function sendInquiry(inquiry: Inquiry): Promise<SubmitState> {
  // The owner needs to know who is going, not just how many.
  const prefs = inquiry.preferences;
  if (prefs?.party) inquiry = { ...inquiry, preferences: { ...prefs, guests: prefs.party } };
  try {
    const res = await fetch("/api/inquiries", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(inquiry),
    });
    if (res.ok) return { state: "sent" };
    const data = (await res.json().catch(() => ({}))) as { error?: string };
    return {
      state: "error",
      message: data.error ?? "Something went wrong. Please try again.",
    };
  } catch {
    return {
      state: "error",
      message: "We couldn't reach the server. Please try again in a moment.",
    };
  }
}

export async function sendSubscription(sub: Subscription): Promise<SubmitState> {
  try {
    const res = await fetch("/api/subscribe", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(sub),
    });
    if (res.ok) return { state: "sent" };
    const data = (await res.json().catch(() => ({}))) as { error?: string };
    return {
      state: "error",
      message: data.error ?? "Something went wrong. Please try again.",
    };
  } catch {
    return {
      state: "error",
      message: "We couldn't reach the server. Please try again in a moment.",
    };
  }
}

// Fire-and-forget, cookie-free funnel logging. Never blocks UI or throws.
export function trackEvent(name: FunnelEvent, label?: string): void {
  try {
    const payload = JSON.stringify({
      name,
      label: label?.slice(0, 80) ?? "",
      path: typeof window !== "undefined" ? window.location.pathname : "",
    });
    if (typeof navigator !== "undefined" && typeof navigator.sendBeacon === "function") {
      const blob = new Blob([payload], { type: "application/json" });
      if (navigator.sendBeacon("/api/events", blob)) return;
    }
    void fetch("/api/events", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: payload,
      keepalive: true,
    }).catch(() => {});
  } catch {
    // Ignore telemetry errors.
  }
}

export const DESTINATIONS = [
  "Caribbean",
  "Bahamas",
  "Alaska",
  "Mediterranean",
  "Northern Europe",
  "Hawaii",
  "Mexican Riviera",
  "Asia",
  "South Pacific",
  "River cruises",
];

// "What matters most?" questions. Each answer narrows which cruise line and ship fits, far more than
// destination alone. The worker accepts only these exact values (worker/index.ts, PRIORITY_CHOICES),
// so keep the two lists in sync. Every option is unique across questions so it can be shown as a chip.
export const PRIORITIES: {
  key: "travellers" | "focus" | "foodDrink" | "evenings";
  question: string;
  options: string[];
}[] = [
  { key: "travellers", question: "Adults only or family friendly?", options: ["Adults only", "Family friendly"] },
  { key: "focus", question: "Sailing the high seas or great ports?", options: ["The high seas", "Great ports", "A bit of both"] },
  { key: "foodDrink", question: "More about the food, the drinks, or both?", options: ["Great food", "Great drinks", "Food and drinks"] },
  { key: "evenings", question: "Nightlife or casino?", options: ["Nightlife", "Casino", "Nightlife and casino", "Quiet evenings"] },
];

export const LENGTHS = ["2 to 5 nights", "6 to 9 nights", "10 to 14 nights", "15+ nights"];

export const BUDGETS = [
  "Under $1,000 per person",
  "$1,000 to $2,500 per person",
  "$2,500 to $5,000 per person",
  "$5,000+ per person",
];

export const CABIN_TYPES = ["No preference", "Interior", "Oceanview", "Balcony", "Suite"];

export const CRUISE_LINES = [
  "Carnival",
  "Celebrity",
  "Disney",
  "Holland America",
  "MSC",
  "Norwegian",
  "Princess",
  "Royal Caribbean",
  "Virgin Voyages",
  "Viking",
];

export function upcomingMonths(count = 18): string[] {
  const out: string[] = [];
  const d = new Date();
  d.setDate(1);
  for (let i = 0; i < count; i++) {
    out.push(d.toLocaleDateString("en-US", { month: "long", year: "numeric" }));
    d.setMonth(d.getMonth() + 1);
  }
  return out;
}
