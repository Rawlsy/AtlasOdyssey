import { useState, type FormEvent } from "react";
import {
  BUDGETS,
  CRUISE_LINES,
  DESTINATIONS,
  LENGTHS,
  PRIORITIES,
  sendInquiry,
  upcomingMonths,
  type Preferences,
  type SubmitState,
} from "./inquiry";
import Results from "./Results";
import { SITE } from "./site";

const EMPTY_PREFS: Preferences = {
  destination: "",
  month: "",
  length: "",
  guests: "2",
  budget: "",
  cruiseLine: "",
  travellers: "",
  focus: "",
  foodDrink: "",
  evenings: "",
};

const FEATURED = [
  {
    name: "Caribbean",
    blurb: "White sand, turquoise water, and a new island every morning.",
    image: "/images/caribbean.webp",
    alt: "Empty lounge chairs under a thatched umbrella on a white-sand Caribbean beach",
  },
  {
    name: "Alaska",
    blurb: "Glaciers, whales, and wilderness you can only reach by ship.",
    image: "/images/alaska.webp",
    alt: "A cruise ship sailing past a glacier in Alaska",
  },
  {
    name: "Mediterranean",
    blurb: "Ancient ports, long lunches, and sunsets over the Aegean.",
    image: "/images/mediterranean.webp",
    alt: "A cruise ship sailing past a whitewashed Mediterranean hillside village at sunset",
  },
  {
    name: "Northern Europe",
    blurb: "Fjords, capitals, and the midnight sun.",
    image: "/images/fjord.webp",
    alt: "A cruise ship gliding through a Norwegian fjord",
  },
] as const;

export default function App() {
  const [prefs, setPrefs] = useState<Preferences>(EMPTY_PREFS);
  const [results, setResults] = useState<Preferences | null>(null);

  function pickDestination(name: string) {
    setPrefs((p) => ({ ...p, destination: name }));
    document.getElementById("find")?.scrollIntoView({ behavior: "smooth" });
  }

  return (
    <>
      <Header />
      <main>
        {results ? (
          <Results prefs={results} onBack={() => setResults(null)} />
        ) : (
          <>
            <Hero />
            <CruiseFinder prefs={prefs} setPrefs={setPrefs} onResults={setResults} />
            <HowItWorks />
            <Destinations onPick={pickDestination} />
            <BeachBand />
          </>
        )}
        <Contact />
      </main>
      <Footer />
    </>
  );
}

export function Header() {
  return (
    <header className="site-header">
      <div className="wrap site-header__inner">
        <a href="/#top" className="brand" aria-label="Atlas Odyssey home">
          <img src="/logo-mark.png" alt="" width="44" height="37" />
          <span className="brand__name">
            Atlas <span>Odyssey</span>
          </span>
        </a>
        <nav className="nav" aria-label="Main">
          <a href="/#find">Find a cruise</a>
          <a href="/#how">How it works</a>
          <a href="/#contact" className="nav__cta">
            Get help
          </a>
        </nav>
      </div>
    </header>
  );
}

function Hero() {
  return (
    <section className="hero" id="top">
      <img
        className="hero__img"
        src="/images/hero-cruise-ship.webp"
        alt="A white cruise ship sailing across a calm blue sea at golden hour"
        width="1360"
        height="768"
        fetchPriority="high"
      />
      <div className="wrap hero__wrap">
        <div className="hero__inner">
          <p className="eyebrow">Cruise booking, done personally</p>
          <h1>Find the voyage that fits you.</h1>
          <p className="hero__lede">
            Search for your perfect cruise yourself, or tell us what you're
            dreaming of and we'll do the searching. Either way, a real person
            reviews every request and books it for you.
          </p>
          <div className="hero__actions">
            <a className="btn btn--gold" href="#find">
              Search cruises
            </a>
            <a className="btn btn--ghost" href="#contact">
              Ask for help
            </a>
          </div>
        </div>
      </div>
      <Waves />
    </section>
  );
}

function Waves() {
  return (
    <svg
      className="waves"
      viewBox="0 0 1440 120"
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      <path d="M0,64 C240,112 480,16 720,48 C960,80 1200,120 1440,72 L1440,120 L0,120 Z" />
    </svg>
  );
}

