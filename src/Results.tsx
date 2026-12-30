import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import {
  BUDGETS,
  CABIN_TYPES,
  LENGTHS,
  sendInquiry,
  trackEvent,
  type Preferences,
  type SubmitState,
  type TripType,
} from "./inquiry";
import RouteMap from "./RouteMap";
import { suggestSailings, type Match } from "./sailings";
import { limitMessage, limitOf, WithEmailLink } from "./limits";
import { postWithPass } from "./visitorCheck";

const money = (n: number) => `$${n.toLocaleString("en-US")}`;

const LOADING_MESSAGES = [
  "Scanning current cruise itineraries…",
  "Comparing ships and departure ports…",
  "Checking starting fares and cabin options…",
];

// Indexes line up with BUDGETS and LENGTHS in inquiry.ts.
const BUDGET_RANGE: [number, number][] = [
  [0, 1000],
  [1000, 2500],
  [2500, 5000],
  [5000, Infinity],
];
const LENGTH_RANGE: [number, number][] = [
  [2, 5],
  [6, 9],
  [10, 14],
  [15, 99],
];

// Live results from the Gemini-backed /api/search, shaped like the sample sailings so
// the same cards (and the same inquiry form) work for both.
export type LiveCruise = {
  id: string;
  title: string;
  cruiseLine: string;
  ship: string;
  nights: number;
  departs: string;
  ports: string[];
  departureMonth: string;
  sailingDates: string;
  cabin: string;
  from: number | null;
  highlight: string;
  url: string | null;
};

type Live = { state: "loading" } | { state: "ok"; matches: Match[] } | { state: "fallback"; notice?: string };

export function toMatch(c: LiveCruise, prefs: Preferences): Match {
  const reasons: string[] = [];
  const misses: string[] = [];

  if (prefs.destination) reasons.push(prefs.destination);
  if (prefs.cruiseLine) {
    if (c.cruiseLine.toLowerCase().includes(prefs.cruiseLine.toLowerCase())) {
      reasons.push(c.cruiseLine);
    } else {
      misses.push(`Sails with ${c.cruiseLine}`);
    }
  }
  const lengthIdx = LENGTHS.indexOf(prefs.length);
  if (lengthIdx >= 0 && c.nights > 0) {
    const [lo, hi] = LENGTH_RANGE[lengthIdx];
    if (c.nights >= lo && c.nights <= hi) {
      reasons.push(`${c.nights} nights`);
    } else {
      misses.push(`${c.nights} nights`);
    }
  }
  if ((prefs.minNights || prefs.maxNights) && c.nights > 0) {
    const fits = c.nights >= (prefs.minNights ?? 0) && c.nights <= (prefs.maxNights ?? Infinity);
    (fits ? reasons : misses).push(`${c.nights} nights`);
  }
  if (prefs.maxPerPerson) {
    if (!c.from) misses.push("Price to be confirmed");
    else if (c.from <= prefs.maxPerPerson) reasons.push("In your budget");
    else misses.push("Above your budget");
  }
  const budgetIdx = BUDGETS.indexOf(prefs.budget);
  if (budgetIdx >= 0 && c.from && c.from > 0) {
    const [lo, hi] = BUDGET_RANGE[budgetIdx];
    if (c.from >= lo && c.from < hi) {
      reasons.push("In your budget");
    } else if (c.from < lo) {
      reasons.push("Under your budget");
    } else {
      misses.push("Above your budget");
    }
  }

  return {
    sailing: {
      id: c.id,
      title: c.title,
      destination: prefs.destination,
      cruiseLine: c.cruiseLine,
      ship: c.ship,
      nights: c.nights,
      departs: c.departs,
      ports: c.ports,
      monthOffset: 0,
      from: c.from ?? 0,
      highlight: c.highlight,
      sourceUrl: c.url ?? undefined,
      sailingDates: c.sailingDates,
      cabin: c.cabin,
    },
    departureMonth: c.departureMonth,
    score: reasons.length * 10 - misses.length * 5,
    reasons,
    misses,
  };
}

