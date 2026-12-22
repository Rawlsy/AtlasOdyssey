import { useMemo, useState, type FormEvent } from "react";
import CruiseQuiz from "./CruiseQuiz";
import {
  BUDGETS,
  CRUISE_LINES,
  DESTINATIONS,
  LENGTHS,
  upcomingMonths,
  type Preferences,
} from "./inquiry";
import { ResultCard } from "./Results";
import { LANDING_PAGES, type LandingPageConfig } from "./routes";
import { suggestSailings } from "./sailings";

export default function LandingPage({
  page,
  onNavigate,
  onRunSearch,
}: {
  page: LandingPageConfig;
  onNavigate: (path: string) => void;
  onRunSearch: (prefs: Preferences) => void;
}) {
  const [prefs, setPrefs] = useState<Preferences>({
    destination: page.defaultDestination,
    month: "",
    length: "",
    guests: page.defaultGuests,
    budget: "",
    cruiseLine: "",
    travellers: "",
    focus: "",
    foodDrink: "",
    evenings: "",
  });

  const months = useMemo(() => upcomingMonths(), []);
  const curated = useMemo(() => {
    const matchPrefs: Preferences = {
      destination: page.defaultDestination,
      month: "",
      length: "",
      guests: page.defaultGuests,
      budget: "",
      cruiseLine: "",
      travellers: "",
      focus: "",
      foodDrink: "",
      evenings: "",
    };
    const found = suggestSailings(matchPrefs, BUDGETS, LENGTHS).slice(0, 3);
    if (found.length > 0) return found;
    return suggestSailings({ ...matchPrefs, destination: "" }, BUDGETS, LENGTHS).slice(0, 3);
  }, [page.defaultDestination, page.defaultGuests]);

  const set = (key: keyof Preferences) => (e: { target: { value: string } }) =>
    setPrefs((p) => ({ ...p, [key]: e.target.value }));

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    onRunSearch(prefs);
  }

  const otherPages = LANDING_PAGES.filter((p) => p.slug !== page.slug);
  const guestCount = Number.parseInt(prefs.guests, 10) || 2;

  return (
    <>
      <section className="hero hero--compact">
        <img
          className="hero__img"
          src={page.heroImage}
          alt={page.heroAlt}
          width="1360"
          height="768"
          fetchPriority="high"
        />
        <div className="wrap hero__wrap">
          <div className="hero__inner">
            <p className="eyebrow">{page.eyebrow}</p>
            <h1>{page.h1}</h1>
            <p className="hero__lede">{page.lede}</p>
            <div className="hero__actions">
              <a className="btn btn--gold" href="#find-guide">
                Search {page.defaultDestination || "cruises"}
              </a>
              <a className="btn btn--ghost" href="#contact">
                Ask for personal help
              </a>
            </div>
            <p className="hero__trust">
              $0 booking fee · Same price as booking direct · Nothing booked without your approval
            </p>
          </div>
        </div>
        <svg
          className="waves"
          viewBox="0 0 1440 120"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          <path d="M0,64 C240,112 480,16 720,48 C960,80 1200,120 1440,72 L1440,120 L0,120 Z" />
        </svg>
      </section>

      <section className="section" aria-labelledby="tips-title">
        <div className="wrap">
          <div className="section__head">
            <p className="eyebrow">Advisor notes</p>
            <h2 id="tips-title">{page.tipsHeading}</h2>
          </div>
          <div className="tips-grid">
            {page.tips.map((t, i) => (
              <article key={t.title} className="card tip-card">
                <span className="tip-card__num">0{i + 1}</span>
                <h3>{t.title}</h3>
                <p>{t.text}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      {page.includeQuiz && <CruiseQuiz id="guide-quiz" onLaunchSearch={onRunSearch} />}

      <section className="section section--tint" aria-labelledby="sample-title">
        <div className="wrap">
          <div className="section__head">
            <p className="eyebrow">Sample itineraries</p>
            <h2 id="sample-title">Popular sailings to start from</h2>
            <p className="section__lede">
              Pick any itinerary below to ask for live dates, cabin pricing, and eligible perks—or
              run a custom search right underneath.
            </p>
          </div>
          <ol className="results__list">
            {curated.map((m, i) => (
              <ResultCard
                key={m.sailing.id}
                match={m}
                rank={i}
                guests={guestCount}
                prefs={prefs}
              />
            ))}
          </ol>
        </div>
      </section>

      <section className="section" id="find-guide" aria-labelledby="find-guide-title">
        <div className="wrap">
          <div className="section__head">
            <p className="eyebrow">Cruise finder</p>
            <h2 id="find-guide-title">
              Compare live {page.defaultDestination ? `${page.defaultDestination} ` : ""}sailings
            </h2>
          </div>
          <form className="card finder" onSubmit={onSubmit}>
            <fieldset className="grid grid--3">
              <legend className="sr-only">Cruise preferences</legend>
              <label className="field">
                <span>Destination</span>
                <select value={prefs.destination} onChange={set("destination")}>
                  <option value="">Anywhere</option>
                  {DESTINATIONS.map((o) => (
                    <option key={o} value={o}>
                      {o}
                    </option>
                  ))}
                </select>
              </label>
              <label className="field">
                <span>When</span>
                <select value={prefs.month} onChange={set("month")}>
                  <option value="">Any time</option>
                  {months.map((o) => (
                    <option key={o} value={o}>
                      {o}
                    </option>
                  ))}
                </select>
              </label>
              <label className="field">
                <span>Length</span>
                <select value={prefs.length} onChange={set("length")}>
                  <option value="">Any length</option>
                  {LENGTHS.map((o) => (
                    <option key={o} value={o}>
                      {o}
                    </option>
                  ))}
                </select>
              </label>
              <label className="field">
                <span>Guests</span>
                <select value={prefs.guests} onChange={set("guests")}>
                  {["1", "2", "3", "4", "5", "6+"].map((o) => (
                    <option key={o} value={o}>
                      {o}
                    </option>
                  ))}
                </select>
              </label>
              <label className="field">
                <span>Budget</span>
                <select value={prefs.budget} onChange={set("budget")}>
                  <option value="">Any budget</option>
                  {BUDGETS.map((o) => (
                    <option key={o} value={o}>
                      {o}
                    </option>
                  ))}
                </select>
              </label>
              <label className="field">
                <span>Cruise line</span>
                <select value={prefs.cruiseLine} onChange={set("cruiseLine")}>
                  <option value="">No preference</option>
                  {CRUISE_LINES.map((o) => (
                    <option key={o} value={o}>
                      {o}
                    </option>
                  ))}
                </select>
              </label>
            </fieldset>
            <div className="form__footer">
              <p className="form__note">
                $0 booking fee. Same price as booking direct—nothing booked without your approval.
              </p>
              <button className="btn btn--navy" type="submit">
                Find my cruise
              </button>
            </div>
          </form>
        </div>
      </section>

      <section className="section section--tint" aria-labelledby="guide-faq-title">
        <div className="wrap faq-wrap">
          <div className="section__head">
            <p className="eyebrow">Common questions</p>
            <h2 id="guide-faq-title">{page.navLabel} FAQ</h2>
          </div>
          <div className="faq">
            {page.faqs.map((item) => (
              <details key={item.q} className="faq__item">
                <summary>{item.q}</summary>
                <p>{item.a}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      <section className="section" aria-labelledby="more-guides-title">
        <div className="wrap">
          <div className="section__head">
            <p className="eyebrow">Explore more</p>
            <h2 id="more-guides-title">Other cruise guides</h2>
          </div>
          <div className="more-guides">
            {otherPages.map((other) => (
              <a
                key={other.slug}
                href={other.slug}
                className="more-guides__link"
                onClick={(e) => {
                  e.preventDefault();
                  onNavigate(other.slug);
                }}
              >
                <strong>{other.navLabel}</strong>
                <span>Explore guide →</span>
              </a>
            ))}
          </div>
        </div>
      </section>
    </>
  );
}
