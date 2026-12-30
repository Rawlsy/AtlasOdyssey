// D1 schema and row types for the admin section.
//
// The schema is created lazily (CREATE TABLE IF NOT EXISTS) the first time an isolate
// touches the database, so a fresh auto-provisioned D1 works without a migration step.
// Money is stored as integer cents; dates are ISO "YYYY-MM-DD" strings.

export const BOOKING_TYPES = ["hotel", "cruise", "package"] as const;
export const BOOKING_STATUSES = ["quoted", "booked", "completed", "cancelled"] as const;
export const COMMISSION_STATUSES = ["pending", "paid"] as const;
export const EXTRACT_MODES = ["selector", "regex", "json", "hotel"] as const;

export type BookingType = (typeof BOOKING_TYPES)[number];
export type BookingStatus = (typeof BOOKING_STATUSES)[number];
export type CommissionStatus = (typeof COMMISSION_STATUSES)[number];
export type ExtractMode = (typeof EXTRACT_MODES)[number];

export interface Booking {
  id: number;
  client_name: string;
  client_email: string;
  client_phone: string;
  booking_type: BookingType;
  supplier: string;
  confirmation_number: string;
  destination: string;
  /** Hotel/resort name, ship name, or package name. */
  property_name: string;
  /** Room type, cabin category, or package tier. */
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
  /** Last day the booking can be cancelled/rebooked for a full refund. */
  full_refund_date: string | null;
  notes: string;
  // Price-drop checker config
  price_check_enabled: number;
  price_check_url: string;
  price_extract_mode: ExtractMode;
  /** CSS selector, regex (first capture group), or dot path into JSON — per mode. Unused for "hotel". */
  price_extract_pattern: string;
  last_price_cents: number | null;
  last_checked_at: string | null;
  last_check_error: string | null;
  created_at: string;
  updated_at: string;
}

export interface PriceCheck {
  id: number;
  booking_id: number;
  checked_at: string;
  price_cents: number | null;
  ok: number;
  error: string | null;
  trigger: "manual" | "scheduled";
}

const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS bookings (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    client_name TEXT NOT NULL,
    client_email TEXT NOT NULL DEFAULT '',
    client_phone TEXT NOT NULL DEFAULT '',
    booking_type TEXT NOT NULL DEFAULT 'hotel',
    supplier TEXT NOT NULL DEFAULT '',
    confirmation_number TEXT NOT NULL DEFAULT '',
    destination TEXT NOT NULL DEFAULT '',
    property_name TEXT NOT NULL DEFAULT '',
    room_category TEXT NOT NULL DEFAULT '',
    travelers INTEGER NOT NULL DEFAULT 1,
    travel_start TEXT,
    travel_end TEXT,
    booked_on TEXT,
    status TEXT NOT NULL DEFAULT 'booked',
    total_price_cents INTEGER NOT NULL DEFAULT 0,
    amount_paid_cents INTEGER NOT NULL DEFAULT 0,
    commission_cents INTEGER NOT NULL DEFAULT 0,
    commission_status TEXT NOT NULL DEFAULT 'pending',
    final_payment_date TEXT,
    full_refund_date TEXT,
    notes TEXT NOT NULL DEFAULT '',
    price_check_enabled INTEGER NOT NULL DEFAULT 0,
    price_check_url TEXT NOT NULL DEFAULT '',
    price_extract_mode TEXT NOT NULL DEFAULT 'selector',
    price_extract_pattern TEXT NOT NULL DEFAULT '',
    last_price_cents INTEGER,
    last_checked_at TEXT,
    last_check_error TEXT,
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
    updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
  )`,
  `CREATE TABLE IF NOT EXISTS price_checks (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    booking_id INTEGER NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
    checked_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
    price_cents INTEGER,
    ok INTEGER NOT NULL,
    error TEXT,
    trigger TEXT NOT NULL DEFAULT 'manual'
  )`,
  // The lowest price already emailed to the owner, per booking (see priceAlerts.ts).
  `CREATE TABLE IF NOT EXISTS price_alerts (
    booking_id INTEGER PRIMARY KEY REFERENCES bookings(id) ON DELETE CASCADE,
    price_cents INTEGER NOT NULL,
    sent_at TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_price_checks_booking ON price_checks(booking_id, checked_at)`,
];

let schemaReady: Promise<void> | null = null;

export function ensureSchema(db: D1Database): Promise<void> {
  if (!schemaReady) {
    schemaReady = db
      .batch(SCHEMA.map((sql) => db.prepare(sql)))
      .then(() => undefined)
      .catch((err) => {
        schemaReady = null; // retry on next request
        throw err;
      });
  }
  return schemaReady;
}

/** Columns an admin may write through the API (everything except ids/timestamps/check results). */
export const WRITABLE_COLUMNS = [
  "client_name",
  "client_email",
  "client_phone",
  "booking_type",
  "supplier",
  "confirmation_number",
  "destination",
  "property_name",
  "room_category",
  "travelers",
  "travel_start",
  "travel_end",
  "booked_on",
  "status",
  "total_price_cents",
  "amount_paid_cents",
  "commission_cents",
  "commission_status",
  "final_payment_date",
  "full_refund_date",
  "notes",
  "price_check_enabled",
  "price_check_url",
  "price_extract_mode",
  "price_extract_pattern",
] as const;

export type WritableColumn = (typeof WRITABLE_COLUMNS)[number];
export type BookingInput = Pick<Booking, WritableColumn>;