export default function Results({
  prefs,
  onBack,
}: {
  prefs: Preferences;
  onBack: () => void;
}) {
  const sample = useMemo(() => suggestSailings(prefs, BUDGETS, LENGTHS), [prefs]);
  const [live, setLive] = useState<Live>({ state: "loading" });
  const [loadingIdx, setLoadingIdx] = useState(0);
  const [fallbackFormOpen, setFallbackFormOpen] = useState(false);
  const matches = live.state === "ok" ? live.matches : sample;
  const heading = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "instant" });
    heading.current?.focus({ preventScroll: true });
  }, []);

  useEffect(() => {
    if (live.state !== "loading") return;
    setLoadingIdx(0);
    const id = window.setInterval(() => {
      setLoadingIdx((i) => (i + 1) % LOADING_MESSAGES.length);
    }, 3400);
    return () => window.clearInterval(id);
  }, [live.state]);

  // Ask Gemini for real, current sailings. If search isn't configured, fails, or finds
  // nothing, fall back to the curated sample sailings so the page is never empty.
  useEffect(() => {
    const controller = new AbortController();
    setLive({ state: "loading" });
    postWithPass("/api/search", { preferences: prefs }, controller.signal)
      .then(async (res) => {
        if (res.status === 429) {
          const notice = limitMessage(await limitOf(res));
          if (!controller.signal.aborted) setLive({ state: "fallback", notice });
          return null;
        }
        if (!res.ok) throw new Error(String(res.status));
        return res.json() as Promise<{ cruises: LiveCruise[] }>;
      })
      .then((data) => {
        if (!data) return;
        setLive(
          data.cruises.length
            ? { state: "ok", matches: data.cruises.map((c) => toMatch(c, prefs)) }
            : { state: "fallback" },
        );
      })
      .catch((err) => {
        if (err?.name !== "AbortError") setLive({ state: "fallback" });
      });
    return () => controller.abort();
  }, [prefs]);

  const chips = [
    prefs.destination || "Anywhere",
    prefs.month || "Any time",
    prefs.length || "Any length",
    `${prefs.guests} ${prefs.guests === "1" ? "guest" : "guests"}`,
    prefs.budget || "Any budget",
    prefs.cruiseLine || "Any cruise line",
    // What matters most, when they said (each answer is worded to stand alone).
    ...[prefs.travellers, prefs.focus, prefs.foodDrink, prefs.evenings].filter(Boolean),
  ];
  const guests = Number.parseInt(prefs.guests, 10) || 1;
  const badgeLabel = live.state === "ok" ? "Top option" : "Best match";

  return (
    <section className="section results" aria-labelledby="results-title">
      <div className="wrap">
        <button className="results__back" type="button" onClick={onBack}>
          ← Change my search
        </button>
        <div className="section__head">
          <p className="eyebrow">Suggested for you · $0 booking fee</p>
          <h2 id="results-title" ref={heading} tabIndex={-1}>
            {live.state === "loading"
              ? "Finding cruises that fit you…"
              : matches.length
                ? "Your suggested cruises"
                : "I'll hand-pick options for you"}
          </h2>
          <p className="section__lede">
            See one you like? Send it to me and I'll confirm live availability, compare cabin
            choices, and check eligible discounts—for the exact same fare as booking direct.
          </p>
          <ul className="chips" aria-label="Your search">
            {chips.map((c) => (
              <li key={c}>{c}</li>
            ))}
          </ul>
        </div>

        {live.state === "fallback" && live.notice && (
          <p className="results__callout" role="status">
            <WithEmailLink text={live.notice} />
            {matches.length > 0 && " Meanwhile, here are some sample sailings."}
          </p>
        )}
        {live.state === "fallback" && !live.notice && matches.length > 0 && (
          <p className="results__callout" role="status">
            Showing curated sample sailings right now. Pick any option—or send your search below—and
            I'll pull live rates and perks across every line.
          </p>
        )}

        {live.state === "loading" ? (
          <>
            <div className="results__loading-bar" role="status" aria-live="polite">
              <span className="spinner" aria-hidden="true" />
              <span>{LOADING_MESSAGES[loadingIdx]}</span>
              <button
                type="button"
                className="results__skip"
                onClick={() => {
                  setFallbackFormOpen(true);
                  trackEvent("search_fallback_inquiry", "while_loading");
                }}
              >
                Don't want to wait? Send me your search →
              </button>
            </div>
            {fallbackFormOpen && (
              <div className="results__fallback-wrap">
                <SearchSummaryCard prefs={prefs} chips={chips} />
              </div>
            )}
            <ol className="results__list" aria-hidden="true">
              {[0, 1, 2].map((i) => (
                <li key={i} className="result card result-skeleton">
                  <div className="result__main">
                    <div className="skel skel--xs" />
                    <div className="skel skel--lg" />
                    <div className="skel skel--md" />
                    <div className="skel skel--sm" />
                  </div>
                  <div className="result__side">
                    <div className="skel skel--price" />
                    <div className="skel skel--btn" />
                  </div>
                </li>
              ))}
            </ol>
          </>
        ) : matches.length === 0 ? (
          <div className="results__empty">
            <SearchSummaryCard
              prefs={prefs}
              chips={chips}
              title="No exact match in our quick picks. Let me search personally"
              description="Send your filters below and I'll check across every cruise line for sailings that fit, usually within one business day."
              defaultOpen
            />
            <div className="results__empty-actions">
              <button className="btn btn--ghost-dark" type="button" onClick={onBack}>
                ← Adjust my filters
              </button>
            </div>
          </div>
        ) : (
          <>
            <ol className="results__list">
              {matches.map((m, i) => (
                <ResultCard
                  key={m.sailing.id}
                  match={m}
                  rank={i}
                  badgeLabel={matches.length > 1 ? badgeLabel : undefined}
                  guests={guests}
                  prefs={prefs}
                />
              ))}
            </ol>

            <div className="results__fallback-wrap">
              <SearchSummaryCard
                prefs={prefs}
                chips={chips}
                defaultOpen={fallbackFormOpen}
              />
            </div>
          </>
        )}

        <p className="results__note">
          {live.state === "ok"
            ? "Live sample fares shown — pick one and I'll confirm real-time cabin availability, check resident, military, and past-guest rates, and look for bonus onboard credit. "
            : "Sample starting fares shown — pick one and I'll check live availability, eligible discounts, and onboard credit. "}
          Prices are per person based on double occupancy and can change. Estimated totals exclude
          taxes, port fees, and gratuities (3rd and 4th guests often sail for less). Nothing is
          booked without your approval, and there is $0 booking fee.
        </p>
      </div>
    </section>
  );
}

