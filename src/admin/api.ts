// Client-side types + API helpers for the admin section (mirrors worker/db.ts).

export type BookingType = "hotel" | "cruise" | "package";
export type BookingStatus = "quoted" | "booked" | "completed" | "cancelled";
export type CommissionStatus = "pending" | "paid";
export type ExtractMode = "selector" | "regex" | "json" | "hotel";

export interface Booking {
  id: number;
  client_name: string;
  client_email: string;
  client_phone: string;
  booking_type: BookingType;
  supplier: string;
  confirmation_number: string;
  destination: string;
  property_name: string;
  room_category: string;
  travelers: number;
  travel_start: string | null;
  travel_end: string | null;
  booked_on: string | null;
  status: BookingStatus;
  total_price_cents: number;
  amount_paid_cents: number;
  commission_cents: number;
  commission_status: CommissionStatus;
  final_payment_date: string | null;
  full_refund_date: string | null;
  notes: string;
  price_check_enabled: number;
  price_check_url: string;
  price_extract_mode: ExtractMode;
  price_extract_pattern: string;
  last_price_cents: number | null;
  last_checked_at: string | null;
  last_check_error: string | null;
  created_at: string;
  updated_at: string;
}

export type BookingInput = Omit<
  Booking,
  "id" | "created_at" | "updated_at" | "last_price_cents" | "last_checked_at" | "last_check_error"
>;

export interface PriceCheck {
  id: number;
  booking_id: number;
  checked_at: string;
  price_cents: number | null;
  ok: number;
  error: string | null;
  trigger: "manual" | "scheduled";
}

export interface CheckResult {
  booking_id: number;
  label: string;
  ok: boolean;
  price_cents: number | null;
  paid_cents: number;
  drop_cents: number;
  matched?: string;
  error: string | null;
}

export interface SpyRun {
  ran_at: string;
  checked: number;
  /** Watched, but with no page to read: the owner checks these. */
  by_hand: number;
  failed: number;
  drops: number;
  results: CheckResult[];
}

export interface Stats {
  year: string;
  all_time: {
    sales_cents: number;
    commission_cents: number;
    commission_paid_cents: number;
    commission_pending_cents: number;
    client_balance_cents: number;
    bookings: number;
  };
  this_year: { sales_cents: number; commission_cents: number; bookings: number };
  by_status: Partial<Record<BookingStatus, number>>;
  upcoming_deadlines: Pick<
    Booking,
    "id" | "client_name" | "property_name" | "supplier" | "full_refund_date" | "final_payment_date" | "price_check_enabled"
  >[];
  price_drops: (Pick<
    Booking,
    "id" | "client_name" | "property_name" | "supplier" | "total_price_cents" | "last_price_cents" | "last_checked_at" | "full_refund_date"
  > & { drop_cents: number })[];
  spy: { watching: number; last_checked_at: string | null; email_ready: boolean };
}

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

/** Fired when any call returns 401 so the shell can show the login screen. */
export const UNAUTHORIZED_EVENT = "ao-admin-unauthorized";

export async function api<T>(path: string, init?: { method?: string; body?: unknown }): Promise<T> {
  const res = await fetch(`/api/admin${path}`, {
    method: init?.method ?? "GET",
    headers: init?.body !== undefined ? { "Content-Type": "application/json" } : undefined,
    body: init?.body !== undefined ? JSON.stringify(init.body) : undefined,
    credentials: "same-origin",
  });
  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) {
    if (res.status === 401 && path !== "/login") window.dispatchEvent(new Event(UNAUTHORIZED_EVENT));
    throw new ApiError(res.status, data.error ?? `Request failed (${res.status})`);
  }
  return data;
}
