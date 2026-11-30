import { useEffect, useRef } from "react";
import { BUDGETS, LENGTHS, type Preferences, type SubmitState } from "./inquiry";
import { suggestSailings, type Match } from "./sailings";

const money = (n: number) => `$${n.toLocaleString("en-US")}`;

export default function Results({
  prefs,
  contact,
  status,
  onBack,
}: {
  prefs: Preferences;
  contact: { name: string; email: string };
  status: SubmitState;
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
  const firstName = contact.name.split(" ")[0];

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
            {status.state === "error"
              ? "Here are some sailings that fit. We couldn't send your request to our team just now, so please contact us below if you'd like us to follow up."
              : `Thanks, ${firstName}. Here are our top picks. We'll review them personally and email the full list to ${contact.email}.`}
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
              Nothing in our featured sailings fits those filters. We'll search every cruise line for
              you and email options.
            </p>
            <button className="btn btn--navy" type="button" onClick={onBack}>
              Adjust search
            </button>
          </div>
        ) : (
          <ol className="results__list">
            {matches.map((m, i) => (
              <ResultCard key={m.sailing.id} match={m} rank={i} guests={guests} />
            ))}
          </ol>
        )}

        <p className="results__note">
          Fares are "from" prices per person for two sharing a cabin and can change. Nothing is booked
          until you approve it, and we confirm the exact price and cabin before you pay.
        </p>
      </div>
    </section>
  );
}

function ResultCard({ match, rank, guests }: { match: Match; rank: number; guests: number }) {
  const s = match.sailing;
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
        <a className="btn btn--navy" href="#contact">
          Ask about this cruise
        </a>
      </div>
    </li>
  );
}
