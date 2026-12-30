import { useCallback, useEffect, useState, type FormEvent } from "react";
import { ApiError, UNAUTHORIZED_EVENT, api, type Booking, type BookingStatus, type BookingType, type SpyRun, type Stats } from "./api";
import { BookingDetail } from "./BookingDetail";
import { BookingForm } from "./BookingForm";
import { TYPE_LABEL, date, dateTime, daysLabel, daysUntil, money } from "./format";
import "./admin.css";

type AuthState = "loading" | "unconfigured" | "logged-out" | "ok";
type Tab = "overview" | "bookings";

const STATUS_BADGE: Record<BookingStatus, string> = {
  quoted: "adm-badge",
  booked: "adm-badge adm-badge--accent",
  completed: "adm-badge adm-badge--ok",
  cancelled: "adm-badge adm-badge--err",
};

function LoginScreen({ onSuccess }: { onSuccess: () => void }) {
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      await api("/login", { method: "POST", body: { password } });
      onSuccess();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not sign in.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="adm adm-login-page">
      <form className="adm-login-card" onSubmit={submit}>
        <p className="eyebrow">Atlas Odyssey</p>
        <h1>Management</h1>
        <p>Sign in with your admin password to manage bookings, commission, and the price-drop spy.</p>
        {error && <div className="adm-banner adm-banner--err">{error}</div>}
        <div className="adm-field" style={{ marginBottom: "1rem" }}>
          <label htmlFor="adm-pw">Password</label>
          <input
            id="adm-pw"
            className="adm-input"
            type="password"
            autoComplete="current-password"
            autoFocus
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </div>
        <button type="submit" className="adm-btn adm-btn--primary" style={{ width: "100%" }} disabled={submitting || !password}>
          {submitting ? "Signing in…" : "Sign in"}
        </button>
      </form>
    </div>
  );
}

