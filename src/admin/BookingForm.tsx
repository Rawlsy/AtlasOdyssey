import { useState, type FormEvent } from "react";
import { api, type Booking, type BookingInput, type BookingStatus, type BookingType, type CommissionStatus, type ExtractMode } from "./api";
import { PROPERTY_LABEL, ROOM_LABEL, TYPE_LABEL, centsToDollars, dollarsToCents, money } from "./format";

interface Props {
  booking: Booking | null;
  onSave: (saved: Booking) => void;
  onClose: () => void;
}

const PATTERN_PLACEHOLDER: Record<ExtractMode, string> = {
  selector: 'e.g. meta[itemprop="price"]  or  .total-price',
  regex: 'e.g. "totalPrice"\\s*:\\s*"?([\\d,.]+)',
  json: "e.g. data.offers[0].price",
  hotel: "",
};

const PATTERN_HINT: Record<ExtractMode, string> = {
  selector: "CSS selector for the price element. Reads content/data-price/value attributes first, otherwise the element text.",
  regex: "Case-insensitive regex. Use parentheses ( ) around the price number; otherwise the whole match is parsed.",
  json: "Dot path into a JSON response (supports array indices like items[0].total).",
  hotel: "",
};

export function BookingForm({ booking, onSave, onClose }: Props) {
  const [clientName, setClientName] = useState(booking?.client_name ?? "");
  const [clientEmail, setClientEmail] = useState(booking?.client_email ?? "");
  const [clientPhone, setClientPhone] = useState(booking?.client_phone ?? "");
  const [bookingType, setBookingType] = useState<BookingType>(booking?.booking_type ?? "hotel");
  const [status, setStatus] = useState<BookingStatus>(booking?.status ?? "booked");
  const [supplier, setSupplier] = useState(booking?.supplier ?? "");
  const [confirmation, setConfirmation] = useState(booking?.confirmation_number ?? "");
  const [destination, setDestination] = useState(booking?.destination ?? "");
  const [propertyName, setPropertyName] = useState(booking?.property_name ?? "");
  const [roomCategory, setRoomCategory] = useState(booking?.room_category ?? "");
  const [travelers, setTravelers] = useState(String(booking?.travelers ?? 2));
  const [travelStart, setTravelStart] = useState(booking?.travel_start ?? "");
  const [travelEnd, setTravelEnd] = useState(booking?.travel_end ?? "");
  const [bookedOn, setBookedOn] = useState(booking?.booked_on ?? new Date().toISOString().slice(0, 10));
  const [totalPrice, setTotalPrice] = useState(booking ? centsToDollars(booking.total_price_cents) : "");
  const [amountPaid, setAmountPaid] = useState(booking ? centsToDollars(booking.amount_paid_cents) : "");
  const [commission, setCommission] = useState(booking ? centsToDollars(booking.commission_cents) : "");
  const [commissionStatus, setCommissionStatus] = useState<CommissionStatus>(booking?.commission_status ?? "pending");
  const [finalPaymentDate, setFinalPaymentDate] = useState(booking?.final_payment_date ?? "");
  const [fullRefundDate, setFullRefundDate] = useState(booking?.full_refund_date ?? "");
  const [notes, setNotes] = useState(booking?.notes ?? "");

  const [spyEnabled, setSpyEnabled] = useState(Boolean(booking?.price_check_enabled));
  const [spyUrl, setSpyUrl] = useState(booking?.price_check_url ?? "");
  const [spyMode, setSpyMode] = useState<ExtractMode>(booking?.price_extract_mode ?? "hotel");
  const [spyPattern, setSpyPattern] = useState(booking?.price_extract_pattern ?? "");

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{ ok: boolean; text: string } | null>(null);

  async function handleTest() {
    setTesting(true);
    setTestResult(null);
    try {
      const res = await api<{ ok: boolean; price_cents?: number; matched?: string; error?: string }>("/spy/test", {
        method: "POST",
        body: {
          price_check_url: spyUrl,
          price_extract_mode: spyMode,
          price_extract_pattern: spyPattern,
          property_name: propertyName,
          destination,
          room_category: roomCategory,
          travel_start: travelStart,
          travel_end: travelEnd,
          travelers: Number(travelers) || 1,
        },
      });
      setTestResult(
        res.ok
          ? { ok: true, text: `Found price: ${money(res.price_cents)}${res.matched ? ` (${res.matched})` : ""}` }
          : { ok: false, text: res.error ?? "Check failed." },
      );
    } catch (err) {
      setTestResult({ ok: false, text: err instanceof Error ? err.message : "Test failed." });
    } finally {
      setTesting(false);
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    const payload: BookingInput = {
      client_name: clientName.trim(),
      client_email: clientEmail.trim(),
      client_phone: clientPhone.trim(),
      booking_type: bookingType,
      status,
      supplier: supplier.trim(),
      confirmation_number: confirmation.trim(),
      destination: destination.trim(),
      property_name: propertyName.trim(),
      room_category: roomCategory.trim(),
      travelers: Math.max(1, Number(travelers) || 1),
      travel_start: travelStart || null,
      travel_end: travelEnd || null,
      booked_on: bookedOn || null,
      total_price_cents: dollarsToCents(totalPrice),
      amount_paid_cents: dollarsToCents(amountPaid),
      commission_cents: dollarsToCents(commission),
      commission_status: commissionStatus,
      final_payment_date: finalPaymentDate || null,
      full_refund_date: fullRefundDate || null,
      notes,
      price_check_enabled: spyEnabled ? 1 : 0,
      price_check_url: spyUrl.trim(),
      price_extract_mode: spyMode,
      price_extract_pattern: spyPattern.trim(),
    };
    try {
      const res = booking
        ? await api<{ booking: Booking }>(`/bookings/${booking.id}`, { method: "PUT", body: payload })
        : await api<{ booking: Booking }>("/bookings", { method: "POST", body: payload });
      onSave(res.booking);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save booking.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="adm-overlay" onClick={onClose}>
      <form className="adm-modal" onClick={(e) => e.stopPropagation()} onSubmit={handleSubmit}>
        <div className="adm-modal-head">
          <h2>{booking ? `Edit booking — ${booking.client_name}` : "New booking"}</h2>
          <button type="button" className="adm-btn adm-btn--ghost adm-btn--sm" onClick={onClose}>
            Close
          </button>
        </div>

        {error && <div className="adm-banner adm-banner--err">{error}</div>}

        <div className="adm-form-grid">
          <div className="adm-field">
            <label htmlFor="f-client">Client name *</label>
            <input id="f-client" className="adm-input" required value={clientName} onChange={(e) => setClientName(e.target.value)} />
          </div>
          <div className="adm-field">
            <label htmlFor="f-email">Client email</label>
            <input id="f-email" className="adm-input" type="email" value={clientEmail} onChange={(e) => setClientEmail(e.target.value)} />
          </div>
          <div className="adm-field">
            <label htmlFor="f-phone">Client phone</label>
            <input id="f-phone" className="adm-input" value={clientPhone} onChange={(e) => setClientPhone(e.target.value)} />
          </div>
        </div>

        <div className="adm-form-section">
          <h3>Trip details</h3>
          <div className="adm-form-grid">
            <div className="adm-field">
              <label htmlFor="f-type">Type</label>
              <select id="f-type" className="adm-select" value={bookingType} onChange={(e) => {
                  const next = e.target.value as BookingType;
                  setBookingType(next);
                  // Google Hotels only knows hotels; anything else needs a page to read.
                  if (next === "hotel" && !spyUrl) setSpyMode("hotel");
                  else if (next !== "hotel" && spyMode === "hotel") setSpyMode("selector");
                }}>
                {(Object.keys(TYPE_LABEL) as BookingType[]).map((t) => (
                  <option key={t} value={t}>
                    {TYPE_LABEL[t]}
                  </option>
                ))}
              </select>
            </div>
            <div className="adm-field">
              <label htmlFor="f-status">Status</label>
              <select id="f-status" className="adm-select" value={status} onChange={(e) => setStatus(e.target.value as BookingStatus)}>
                <option value="quoted">Quoted</option>
                <option value="booked">Booked</option>
                <option value="completed">Completed</option>
                <option value="cancelled">Cancelled</option>
              </select>
            </div>
            <div className="adm-field">
              <label htmlFor="f-travelers">Travelers</label>
              <input id="f-travelers" className="adm-input" type="number" min="1" max="99" value={travelers} onChange={(e) => setTravelers(e.target.value)} />
            </div>
            <div className="adm-field">
              <label htmlFor="f-supplier">Supplier / brand</label>
              <input id="f-supplier" className="adm-input" placeholder="e.g. Royal Caribbean, Disney, Hyatt" value={supplier} onChange={(e) => setSupplier(e.target.value)} />
            </div>
            <div className="adm-field">
              <label htmlFor="f-conf">Confirmation #</label>
              <input id="f-conf" className="adm-input" value={confirmation} onChange={(e) => setConfirmation(e.target.value)} />
            </div>
            <div className="adm-field">
              <label htmlFor="f-dest">Destination</label>
              <input id="f-dest" className="adm-input" value={destination} onChange={(e) => setDestination(e.target.value)} />
            </div>
            <div className="adm-field">
              <label htmlFor="f-prop">{PROPERTY_LABEL[bookingType]}</label>
              <input id="f-prop" className="adm-input" value={propertyName} onChange={(e) => setPropertyName(e.target.value)} />
            </div>
            <div className="adm-field">
              <label htmlFor="f-room">{ROOM_LABEL[bookingType]}</label>
              <input id="f-room" className="adm-input" value={roomCategory} onChange={(e) => setRoomCategory(e.target.value)} />
            </div>
            <div className="adm-field">
              <label htmlFor="f-booked">Booked on</label>
              <input id="f-booked" className="adm-input" type="date" value={bookedOn} onChange={(e) => setBookedOn(e.target.value)} />
            </div>
            <div className="adm-field">
              <label htmlFor="f-start">Travel start</label>
              <input id="f-start" className="adm-input" type="date" value={travelStart} onChange={(e) => setTravelStart(e.target.value)} />
            </div>
            <div className="adm-field">
              <label htmlFor="f-end">Travel end</label>
              <input id="f-end" className="adm-input" type="date" value={travelEnd} onChange={(e) => setTravelEnd(e.target.value)} />
            </div>
          </div>
        </div>

        <div className="adm-form-section">
          <h3>Money &amp; deadlines</h3>
          <div className="adm-form-grid">
            <div className="adm-field">
              <label htmlFor="f-total">Total price (USD)</label>
              <input id="f-total" className="adm-input" inputMode="decimal" placeholder="0.00" value={totalPrice} onChange={(e) => setTotalPrice(e.target.value)} />
            </div>
            <div className="adm-field">
              <label htmlFor="f-paid">Amount paid (USD)</label>
              <input id="f-paid" className="adm-input" inputMode="decimal" placeholder="0.00" value={amountPaid} onChange={(e) => setAmountPaid(e.target.value)} />
            </div>
            <div className="adm-field">
              <label htmlFor="f-comm">Commission (fixed USD)</label>
              <input id="f-comm" className="adm-input" inputMode="decimal" placeholder="0.00" value={commission} onChange={(e) => setCommission(e.target.value)} />
            </div>
            <div className="adm-field">
              <label htmlFor="f-comm-status">Commission status</label>
              <select
                id="f-comm-status"
                className="adm-select"
                value={commissionStatus}
                onChange={(e) => setCommissionStatus(e.target.value as CommissionStatus)}
              >
                <option value="pending">Pending</option>
                <option value="paid">Paid</option>
              </select>
            </div>
            <div className="adm-field">
              <label htmlFor="f-final">Final payment date</label>
              <input id="f-final" className="adm-input" type="date" value={finalPaymentDate} onChange={(e) => setFinalPaymentDate(e.target.value)} />
            </div>
            <div className="adm-field">
              <label htmlFor="f-refund">Full refund date</label>
              <input id="f-refund" className="adm-input" type="date" value={fullRefundDate} onChange={(e) => setFullRefundDate(e.target.value)} />
              <p className="adm-hint">Last day to cancel/rebook without penalty.</p>
            </div>
          </div>
        </div>

        <div className="adm-form-section">
          <h3>Price-drop spy</h3>
          <div className="adm-form-grid">
            <div className="adm-field adm-span-full">
              <label className="adm-checkbox">
                <input type="checkbox" checked={spyEnabled} onChange={(e) => setSpyEnabled(e.target.checked)} />
                Track this price daily until the full refund date
              </label>
              <p className="adm-hint">
                You get an email when the price falls below the total price. Google Hotels finds a hotel by the name, room type and
                dates above. To check a price by hand instead, pick another way and leave the selector empty: the daily email reminds
                you.
              </p>
            </div>
            <div className="adm-field adm-span-full">
              <label htmlFor="f-spy-url">Price page URL{spyMode === "hotel" ? " (optional, linked in the email)" : ""}</label>
              <input
                id="f-spy-url"
                className="adm-input"
                type="url"
                placeholder="https://..."
                value={spyUrl}
                onChange={(e) => setSpyUrl(e.target.value)}
              />
            </div>
            <div className="adm-field">
              <label htmlFor="f-spy-mode">How to find the price</label>
              <select id="f-spy-mode" className="adm-select" value={spyMode} onChange={(e) => setSpyMode(e.target.value as ExtractMode)}>
                {bookingType === "hotel" && <option value="hotel">Google Hotels</option>}
                <option value="selector">CSS selector (HTML)</option>
                <option value="regex">Regex</option>
                <option value="json">JSON path</option>
              </select>
            </div>
            {spyMode !== "hotel" && (
              <div className="adm-field" style={{ gridColumn: "span 2" }}>
                <label htmlFor="f-spy-pat">Selector / pattern</label>
                <input
                  id="f-spy-pat"
                  className="adm-input"
                  placeholder={PATTERN_PLACEHOLDER[spyMode]}
                  value={spyPattern}
                  onChange={(e) => setSpyPattern(e.target.value)}
                />
                <p className="adm-hint">{PATTERN_HINT[spyMode]}</p>
              </div>
            )}
            <div className="adm-span-full adm-inline-form">
              <button type="button" className="adm-btn adm-btn--sm" onClick={handleTest} disabled={testing || (spyMode !== "hotel" && (!spyUrl || !spyPattern))}>
                {testing ? "Testing…" : "Test price lookup"}
              </button>
              {testResult && (
                <span className={testResult.ok ? "adm-drop-text" : ""} style={{ fontSize: "0.85rem", color: testResult.ok ? "var(--ok)" : "var(--err)" }}>
                  {testResult.text}
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="adm-form-section">
          <h3>Notes</h3>
          <textarea className="adm-textarea" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Special requests, cabin preferences, rebooking history…" />
        </div>

        <div className="adm-modal-foot">
          <button type="button" className="adm-btn" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="adm-btn adm-btn--primary" disabled={saving}>
            {saving ? "Saving…" : booking ? "Save changes" : "Add booking"}
          </button>
        </div>
      </form>
    </div>
  );
}
