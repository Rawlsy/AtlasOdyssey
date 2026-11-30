import { useState, type FormEvent } from "react";
import {
  BUDGETS,
  CRUISE_LINES,
  DESTINATIONS,
  LENGTHS,
  sendInquiry,
  upcomingMonths,
  type Preferences,
  type SubmitState,
} from "./inquiry";
import Results from "./Results";

const EMPTY_PREFS: Preferences = {
  destination: "",
  month: "",
  length: "",
  guests: "2",
  budget: "",
  cruiseLine: "",
};

const FEATURED = [
  {
    name: "Caribbean",
    blurb: "White sand, turquoise water, and a new island every morning.",
    tone: "sea",
  },
  {
    name: "Alaska",
    blurb: "Glaciers, whales, and wilderness you can only reach by ship.",
    tone: "ice",
  },
  {
    name: "Mediterranean",
    blurb: "Ancient ports, long lunches, and sunsets over the Aegean.",
    tone: "sun",
  },
  {
    name: "Northern Europe",
    blurb: "Fjords, capitals, and the midnight sun.",
    tone: "fjord",
  },
] as const;

export default function App() {
  const [prefs, setPrefs] = useState<Preferences>(EMPTY_PREFS);
  const [results, setResults] = useState<ResultsView | null>(null);

  function pickDestination(name: string) {
    setPrefs((p) => ({ ...p, destination: name }));
    document.getElementById("find")?.scrollIntoView({ behavior: "smooth" });
  }

  return (
    <>
      <Header />
      <main>
        {results ? (
          <Results
            prefs={results.prefs}
            contact={results.contact}
            status={results.status}
            onBack={() => setResults(null)}
          />
        ) : (
          <>
            <Hero />
            <CruiseFinder prefs={prefs} setPrefs={setPrefs} onResults={setResults} />
            <HowItWorks />
            <Destinations onPick={pickDestination} />
          </>
        )}
        <Contact />
      </main>
      <Footer />
    </>
  );
}

type ResultsView = {
  prefs: Preferences;
  contact: { name: string; email: string };
  status: SubmitState;
};

function Header() {
  return (
    <header className="site-header">
      <div className="wrap site-header__inner">
        <a href="#top" className="brand" aria-label="Atlas Odyssey home">
          <img src="/logo-mark.png" alt="" width="44" height="37" />
          <span className="brand__name">
            Atlas <span>Odyssey</span>
          </span>
        </a>
        <nav className="nav" aria-label="Main">
          <a href="#find">Find a cruise</a>
          <a href="#how">How it works</a>
          <a href="#contact" className="nav__cta">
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
  onResults: (view: ResultsView) => void;
}) {
  const [status, setStatus] = useState<SubmitState>({ state: "idle" });
  const months = upcomingMonths();

  const set = (key: keyof Preferences) => (e: { target: { value: string } }) =>
    setPrefs((p) => ({ ...p, [key]: e.target.value }));

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const name = String(form.get("name") ?? "");
    const email = String(form.get("email") ?? "");
    setStatus({ state: "sending" });
    const result = await sendInquiry({
      kind: "search",
      name,
      email,
      message: String(form.get("notes") ?? ""),
      website: String(form.get("website") ?? ""),
      preferences: prefs,
    });
    // Name/email problems stay on the form; otherwise show suggestions either way.
    if (result.state === "error" && /name|email/i.test(result.message)) {
      setStatus(result);
      return;
    }
    setStatus({ state: "idle" });
    onResults({ prefs, contact: { name, email }, status: result });
  }

  return (
    <section className="section" id="find" aria-labelledby="find-title">
      <div className="wrap">
        <div className="section__head">
          <p className="eyebrow">Cruise finder</p>
          <h2 id="find-title">Search for your cruise</h2>
          <p className="section__lede">
            Choose what matters to you. We'll find the sailings that match,
            check the best fares, and send them to you to choose from. Nothing
            is booked until you say yes.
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

            <fieldset className="grid grid--2">
              <legend className="finder__legend">
                Where should we send your matches?
              </legend>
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
              <label className="field field--wide">
                <span>Anything else? (optional)</span>
                <textarea
                  name="notes"
                  rows={3}
                  placeholder="Celebrating something, need accessible cabins, want a balcony…"
                />
              </label>
            </fieldset>
            <Honeypot />

            <div className="form__footer">
              <p className="form__note">
                Every booking is made by hand after a personal review. We'll
                never charge you without your approval.
              </p>
              <button
                className="btn btn--navy"
                type="submit"
                disabled={status.state === "sending"}
              >
                {status.state === "sending" ? "Sending…" : "Find my cruise"}
              </button>
            </div>
            {status.state === "error" && (
              <p className="form__error" role="alert">
                {status.message}
              </p>
            )}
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
            <button
              key={d.name}
              className={`dest dest--${d.tone}`}
              onClick={() => onPick(d.name)}
              type="button"
            >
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

function Footer() {
  return (
    <footer className="site-footer">
      <div className="wrap site-footer__inner">
        <img src="/logo.png" alt="Atlas Odyssey" width="120" height="154" />
        <p>
          Personally booked cruises.
          <br />© {new Date().getFullYear()} Atlas Odyssey
        </p>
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