export default function AdminApp() {
  const [auth, setAuth] = useState<AuthState>("loading");
  const [tab, setTab] = useState<Tab>("overview");
  const [stats, setStats] = useState<Stats | null>(null);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // filters
  const [q, setQ] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [typeFilter, setTypeFilter] = useState("");

  // modals
  const [editing, setEditing] = useState<Booking | "new" | null>(null);
  const [detailId, setDetailId] = useState<number | null>(null);

  // spy run
  const [runningSpy, setRunningSpy] = useState(false);
  const [spyRun, setSpyRun] = useState<SpyRun | null>(null);
  const [emailNote, setEmailNote] = useState("");

  const checkSession = useCallback(async () => {
    try {
      const s = await api<{ configured: boolean; authenticated: boolean }>("/session");
      if (!s.configured) setAuth("unconfigured");
      else setAuth(s.authenticated ? "ok" : "logged-out");
    } catch {
      setAuth("logged-out");
    }
  }, []);

  useEffect(() => {
    void checkSession();
    const onUnauth = () => setAuth("logged-out");
    window.addEventListener(UNAUTHORIZED_EVENT, onUnauth);
    return () => window.removeEventListener(UNAUTHORIZED_EVENT, onUnauth);
  }, [checkSession]);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (q.trim()) params.set("q", q.trim());
      if (statusFilter) params.set("status", statusFilter);
      if (typeFilter) params.set("type", typeFilter);
      const qs = params.toString();
      const [s, b] = await Promise.all([
        api<Stats>("/stats"),
        api<{ bookings: Booking[] }>(`/bookings${qs ? `?${qs}` : ""}`),
      ]);
      setStats(s);
      setBookings(b.bookings);
    } catch (err) {
      if (!(err instanceof ApiError && err.status === 401)) {
        setError(err instanceof Error ? err.message : "Could not load data.");
      }
    } finally {
      setLoading(false);
    }
  }, [q, statusFilter, typeFilter]);

  useEffect(() => {
    if (auth === "ok") void loadData();
  }, [auth, loadData]);

  async function handleRunSpy() {
    setRunningSpy(true);
    setError(null);
    setSpyRun(null);
    try {
      const res = await api<SpyRun>("/spy/run", { method: "POST" });
      setSpyRun(res);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Price spy run failed.");
    } finally {
      setRunningSpy(false);
    }
  }

  async function handleTestEmail() {
    setEmailNote("Sending…");
    try {
      await api("/spy/test-email", { method: "POST" });
      setEmailNote("Sent. Check your inbox.");
    } catch (err) {
      setEmailNote(err instanceof Error ? err.message : "Could not send the email.");
    }
  }

  async function handleLogout() {
    await api("/logout", { method: "POST" }).catch(() => undefined);
    setAuth("logged-out");
    setStats(null);
    setBookings([]);
  }

  if (auth === "loading") {
    return (
      <div className="adm adm-login-page">
        <p className="adm-empty">Loading…</p>
      </div>
    );
  }

  if (auth === "unconfigured") {
    return (
      <div className="adm adm-login-page">
        <div className="adm-login-card">
          <p className="eyebrow">Atlas Odyssey</p>
          <h1>Setup needed</h1>
          <p>
            Set the <code>ADMIN_PASSWORD</code> and <code>SESSION_SECRET</code> (16+ characters) Cloudflare secrets (or add them to{" "}
            <code>.dev.vars</code> locally) before signing in.
          </p>
        </div>
      </div>
    );
  }

  if (auth === "logged-out") {
    return <LoginScreen onSuccess={() => setAuth("ok")} />;
  }

  const all = stats?.all_time;
  const ytd = stats?.this_year;

  return (
    <div className="adm">
      <header className="adm-header">
        <div className="adm-wrap adm-header-inner">
          <a className="adm-brand" href="/">
            <strong>Atlas Odyssey</strong>
            <span>Admin</span>
          </a>

          <nav className="adm-tabs" aria-label="Admin sections">
            <button type="button" className={`adm-tab ${tab === "overview" ? "adm-tab--active" : ""}`} onClick={() => setTab("overview")}>
              Overview
            </button>
            <button type="button" className={`adm-tab ${tab === "bookings" ? "adm-tab--active" : ""}`} onClick={() => setTab("bookings")}>
              Bookings{stats ? ` (${Object.values(stats.by_status).reduce((a, b) => a + (b ?? 0), 0)})` : ""}
            </button>
          </nav>

          <div className="adm-actions">
            <button type="button" className="adm-btn adm-btn--sm" onClick={handleRunSpy} disabled={runningSpy}>
              {runningSpy ? "Scanning…" : "Run price spy"}
            </button>
            <button type="button" className="adm-btn adm-btn--primary adm-btn--sm" onClick={() => setEditing("new")}>
              + New booking
            </button>
            <button type="button" className="adm-btn adm-btn--ghost adm-btn--sm" onClick={handleLogout}>
              Sign out
            </button>
          </div>
        </div>
      </header>

      <main className="adm-wrap adm-main">
        {error && (
          <div className="adm-banner adm-banner--err">
            <span>{error}</span>
            <button type="button" className="adm-btn adm-btn--ghost adm-btn--sm" onClick={() => setError(null)}>
              Dismiss
            </button>
          </div>
        )}

        {spyRun && (
          <div className={`adm-banner ${spyRun.drops > 0 ? "adm-banner--drop" : spyRun.failed > 0 ? "adm-banner--err" : "adm-banner--ok"}`}>
            <span>
              <strong>Price spy finished:</strong> checked {spyRun.checked} booking{spyRun.checked === 1 ? "" : "s"} ·{" "}
              <strong>{spyRun.drops}</strong> price drop{spyRun.drops === 1 ? "" : "s"} · {spyRun.failed} failed ·{" "}
              {spyRun.by_hand} to check by hand.
              {spyRun.checked + spyRun.by_hand === 0 && " (Make sure a booking is 'booked', has tracking on, and a future full refund date.)"}
            </span>
            <button type="button" className="adm-btn adm-btn--ghost adm-btn--sm" onClick={() => setSpyRun(null)}>
              Dismiss
            </button>
          </div>
        )}

        {tab === "overview" && (
          <>
            <section className="adm-kpis">
              <div className="adm-kpi">
                <div className="adm-kpi-label">Total sales (all time)</div>
                <div className="adm-kpi-value">{all ? money(all.sales_cents) : "—"}</div>
                <div className="adm-kpi-sub">
                  {all?.bookings ?? 0} booked/completed · {stats?.year ?? ""} YTD {ytd ? money(ytd.sales_cents) : "—"}
                </div>
              </div>
              <div className="adm-kpi">
                <div className="adm-kpi-label">Total commission</div>
                <div className="adm-kpi-value">{all ? money(all.commission_cents) : "—"}</div>
                <div className="adm-kpi-sub">
                  {stats?.year ?? ""} YTD {ytd ? money(ytd.commission_cents) : "—"} ({ytd?.bookings ?? 0} bookings)
                </div>
              </div>
              <div className="adm-kpi">
                <div className="adm-kpi-label">Commission paid / pending</div>
                <div className="adm-kpi-value" style={{ color: "var(--ok)" }}>
                  {all ? money(all.commission_paid_cents) : "—"}
                </div>
                <div className="adm-kpi-sub">{all ? money(all.commission_pending_cents) : "—"} pending</div>
              </div>
              <div className="adm-kpi">
                <div className="adm-kpi-label">Client balances due</div>
                <div className="adm-kpi-value">{all ? money(all.client_balance_cents) : "—"}</div>
                <div className="adm-kpi-sub">
                  Spy watching {stats?.spy.watching ?? 0} · last run {dateTime(stats?.spy.last_checked_at)}
                </div>
              </div>
            </section>

            <section className="adm-grid-2">
              <div className="adm-panel">
                <div className="adm-panel-head">
                  <h2>Price drops to rebook</h2>
                  <span className="adm-badge adm-badge--ok">{stats?.price_drops.length ?? 0}</span>
                </div>
                <p className="adm-hint" style={{ marginBottom: "0.75rem" }}>
                  {stats && !stats.spy.email_ready ? "Emails are off: ALERT_TO is not set. " : "Drops are emailed to you after the daily check. "}
                  <button type="button" className="adm-btn adm-btn--sm" onClick={handleTestEmail} disabled={emailNote === "Sending…"}>
                    Send a test email
                  </button>{" "}
                  <span role="status">{emailNote}</span>
                </p>
                {!stats || stats.price_drops.length === 0 ? (
                  <p className="adm-empty">No price drops found inside the full-refund window.</p>
                ) : (
                  <ul className="adm-list">
                    {stats.price_drops.map((d) => (
                      <li key={d.id} className="adm-list-item" onClick={() => setDetailId(d.id)}>
                        <div>
                          <strong>{d.client_name}</strong>
                          <small>
                            {d.property_name || d.supplier || "Booking"} · refund until {date(d.full_refund_date)} (
                            {daysLabel(d.full_refund_date)})
                          </small>
                        </div>
                        <div style={{ textAlign: "right" }}>
                          <span className="adm-drop-text">-{money(d.drop_cents)}</span>
                          <small style={{ display: "block" }}>
                            {money(d.last_price_cents)} vs {money(d.total_price_cents)}
                          </small>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="adm-panel">
                <div className="adm-panel-head">
                  <h2>Deadlines (next 30 days)</h2>
                  <span className="adm-badge adm-badge--warn">{stats?.upcoming_deadlines.length ?? 0}</span>
                </div>
                {!stats || stats.upcoming_deadlines.length === 0 ? (
                  <p className="adm-empty">No final payment or full-refund dates in the next 30 days.</p>
                ) : (
                  <ul className="adm-list">
                    {stats.upcoming_deadlines.map((d) => {
                      const refundDays = daysUntil(d.full_refund_date);
                      const payDays = daysUntil(d.final_payment_date);
                      return (
                        <li key={d.id} className="adm-list-item" onClick={() => setDetailId(d.id)}>
                          <div>
                            <strong>{d.client_name}</strong>
                            <small>{d.property_name || d.supplier || "Booking"}</small>
                          </div>
                          <div style={{ textAlign: "right" }}>
                            {refundDays !== null && refundDays >= 0 && refundDays <= 30 && (
                              <small style={{ display: "block", color: "var(--accent)" }}>
                                Refund {date(d.full_refund_date)} ({daysLabel(d.full_refund_date)})
                              </small>
                            )}
                            {payDays !== null && payDays >= 0 && payDays <= 30 && (
                              <small style={{ display: "block", color: "#f5b942" }}>
                                Final pay {date(d.final_payment_date)} ({daysLabel(d.final_payment_date)})
                              </small>
                            )}
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            </section>
          </>
        )}

        {tab === "bookings" && (
          <>
            <div className="adm-toolbar">
              <input
                className="adm-input"
                placeholder="Search client, confirmation #, property, destination, supplier…"
                value={q}
                onChange={(e) => setQ(e.target.value)}
              />
              <select className="adm-select" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
                <option value="">All statuses</option>
                <option value="quoted">Quoted</option>
                <option value="booked">Booked</option>
                <option value="completed">Completed</option>
                <option value="cancelled">Cancelled</option>
              </select>
              <select className="adm-select" value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)}>
                <option value="">All types</option>
                {(Object.keys(TYPE_LABEL) as BookingType[]).map((t) => (
                  <option key={t} value={t}>
                    {TYPE_LABEL[t]}
                  </option>
                ))}
              </select>
            </div>

            <div className="adm-table-wrap">
              <table className="adm-table">
                <thead>
                  <tr>
                    <th>Client</th>
                    <th>Trip</th>
                    <th>Travel dates</th>
                    <th>Status</th>
                    <th>Refund deadline</th>
                    <th className="adm-num">Total</th>
                    <th className="adm-num">Commission</th>
                    <th>Price spy</th>
                  </tr>
                </thead>
                <tbody>
                  {bookings.length === 0 ? (
                    <tr style={{ cursor: "default" }}>
                      <td colSpan={8} className="adm-empty" style={{ textAlign: "center", padding: "2rem" }}>
                        {loading ? "Loading…" : "No bookings yet. Click “+ New booking” to add your first one."}
                      </td>
                    </tr>
                  ) : (
                    bookings.map((b) => {
                      const drop = b.last_price_cents !== null ? b.total_price_cents - b.last_price_cents : 0;
                      const refundPast = (daysUntil(b.full_refund_date) ?? 0) < 0;
                      return (
                        <tr key={b.id} onClick={() => setDetailId(b.id)}>
                          <td>
                            <strong>{b.client_name}</strong>
                            {b.confirmation_number && <span className="adm-cell-sub">#{b.confirmation_number}</span>}
                          </td>
                          <td>
                            {b.property_name || b.destination || TYPE_LABEL[b.booking_type]}
                            <span className="adm-cell-sub">
                              {[b.supplier, b.room_category].filter(Boolean).join(" · ") || TYPE_LABEL[b.booking_type]}
                            </span>
                          </td>
                          <td>
                            {date(b.travel_start)}
                            {b.travel_end && <span className="adm-cell-sub">to {date(b.travel_end)}</span>}
                          </td>
                          <td>
                            <span className={STATUS_BADGE[b.status]}>{b.status}</span>
                          </td>
                          <td>
                            {date(b.full_refund_date)}
                            {b.full_refund_date && (
                              <span className="adm-cell-sub" style={refundPast ? undefined : { color: "var(--accent)" }}>
                                {daysLabel(b.full_refund_date)}
                              </span>
                            )}
                          </td>
                          <td className="adm-num">
                            {money(b.total_price_cents)}
                            {b.total_price_cents - b.amount_paid_cents > 0 && (
                              <span className="adm-cell-sub">owe {money(b.total_price_cents - b.amount_paid_cents)}</span>
                            )}
                          </td>
                          <td className="adm-num">
                            {money(b.commission_cents)}
                            <span className="adm-cell-sub">{b.commission_status}</span>
                          </td>
                          <td>
                            {drop > 0 ? (
                              <span className="adm-badge adm-badge--ok">-{money(drop)}</span>
                            ) : b.last_check_error ? (
                              <span className="adm-badge adm-badge--err">Error</span>
                            ) : b.last_price_cents !== null ? (
                              <span className="adm-badge">{money(b.last_price_cents)}</span>
                            ) : b.price_check_enabled ? (
                              <span className="adm-badge adm-badge--accent">Watching</span>
                            ) : (
                              <span className="adm-cell-sub">Off</span>
                            )}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </>
        )}
      </main>

      {editing && (
        <BookingForm
          booking={editing === "new" ? null : editing}
          onClose={() => setEditing(null)}
          onSave={(saved) => {
            setEditing(null);
            setDetailId(saved.id);
            void loadData();
          }}
        />
      )}

      {detailId !== null && !editing && (
        <BookingDetail
          bookingId={detailId}
          onClose={() => setDetailId(null)}
          onChanged={() => void loadData()}
          onEdit={(b) => setEditing(b)}
        />
      )}
    </div>
  );
}
