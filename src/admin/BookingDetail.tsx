import { useEffect, useState, type FormEvent } from "react";
import { api, type Booking, type CheckResult, type PriceCheck } from "./api";
import { PROPERTY_LABEL, ROOM_LABEL, TYPE_LABEL, date, dateTime, daysLabel, dollarsToCents, money } from "./format";

interface Props {
  bookingId: number;
  onEdit: (booking: Booking) => void;
  onChanged: () => void;
  onClose: () => void;
}

export function BookingDetail({ bookingId, onEdit, onChanged, onClose }: Props) {
  const [booking, setBooking] = useState<Booking | null>(null);
  const [checks, setChecks] = useState<PriceCheck[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);
  const [checkNote, setCheckNote] = useState<{ ok: boolean; text: string } | null>(null);
  const [manualPrice, setManualPrice] = useState("");
  const [logging, setLogging] = useState(false);

  async function load() {
    setLoading(true);
    setError(null);
    try {
      const data = await api<{ booking: Booking; price_checks: PriceCheck[] }>(`/bookings/${bookingId}`);
      setBooking(data.booking);
      setChecks(data.price_checks);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load booking.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bookingId]);

  async function handleRunCheck() {
    setChecking(true);
    setCheckNote(null);
    try {
      const { result } = await api<{ result: CheckResult }>(`/bookings/${bookingId}/check`, { method: "POST" });
      if (result.ok) {
        setCheckNote({
          ok: true,
          text:
            result.drop_cents > 0
              ? `Price dropped! Now ${money(result.price_cents)} (${money(result.drop_cents)} lower).${result.matched ? ` ${result.matched}.` : ""}`
              : `Current price is ${money(result.price_cents)} — no drop.${result.matched ? ` ${result.matched}.` : ""}`,
        });
      } else {
        setCheckNote({ ok: false, text: result.error ?? "Check failed." });
      }
      await load();
      onChanged();
    } catch (err) {
      setCheckNote({ ok: false, text: err instanceof Error ? err.message : "Check failed." });
    } finally {
      setChecking(false);
    }
  }

  async function handleLogPrice(e: FormEvent) {
    e.preventDefault();
    const cents = dollarsToCents(manualPrice);
    if (!cents) return;
    setLogging(true);
    setCheckNote(null);
    try {
      await api(`/bookings/${bookingId}/price-checks`, { method: "POST", body: { price_cents: cents } });
      setManualPrice("");
      await load();
      onChanged();
    } catch (err) {
      setCheckNote({ ok: false, text: err instanceof Error ? err.message : "Could not log price." });
    } finally {
      setLogging(false);
    }
  }

  async function handleDelete() {
    if (!booking || !window.confirm(`Delete booking for ${booking.client_name}? This cannot be undone.`)) return;
    try {
      await api(`/bookings/${booking.id}`, { method: "DELETE" });
      onChanged();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not delete booking.");
    }
  }

  const dropCents =
    booking && booking.last_price_cents !== null ? Math.max(0, booking.total_price_cents - booking.last_price_cents) : 0;

  const automatic =
    booking?.price_extract_mode === "hotel" || Boolean(booking?.price_check_url && booking?.price_extract_pattern);

  return (
    <div className="adm-overlay" onClick={onClose}>
      <div className="adm-modal" onClick={(e) => e.stopPropagation()}>
        <div className="adm-modal-head">
          <h2>{booking ? booking.client_name : "Booking details"}</h2>
          <div className="adm-actions">
            {booking && (
              <>
                <button type="button" className="adm-btn adm-btn--sm" onClick={() => onEdit(booking)}>
                  Edit
                </button>
                <button type="button" className="adm-btn adm-btn--danger adm-btn--sm" onClick={handleDelete}>
                  Delete
                </button>
              </>
            )}
            <button type="button" className="adm-btn adm-btn--ghost adm-btn--sm" onClick={onClose}>
              Close
            </button>
          </div>
        </div>

        {loading && <p className="adm-empty">Loading…</p>}
        {error && <div className="adm-banner adm-banner--err">{error}</div>}

        {booking && !loading && (
          <>
            {dropCents > 0 && (
              <div className="adm-banner adm-banner--drop">
                <span>
                  <strong className="adm-drop-text">Price drop detected:</strong> {money(booking.last_price_cents)} vs{" "}
                  {money(booking.total_price_cents)} paid — save <strong>{money(dropCents)}</strong> if rebooked before{" "}
                  {date(booking.full_refund_date)}.
                </span>
              </div>
            )}

            <dl className="adm-detail-grid">
              <div className="adm-detail-item">
                <dt>Status / Type</dt>
                <dd>
                  <span className="adm-badge adm-badge--accent">{booking.status}</span>{" "}
                  <span className="adm-badge">{TYPE_LABEL[booking.booking_type]}</span>
                </dd>
              </div>
              <div className="adm-detail-item">
                <dt>Supplier &amp; conf #</dt>
                <dd>
                  {booking.supplier || "—"}
                  {booking.confirmation_number ? ` · ${booking.confirmation_number}` : ""}
                </dd>
              </div>
              <div className="adm-detail-item">
                <dt>Destination</dt>
                <dd>{booking.destination || "—"}</dd>
              </div>
              <div className="adm-detail-item">
                <dt>{PROPERTY_LABEL[booking.booking_type]}</dt>
                <dd>{booking.property_name || "—"}</dd>
              </div>
              <div className="adm-detail-item">
                <dt>{ROOM_LABEL[booking.booking_type]}</dt>
                <dd>{booking.room_category || "—"}</dd>
              </div>
              <div className="adm-detail-item">
                <dt>Travelers</dt>
                <dd>{booking.travelers}</dd>
              </div>
              <div className="adm-detail-item">
                <dt>Client contact</dt>
                <dd>
                  {booking.client_email || "—"}
                  {booking.client_phone && <span className="adm-cell-sub">{booking.client_phone}</span>}
                </dd>
              </div>
              <div className="adm-detail-item">
                <dt>Travel dates</dt>
                <dd>
                  {date(booking.travel_start)} → {date(booking.travel_end)}
                </dd>
              </div>
              <div className="adm-detail-item">
                <dt>Booked on</dt>
                <dd>{date(booking.booked_on)}</dd>
              </div>
              <div className="adm-detail-item">
                <dt>Total / Paid / Balance</dt>
                <dd>
                  {money(booking.total_price_cents)} / {money(booking.amount_paid_cents)} /{" "}
                  {money(booking.total_price_cents - booking.amount_paid_cents)}
                </dd>
              </div>
              <div className="adm-detail-item">
                <dt>Commission</dt>
                <dd>
                  {money(booking.commission_cents)}{" "}
                  <span className={`adm-badge ${booking.commission_status === "paid" ? "adm-badge--ok" : "adm-badge--warn"}`}>
                    {booking.commission_status}
                  </span>
                </dd>
              </div>
              <div className="adm-detail-item">
                <dt>Final payment</dt>
                <dd>
                  {date(booking.final_payment_date)}{" "}
                  <span className="adm-cell-sub">{daysLabel(booking.final_payment_date)}</span>
                </dd>
              </div>
              <div className="adm-detail-item">
                <dt>Full refund date</dt>
                <dd>
                  {date(booking.full_refund_date)}{" "}
                  <span className="adm-cell-sub">{daysLabel(booking.full_refund_date)}</span>
                </dd>
              </div>
            </dl>

            {booking.notes && (
              <div className="adm-form-section">
                <h3>Notes</h3>
                <p style={{ margin: 0, whiteSpace: "pre-wrap", fontSize: "0.9rem" }}>{booking.notes}</p>
              </div>
            )}

            <div className="adm-form-section">
              <div className="adm-panel-head" style={{ marginBottom: "0.6rem" }}>
                <h3 style={{ margin: 0 }}>Price-drop spy</h3>
                <button
                  type="button"
                  className="adm-btn adm-btn--primary adm-btn--sm"
                  onClick={handleRunCheck}
                  disabled={checking || !automatic}
                >
                  {checking ? "Checking…" : "Run check now"}
                </button>
              </div>

              <p className="adm-hint" style={{ marginBottom: "0.75rem" }}>
                {!booking.price_check_enabled
                  ? "Tracking OFF"
                  : automatic
                    ? "Tracking ON, checked automatically"
                    : "Tracking ON, checked by hand (daily email reminder)"}
                {booking.price_check_url ? (
                  <>
                    {" · "}
                    <a href={booking.price_check_url} target="_blank" rel="noreferrer" style={{ color: "var(--accent)" }}>
                      Open supplier page
                    </a>
                    {booking.price_extract_pattern && (
                      <>
                        {" · "}mode: <code>{booking.price_extract_mode}</code> (<code>{booking.price_extract_pattern}</code>)
                      </>
                    )}
                  </>
                ) : (
                  !automatic && " · Choose how to find the price in Edit to check it automatically."
                )}
              </p>

              {checkNote && (
                <div className={`adm-banner ${checkNote.ok ? "adm-banner--ok" : "adm-banner--err"}`}>{checkNote.text}</div>
              )}

              {booking.last_check_error && !checkNote && (
                <div className="adm-banner adm-banner--err">Last check failed: {booking.last_check_error}</div>
              )}

              <form className="adm-inline-form" onSubmit={handleLogPrice} style={{ marginBottom: "0.9rem" }}>
                <input
                  className="adm-input"
                  inputMode="decimal"
                  placeholder="Log price (USD)"
                  value={manualPrice}
                  onChange={(e) => setManualPrice(e.target.value)}
                />
                <button type="submit" className="adm-btn adm-btn--sm" disabled={logging || !manualPrice}>
                  {logging ? "Saving…" : "Log manual check"}
                </button>
              </form>

              {checks.length === 0 ? (
                <p className="adm-empty">No price checks recorded yet.</p>
              ) : (
                <div className="adm-table-wrap">
                  <table className="adm-table">
                    <thead>
                      <tr>
                        <th>When</th>
                        <th>Trigger</th>
                        <th className="adm-num">Price</th>
                        <th>Result</th>
                      </tr>
                    </thead>
                    <tbody>
                      {checks.map((c) => {
                        const diff = c.ok && c.price_cents !== null ? booking.total_price_cents - c.price_cents : 0;
                        return (
                          <tr key={c.id} style={{ cursor: "default" }}>
                            <td>{dateTime(c.checked_at)}</td>
                            <td>
                              <span className="adm-badge">{c.trigger}</span>
                            </td>
                            <td className="adm-num">{c.ok ? money(c.price_cents) : "—"}</td>
                            <td>
                              {c.ok ? (
                                diff > 0 ? (
                                  <span className="adm-badge adm-badge--ok">-{money(diff)} drop</span>
                                ) : diff < 0 ? (
                                  <span className="adm-badge">+{money(-diff)}</span>
                                ) : (
                                  <span className="adm-badge">Same</span>
                                )
                              ) : (
                                <span style={{ color: "var(--err)", fontSize: "0.82rem" }}>{c.error}</span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
