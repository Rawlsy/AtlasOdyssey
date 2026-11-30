import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  BUDGETS,
  LENGTHS,
  sendInquiry,
  type Preferences,
  type SubmitState,
} from "./inquiry";
import { suggestSailings, type Match } from "./sailings";

const money = (n: number) => `$${n.toLocaleString("en-US")}`;

export default function Results({
  prefs,
  onBack,
}: {
  prefs: Preferences;
  onBack: () => void;
}) {
  const matches = suggestSailings(prefs, BUDGETS, LENGTHS);
  const heading = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "instant" });
    heading.current?.focus({ preventScroll: true });
  }, []);

  const chips = [
    prefs.destination || "Anywhere",
    prefs.month || "Any time",
    prefs.length || "Any length",
    `${prefs.guests} ${prefs.guests === "1" ? "guest" : "guests"}`,
    prefs.budget || "Any budget",
    prefs.cruiseLine || "Any cruise line",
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
            {matches.length ? "Your suggested cruises" : "We'll find something for you"}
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

        {matches.length === 0 ? (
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
          `departs ${s.departs}, ${match.departureMonth}, from ${money(s.from)} pp)` +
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
          {s.nights} nights · departs {s.departs}, {match.departureMonth}
        </p>
        <p className="result__ports">{s.ports.join(" → ")}</p>
        <p className="result__highlight">{s.highlight}</p>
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
        <p className="result__from">from</p>
        <p className="result__price">{money(s.from)}</p>
        <p className="result__pp">per person</p>
        {guests > 1 && (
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