export function SearchSummaryCard({
  prefs,
  chips,
  conversation = "",
  title = "None of these quite right? Send me your search.",
  description = "I'll hand-pick 3 better-fitting sailings across every cruise line—free of charge, with no obligation to book.",
  defaultOpen = false,
  tripType,
}: {
  prefs: Preferences;
  chips: string[];
  /** What they said in the chat, passed on with the inquiry. */
  conversation?: string;
  title?: string;
  description?: string;
  defaultOpen?: boolean;
  /** Set when the request isn't about a cruise, which drops the cruise-only questions and promises. */
  tripType?: TripType;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const [status, setStatus] = useState<SubmitState>({ state: "idle" });

  useEffect(() => {
    if (defaultOpen) setOpen(true);
  }, [defaultOpen]);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    setStatus({ state: "sending" });
    const note = String(form.get("notes") ?? "");
    const cabin = String(form.get("cabin") ?? "");
    setStatus(
      await sendInquiry({
        kind: "search",
        tripType,
        name: String(form.get("name") ?? ""),
        email: String(form.get("email") ?? ""),
        phone: String(form.get("phone") ?? ""),
        website: String(form.get("website") ?? ""),
        message:
          `${conversation ? "Request from the cruise finder chat" : "Custom search request (no specific card chosen)"}${chips.length > 0 ? `\nSearch filters: ${chips.join(" · ")}` : ""}` +
          (cabin && cabin !== "No preference" ? `\nCabin preference: ${cabin}` : "") +
          (note ? `\n\n${note}` : "") +
          (conversation ? `\n\n${conversation}` : ""),
        preferences: prefs,
      }),
    );
  }

  if (status.state === "sent") {
    return (
      <div className="card thanks" role="status">
        <h3>
          {conversation ? "Got it. I'll take it from here." : "Got your search. I'll send 3 curated options."}
        </h3>
        <p>
          {tripType
            ? "I'll read it personally and reply by email, usually within one business day."
            : "Look for an email within one business day with real-time pricing, cabin recommendations, and any available perks. $0 booking fee."}
        </p>
      </div>
    );
  }

  return (
    <div className="card results__custom">
      <div className="results__custom-head">
        <div>
          <h3>{title}</h3>
          <p>{description}</p>
        </div>
        {!open && (
          <button
            className="btn btn--navy"
            type="button"
            onClick={() => {
              setOpen(true);
              trackEvent("search_fallback_inquiry", prefs.destination || "anywhere");
            }}
          >
            Hand-pick 3 options
          </button>
        )}
      </div>

      {open && (
        <form className="result__form" onSubmit={onSubmit}>
          <div className="grid grid--2">
            <label className="field">
              <span>Your name</span>
              <input name="name" autoComplete="name" required />
            </label>
            <label className="field">
              <span>Email</span>
              <input name="email" type="email" autoComplete="email" required />
            </label>
            <label className="field">
              <span>Phone / text (optional)</span>
              <input name="phone" type="tel" autoComplete="tel" />
            </label>
            {!tripType && (
              <label className="field">
                <span>Cabin preference</span>
                <select name="cabin" defaultValue="No preference">
                  {CABIN_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <label className="field field--wide">
              <span>{tripType ? "Tell me about the trip (optional)" : "What would make it ideal? (optional)"}</span>
              <textarea
                name="notes"
                rows={2}
                placeholder={
                  tripType
                    ? "Where, when, who's coming, budget, special occasion…"
                    : "Departure port, special occasion, kid-friendly vs. adults-only, must-see ports…"
                }
              />
            </label>
          </div>
          <label className="honeypot" aria-hidden="true">
            Website
            <input name="website" tabIndex={-1} autoComplete="off" />
          </label>
          <div className="form__footer">
            <p className="form__note">{tripType ? "" : "$0 planning fee. "}Nothing is booked without your approval.</p>
            <button className="btn btn--navy" type="submit" disabled={status.state === "sending"}>
              {status.state === "sending" ? "Sending…" : conversation ? "Send to my advisor" : "Send my search"}
            </button>
          </div>
          {status.state === "error" && (
            <p className="form__error" role="alert">
              {status.message}
            </p>
          )}
        </form>
      )}
    </div>
  );
}

export function ResultCard({
  match,
  rank,
  badgeLabel,
  guests,
  prefs,
  conversation = "",
}: {
  match: Match;
  rank: number;
  badgeLabel?: string;
  guests: number;
  prefs: Preferences;
  /** What they said in the chat, passed on with the inquiry. */
  conversation?: string;
}) {
  const s = match.sailing;
  const priorities = [prefs.travellers, prefs.focus, prefs.foodDrink, prefs.evenings]
    .filter(Boolean)
    .join(", ");
  const [open, setOpen] = useState(false);
  const [status, setStatus] = useState<SubmitState>({ state: "idle" });

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    setStatus({ state: "sending" });
    const note = String(form.get("notes") ?? "");
    const cabin = String(form.get("cabin") ?? "");
    setStatus(
      await sendInquiry({
        kind: "search",
        name: String(form.get("name") ?? ""),
        email: String(form.get("email") ?? ""),
        phone: String(form.get("phone") ?? ""),
        website: String(form.get("website") ?? ""),
        message:
          `Interested in: ${s.title} (${s.cruiseLine}, ${s.ship}, ${s.nights} nights, ` +
          `departs ${s.departs}, ${s.sailingDates || match.departureMonth}, ` +
          `${s.from > 0 ? `from ${money(s.from)} pp` : "price not found"}` +
          `${s.from > 0 && s.cabin ? ` for ${s.cabin}` : ""})` +
          (cabin && cabin !== "No preference" ? `\nCabin preference: ${cabin}` : "") +
          // Keep sourceUrl only in the owner inquiry payload, never as an outbound visitor exit link.
          (s.sourceUrl ? `\nSource: ${s.sourceUrl}` : "") +
          (priorities ? `\nWhat matters most: ${priorities}` : "") +
          (note ? `\n\n${note}` : "") +
          (conversation ? `\n\n${conversation}` : ""),
        preferences: prefs,
      }),
    );
  }

  return (
    <li className="result card">
      {rank === 0 && badgeLabel && <span className="result__badge">{badgeLabel}</span>}
      <div className="result__main">
        <p className="result__line">
          {s.cruiseLine} · {s.ship}
        </p>
        <h3>{s.title}</h3>
        <p className="result__meta">
          {[
            s.nights > 0 && `${s.nights} nights`,
            s.departs && `departs ${s.departs}`,
            match.departureMonth,
          ]
            .filter(Boolean)
            .join(" · ")}
        </p>
        {s.ports.length > 0 && <p className="result__ports">{s.ports.join(" → ")}</p>}
        <RouteMap departs={s.departs} ports={s.ports} />
        <p className="result__highlight">{s.highlight}</p>
        {(match.reasons.length > 0 || match.misses.length > 0) && (
          <ul className="result__tags">
            {match.reasons.map((r) => (
              <li key={r} className="tag tag--ok">
                ✓ {r}
              </li>
            ))}
            {match.misses.map((r) => (
              <li key={r} className="tag tag--miss">
                {r}
              </li>
            ))}
          </ul>
        )}
      </div>
      <div className="result__side">
        {s.from > 0 ? (
          <>
            <p className="result__from">from</p>
            <p className="result__price">{money(s.from)}</p>
            <p className="result__pp">per person</p>
          </>
        ) : (
          <p className="result__from">Ask me for a quote</p>
        )}
        {s.sailingDates !== undefined && (s.sailingDates || s.from > 0) && (
          <p className="result__pp result__dates">
            {s.sailingDates || "Sailing date to be confirmed"}
            {s.from > 0 && s.cabin ? ` · ${s.cabin}` : ""}
          </p>
        )}
        {s.from > 0 && guests > 1 && (
          <p className="result__total">
            ≈ {money(s.from * (prefs.fares ?? guests))} est. for {guests}
            {prefs.cabins && prefs.cabins > 1 ? ` in ${prefs.cabins} cabins` : ""}*
          </p>
        )}
        {!open && status.state !== "sent" && (
          <button
            className="btn btn--navy"
            type="button"
            onClick={() => {
              setOpen(true);
              trackEvent("card_opened", s.title);
            }}
          >
            Check live fare &amp; perks
          </button>
        )}
      </div>

      {status.state === "sent" ? (
        <div className="result__form thanks" role="status">
          <h3>Got it. I'm checking this sailing for you.</h3>
          <p>
            I'll verify live availability, best cabin options, and any eligible discounts or onboard
            credit, usually within one business day. $0 booking fee.
          </p>
        </div>
      ) : (
        open && (
          <form className="result__form" onSubmit={onSubmit}>
            <p className="result__form-title">
              Where should I send the exact quote and perks for this sailing?
            </p>
            <div className="grid grid--2">
              <label className="field">
                <span>Your name</span>
                <input name="name" autoComplete="name" required />
              </label>
              <label className="field">
                <span>Email</span>
                <input name="email" type="email" autoComplete="email" required />
              </label>
              <label className="field">
                <span>Phone / text (optional)</span>
                <input name="phone" type="tel" autoComplete="tel" />
              </label>
              <label className="field">
                <span>Cabin preference</span>
                <select name="cabin" defaultValue="No preference">
                  {CABIN_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </label>
              <label className="field field--wide">
                <span>Anything else? (optional)</span>
                <textarea
                  name="notes"
                  rows={2}
                  placeholder="Celebrating something, past-guest number, accessibility needs, or questions…"
                />
              </label>
            </div>
            <label className="honeypot" aria-hidden="true">
              Website
              <input name="website" tabIndex={-1} autoComplete="off" />
            </label>
            <div className="form__footer">
              <p className="form__note">
                $0 booking fee. Nothing is booked or charged without your approval.
              </p>
              <button className="btn btn--navy" type="submit" disabled={status.state === "sending"}>
                {status.state === "sending" ? "Sending…" : "Send me the quote"}
              </button>
            </div>
            {status.state === "error" && (
              <p className="form__error" role="alert">
                {status.message}
              </p>
            )}
          </form>
        )
      )}
    </li>
  );
}
