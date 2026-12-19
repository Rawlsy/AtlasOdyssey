export type Preferences = {
  destination: string;
  month: string;
  length: string;
  guests: string;
  budget: string;
  cruiseLine: string;
};

export type InquiryKind = "search" | "help" | "call" | "quiz";

export type Inquiry = {
  kind: InquiryKind;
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
  | "quiz_started"
  | "quiz_completed"
  | "card_opened"
  | "search_fallback_inquiry"
  | "call_cta_clicked"
  | "deal_opened"
  | "guide_unlocked"
  | "partner_clicked"
  | "destination_opened";

export type SubmitState =
  | { state: "idle" }
  | { state: "sending" }
  | { state: "sent" }
  | { state: "error"; message: string };

export async function sendInquiry(inquiry: Inquiry): Promise<SubmitState> {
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