function CruiseFinder({
  prefs,
  setPrefs,
  onResults,
}: {
  prefs: Preferences;
  setPrefs: React.Dispatch<React.SetStateAction<Preferences>>;
  onResults: (prefs: Preferences) => void;
}) {
  const months = upcomingMonths();

  const set = (key: keyof Preferences) => (e: { target: { value: string } }) =>
    setPrefs((p) => ({ ...p, [key]: e.target.value }));

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    onResults(prefs);
  }

  return (
    <section className="section" id="find" aria-labelledby="find-title">
      <div className="wrap">
        <div className="section__head">
          <p className="eyebrow">Cruise finder</p>
          <h2 id="find-title">Search for your cruise</h2>
          <p className="section__lede">
            Tell us what you're after, from the destination to the kind of ship, and see
            suggested sailings right away. When one catches your eye, we'll check the best
            fare and send you the details.
          </p>
        </div>

          <form className="card finder" onSubmit={onSubmit} noValidate={false}>
            <fieldset className="grid grid--3">
              <legend className="sr-only">Cruise preferences</legend>
              <Select
                label="Destination"
                value={prefs.destination}
                onChange={set("destination")}
                options={DESTINATIONS}
                placeholder="Anywhere"
              />
              <Select
                label="When"
                value={prefs.month}
                onChange={set("month")}
                options={months}
                placeholder="Any time"
              />
              <Select
                label="Length"
                value={prefs.length}
                onChange={set("length")}
                options={LENGTHS}
                placeholder="Any length"
              />
              <Select
                label="Guests"
                value={prefs.guests}
                onChange={set("guests")}
                options={["1", "2", "3", "4", "5", "6+"]}
              />
              <Select
                label="Budget"
                value={prefs.budget}
                onChange={set("budget")}
                options={BUDGETS}
                placeholder="Any budget"
              />
              <Select
                label="Cruise line"
                value={prefs.cruiseLine}
                onChange={set("cruiseLine")}
                options={CRUISE_LINES}
                placeholder="No preference"
              />
            </fieldset>

            <div className="finder__divider" />

            <fieldset className="priorities">
              <legend className="priorities__title">
                What matters most to you?
                <span>
                  Optional. Your answers decide which cruise line and ship we suggest.
                </span>
              </legend>
              <div className="priorities__grid">
                {PRIORITIES.map((q) => (
                  <div
                    key={q.key}
                    className="priority"
                    role="radiogroup"
                    aria-labelledby={`priority-${q.key}`}
                  >
                    <p className="priority__q" id={`priority-${q.key}`}>
                      {q.question}
                    </p>
                    <div className="pills">
                      {["", ...q.options].map((o) => (
                        <label key={o || "none"} className="pill">
                          <input
                            type="radio"
                            name={q.key}
                            value={o}
                            checked={prefs[q.key] === o}
                            onChange={set(q.key)}
                          />
                          <span>{o || "No preference"}</span>
                        </label>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </fieldset>

            <div className="form__footer">
              <p className="form__note">
                We only ask for your email once you find a cruise you like.
                Nothing is booked without your approval.
              </p>
              <button className="btn btn--navy" type="submit">
                Find my cruise
              </button>
            </div>
          </form>
      </div>
    </section>
  );
}

function HowItWorks() {
  const steps = [
    {
      title: "Search or ask",
      text: "Use the cruise finder to set your dates, destination and budget, or simply tell us about the trip you want.",
    },
    {
      title: "We review and compare",
      text: "We look across cruise lines for the best sailings, cabins and fares, then send you our picks.",
    },
    {
      title: "We book it for you",
      text: "Once you choose, we personally make the booking and stay with you until you're back on shore.",
    },
  ];
  return (
    <section
      className="section section--tint"
      id="how"
      aria-labelledby="how-title"
    >
      <div className="wrap">
        <div className="section__head">
          <p className="eyebrow">How it works</p>
          <h2 id="how-title">Simple for you. Personal from start to finish.</h2>
        </div>
        <ol className="steps">
          {steps.map((s, i) => (
            <li key={s.title} className="step">
              <span className="step__num">{i + 1}</span>
              <h3>{s.title}</h3>
              <p>{s.text}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

function Destinations({ onPick }: { onPick: (name: string) => void }) {
  return (
    <section className="section" aria-labelledby="dest-title">
      <div className="wrap">
        <div className="section__head">
          <p className="eyebrow">Popular destinations</p>
          <h2 id="dest-title">Where will you sail next?</h2>
        </div>
        <div className="destinations">
          {FEATURED.map((d) => (
            <button key={d.name} className="dest" onClick={() => onPick(d.name)} type="button">
              <img className="dest__img" src={d.image} alt={d.alt} width="1360" height="768" loading="lazy" />
              <span className="dest__name">{d.name}</span>
              <span className="dest__blurb">{d.blurb}</span>
              <span className="dest__link">Search {d.name} cruises →</span>
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}

function BeachBand() {
  return (
    <section className="beach" aria-labelledby="beach-title">
      <img
        className="beach__img"
        src="/images/beach-cove.webp"
        alt="Aerial view of a turquoise tropical cove with a cruise ship anchored offshore"
        width="1360"
        height="768"
        loading="lazy"
      />
      <div className="wrap beach__inner">
        <p className="eyebrow eyebrow--gold">Sea days &amp; shore days</p>
        <h2 id="beach-title">Your next beach is a short sail away.</h2>
        <a className="btn btn--gold" href="#find">
          Find my cruise
        </a>
      </div>
    </section>
  );
}

function Contact() {
  const [status, setStatus] = useState<SubmitState>({ state: "idle" });

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    setStatus({ state: "sending" });
    setStatus(
      await sendInquiry({
        kind: "help",
        name: String(form.get("name") ?? ""),
        email: String(form.get("email") ?? ""),
        phone: String(form.get("phone") ?? ""),
        contactPreference: String(form.get("contactPreference") ?? ""),
        message: String(form.get("message") ?? ""),
        website: String(form.get("website") ?? ""),
      }),
    );
  }

  return (
    <section
      className="section section--navy"
      id="contact"
      aria-labelledby="contact-title"
    >
      <div className="wrap contact">
        <div className="contact__intro">
          <p className="eyebrow eyebrow--gold">Personal help</p>
          <h2 id="contact-title">Rather talk it through?</h2>
          <p>
            Not sure where to start, planning a group trip, or celebrating
            something special? Tell us a little about it and we'll get back to
            you personally.
          </p>
        </div>

        {status.state === "sent" ? (
          <Thanks
            title="Thanks, we've got your message."
            text="We'll be in touch soon, usually within one business day."
            onReset={() => setStatus({ state: "idle" })}
          />
        ) : (
          <form className="card" onSubmit={onSubmit}>
            <div className="grid grid--2">
              <Field
                label="Your name"
                name="name"
                autoComplete="name"
                required
              />
              <Field
                label="Email"
                name="email"
                type="email"
                autoComplete="email"
                required
              />
              <Field
                label="Phone (optional)"
                name="phone"
                type="tel"
                autoComplete="tel"
              />
              <label className="field">
                <span>Best way to reach you</span>
                <select name="contactPreference" defaultValue="Email">
                  <option>Email</option>
                  <option>Phone call</option>
                  <option>Text message</option>
                </select>
              </label>
              <label className="field field--wide">
                <span>How can we help?</span>
                <textarea
                  name="message"
                  rows={4}
                  required
                  placeholder="Tell us about your dream cruise…"
                />
              </label>
            </div>
            <Honeypot />
            <div className="form__footer">
              <span />
              <button
                className="btn btn--navy"
                type="submit"
                disabled={status.state === "sending"}
              >
                {status.state === "sending" ? "Sending…" : "Send message"}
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
    </section>
  );
}

export function Footer() {
  return (
    <footer className="site-footer">
      <div className="wrap site-footer__inner">
        <img src="/logo.png" alt="Atlas Odyssey" width="120" height="154" />
        <div className="site-footer__text">
          <p>Personally booked cruises.</p>
          {(SITE.phone || SITE.email) && (
            <p className="site-footer__contact">
              {SITE.phone && (
                <a href={`tel:${SITE.phone.replace(/[^\d+]/g, "")}`}>{SITE.phone}</a>
              )}
              {SITE.phone && SITE.email && <span aria-hidden="true"> · </span>}
              {SITE.email && <a href={`mailto:${SITE.email}`}>{SITE.email}</a>}
            </p>
          )}
          <p>
            © {new Date().getFullYear()} {SITE.legalName}
            {SITE.clia && <> · CLIA #{SITE.clia}</>}
          </p>
          <nav className="site-footer__links" aria-label="Legal">
            <a href="/privacy">Privacy policy</a>
            <a href="/terms">Booking terms</a>
          </nav>
        </div>
      </div>
    </footer>
  );
}

function Thanks({
  title,
  text,
  onReset,
}: {
  title: string;
  text: string;
  onReset: () => void;
}) {
  return (
    <div className="card thanks" role="status">
      <h3>{title}</h3>
      <p>{text}</p>
      <button className="btn btn--ghost-dark" type="button" onClick={onReset}>
        Send another
      </button>
    </div>
  );
}

function Select({
  label,
  value,
  onChange,
  options,
  placeholder,
}: {
  label: string;
  value: string;
  onChange: (e: { target: { value: string } }) => void;
  options: string[];
  placeholder?: string;
}) {
  return (
    <label className="field">
      <span>{label}</span>
      <select value={value} onChange={onChange}>
        {placeholder !== undefined && <option value="">{placeholder}</option>}
        {options.map((o) => (
          <option key={o} value={o}>
            {o}
          </option>
        ))}
      </select>
    </label>
  );
}

function Field({
  label,
  ...props
}: { label: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <label className="field">
      <span>{label}</span>
      <input {...props} />
    </label>
  );
}

// Hidden from people, visible to naive bots. The Worker ignores submissions that fill it.
function Honeypot() {
  return (
    <label className="honeypot" aria-hidden="true">
      Website
      <input name="website" tabIndex={-1} autoComplete="off" />
    </label>
  );
}
