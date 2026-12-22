const usd = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });

export function money(cents: number | null | undefined): string {
  return cents == null ? "—" : usd.format(cents / 100);
}

/** "1,234.50" -> 123450 */
export function dollarsToCents(value: string): number {
  const n = Number(value.replace(/[^0-9.]/g, ""));
  return Number.isFinite(n) ? Math.round(n * 100) : 0;
}

export function centsToDollars(cents: number): string {
  return cents ? (cents / 100).toFixed(2) : "";
}

export function date(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso.length === 10 ? `${iso}T00:00:00` : iso);
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

export function dateTime(iso: string | null | undefined): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
}

/** Whole days from today until an ISO date (negative if past). */
export function daysUntil(iso: string | null | undefined): number | null {
  if (!iso) return null;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const target = new Date(`${iso}T00:00:00`);
  return Math.round((target.getTime() - today.getTime()) / 86_400_000);
}

export function daysLabel(iso: string | null | undefined): string {
  const d = daysUntil(iso);
  if (d === null) return "";
  if (d < 0) return `${-d}d ago`;
  if (d === 0) return "today";
  return `in ${d}d`;
}

export const TYPE_LABEL = { hotel: "Hotel / resort", cruise: "Cruise", package: "Vacation package" } as const;
export const PROPERTY_LABEL = { hotel: "Hotel / resort", cruise: "Ship & sailing", package: "Package" } as const;
export const ROOM_LABEL = { hotel: "Room type", cruise: "Cabin category", package: "Package tier / room" } as const;
