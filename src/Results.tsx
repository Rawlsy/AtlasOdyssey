import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import {
  BUDGETS,
  LENGTHS,
  sendInquiry,
  type Preferences,
  type SubmitState,
} from "./inquiry";
import RouteMap from "./RouteMap";
import { suggestSailings, type Match } from "./sailings";

const money = (n: number) => `$${n.toLocaleString("en-US")}`;

// The site a source link points to, so visitors can see where "View source" goes.
function sourceHost(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
}

// Live results from the Gemini-backed /api/search, shaped like the sample sailings so
// the same cards (and the same inquiry form) work for both.
type LiveCruise = {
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

type Live = { state: "loading" } | { state: "ok"; matches: Match[] } | { state: "fallback" };

function toMatch(c: LiveCruise, destination: string): Match {
  return {
    sailing: {
      id: c.id,
      title: c.title,
      destination,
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
    score: 0,
    reasons: [],
    misses: [],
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
  const matches = live.state === "ok" ? live.matches : sample;
  const heading = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "instant" });
    heading.current?.focus({ preventScroll: true });
  }, []);

  // Ask Gemini for real, current sailings. If search isn't configured, fails, or finds
  // nothing, fall back to the sample sailings so the page is never empty.
  useEffect(() => {
    const controller = new AbortController();
    setLive({ state: "loading" });
    fetch("/api/search", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ preferences: prefs }),
      signal: controller.signal,
    })
      .then((res) => {
        if (!res.ok) throw new Error(String(res.status));
        return res.json() as Promise<{ cruises: LiveCruise[] }>;
      })
      .then((data) =>
        setLive(
          data.cruises.length
            ? { state: "ok", matches: data.cruises.map((c) => toMatch(c, prefs.destination)) }
            : { state: "fallback" },
        ),
      )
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

  return (
    <section className="section results" aria-labelledby="results-title">
      <div className="wrap">
        <button className="results__back" type="button" onClick={onBack}>
          ← Change my search
        </button>
        <div className="section__head">
          <p className="eyebrow">Suggested for you</p>
          <h2 id="results-title" ref={heading} tabIndex={-1}>
            {live.state === "loading"
              ? "Searching for cruises…"
              : matches.length
                ? "Your suggested cruises"
                : "We'll find something for you"}
          </h2>
          <p className="section__lede">
            Found one you like? Tell us where to send it and we'll check the best fare and
            confirm the details.
          </p>
          <ul className="chips" aria-label="Your search">
            {chips.map((c) => (
              <li key={c}>{c}</li>
            ))}
          </ul>
        </div>

        {live.state === "fallback" && matches.length > 0 && (
          <p className="results__note" role="status">
            Live search isn't available right now, so these are some of our featured sailings
            instead.
          </p>
        )}

        {live.state === "loading" ? (
          <p className="results__note" role="status">
            Checking current sailings. This can take 10 to 20 seconds.
          </p>
        ) : matches.length === 0 ? (
          <div className="card thanks">
            <h3>No exact matches yet</h3>
            <p>
              Nothing in our featured sailings fits those filters. Try changing your search, or
              tell us what you're after and we'll look across every cruise line.
            </p>
            <button className="btn btn--navy" type="button" onClick={onBack}>
              Adjust search
            </button>
          </div>
        ) : (
          <ol className="results__list">
            {matches.map((m, i) => (
              <ResultCard key={m.sailing.id} match={m} rank={i} guests={guests} prefs={prefs} />
            ))}
          </ol>
        )}

        <p className="results__note">
          {live.state === "ok" && "These come from a live web search and may be out of date. "}
          Fares are "from" prices per person for two sharing a cabin and can change. Nothing is
          booked until you approve it, and we confirm the exact price and cabin before you pay.
        </p>
      </div>
    </section>
  );
}

function ResultCard({
  match,
  rank,
  guests,
  prefs,
}: {
  match: Match;
  rank: number;
  guests: number;
  prefs: Preferences;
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
    setStatus(
      await sendInquiry({
        kind: "search",
        name: String(form.get("name") ?? ""),
        email: String(form.get("email") ?? ""),
        website: String(form.get("website") ?? ""),
        message:
          `Interested in: ${s.title} (${s.cruiseLine}, ${s.ship}, ${s.nights} nights, ` +
          `departs ${s.departs}, ${s.sailingDates || match.departureMonth}, ` +
          `${s.from > 0 ? `from ${money(s.from)} pp` : "price not found"}` +
          `${s.from > 0 && s.cabin ? ` for ${s.cabin}` : ""})` +
          (s.sourceUrl ? `\nSource: ${s.sourceUrl}` : "") +
          (priorities ? `\nWhat matters most: ${priorities}` : "") +
          (note ? `\n\n${note}` : ""),
        preferences: prefs,
      }),
    );
  }

  return (
    <li className="result card">
      {rank === 0 && <span className="result__badge">Best match</span>}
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
        {s.sourceUrl ? (
          <p className="result__highlight">
            <a href={s.sourceUrl} target="_blank" rel="noreferrer noopener">
              View source
            </a>
            {sourceHost(s.sourceUrl) && <span className="result__sourcehost"> · {sourceHost(s.sourceUrl)}</span>}
          </p>
        ) : (
          s.sailingDates !== undefined && (
            <p className="result__highlight result__nosource">
              No web page found for this exact sailing. Send an inquiry and we'll confirm the details.
            </p>
          )
        )}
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
      </div>
      <div className="result__side">
        {s.from > 0 ? (
          <>
            <p className="result__from">from</p>
            <p className="result__price">{money(s.from)}</p>
            <p className="result__pp">per person</p>
          </>
        ) : (
          <p className="result__from">Ask us for a price</p>
        )}
        {s.sailingDates !== undefined && (s.sailingDates || s.from > 0) && (
          <p className="result__pp result__dates">
            {s.sailingDates || "Sailing date to be confirmed"}
            {s.from > 0 && s.cabin ? ` · ${s.cabin}` : ""}
          </p>
        )}
        {s.from > 0 && guests > 1 && (
          <p className="result__total">
            ≈ {money(s.from * guests)} for {guests}
          </p>
        )}
        {!open && status.state !== "sent" && (
          <button className="btn btn--navy" type="button" onClick={() => setOpen(true)}>
            I'm interested
          </button>
        )}
      </div>

      {status.state === "sent" ? (
        <div className="result__form thanks" role="status">
          <h3>Thanks, we're on it.</h3>
          <p>We'll check the best fare for this sailing and email you the details, usually within one business day.</p>
        </div>
      ) : (
        open && (
          <form className="result__form" onSubmit={onSubmit}>
            <p className="result__form-title">Where should we send the details for this cruise?</p>
            <div className="grid grid--2">
              <label className="field">
                <span>Your name</span>
                <input name="name" autoComplete="name" required />
              </label>
              <label className="field">
                <span>Email</span>
                <input name="email" type="email" autoComplete="email" required />
              </label>
              <label className="field field--wide">
                <span>Anything else? (optional)</span>
                <textarea name="notes" rows={2} placeholder="Cabin type, celebrating something, questions…" />
              </label>
            </div>
            <label className="honeypot" aria-hidden="true">
              Website
              <input name="website" tabIndex={-1} autoComplete="off" />
            </label>
            <div className="form__footer">
              <p className="form__note">We'll never charge you without your approval.</p>
              <button className="btn btn--navy" type="submit" disabled={status.state === "sending"}>
                {status.state === "sending" ? "Sending…" : "Send me the details"}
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
