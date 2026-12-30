import { useEffect, useState, type FormEvent } from "react";
import AdminApp from "./admin/AdminApp";
import CruiseChat from "./CruiseChat";
import { FEATURED_DEALS, type FeaturedDeal } from "./deals";
import {
  BUDGETS,
  CABIN_TYPES,
  CRUISE_LINES,
  DESTINATIONS,
  LENGTHS,
  PRIORITIES,
  sendInquiry,
  sendSubscription,
  trackEvent,
  TRIP_TYPES,
  upcomingMonths,
  type Preferences,
  type SubmitState,
  type TripType,
} from "./inquiry";
import LandingPage from "./LandingPage";
import { PrivacyPage, TermsPage } from "./Legal";
import Results from "./Results";
import {
  CRUISER_CHECKLIST,
  findLandingPage,
  HOME_FAQS,
  HOMEPAGE_SEO,
  LANDING_PAGES,
  PARTNER_LINES,
} from "./routes";
import { SITE, TESTIMONIALS } from "./site";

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

const money = (n: number) => `$${n.toLocaleString("en-US")}`;

const FEATURED_DESTINATIONS = [
  {
    name: "Caribbean",
    blurb: "White sand, turquoise water, and a new island every morning.",
    image: "/images/caribbean.webp",
    alt: "Empty lounge chairs under a thatched umbrella on a white-sand Caribbean beach",
    href: "/caribbean-cruises",
  },
  {
    name: "Alaska",
    blurb: "Glaciers, whales, and wilderness you can only reach by ship.",
    image: "/images/alaska.webp",
    alt: "A cruise ship sailing past a glacier in Alaska",
    href: "/alaska-cruises",
  },
  {
    name: "Mediterranean",
    blurb: "Ancient ports, long lunches, and sunsets over the Aegean.",
    image: "/images/mediterranean.webp",
    alt: "A cruise ship sailing past a whitewashed Mediterranean hillside village at sunset",
    href: "/mediterranean-cruises",
  },
  {
    name: "Northern Europe",
    blurb: "Fjords, historic capitals, and the midnight sun.",
    image: "/images/fjord.webp",
    alt: "A cruise ship gliding through a Norwegian fjord",
    destination: "Northern Europe",
  },
  {
    name: "River cruises",
    blurb: "Unpack once and step straight into castles and wine villages.",
    image: "/images/river-cruise.webp",
    alt: "A European river cruise ship gliding past hillside vineyards and a castle",
    href: "/river-cruises",
  },
  {
    name: "Group cruises",
    blurb: "Reunions, milestones, and friend trips with separate family billing.",
    image: "/images/beach-cove.webp",
    alt: "Aerial view of a turquoise cove with a cruise ship anchored offshore",
    href: "/group-cruises",
  },
] as const;

const SPECIALTIES = [
  {
    eyebrow: "New to cruising",
    title: "First-Time Cruisers",
    text: "Plain-English advice on picking the right ship, cabin deck, port arrival, and drink packages—without overwhelm.",
    cta: "Read starter guide →",
    href: "/first-time-cruisers",
  },
  {
    eyebrow: "5+ cabins & multi-gen",
    title: "Family & Group Cruises",
    text: "Nearby staterooms, shared dining tables, individual payment links for every household, and group-perk checks.",
    cta: "Plan a group cruise →",
    href: "/group-cruises",
  },
  {
    eyebrow: "Small-ship & scenic",
    title: "River & Cultural Voyages",
    text: "Calm European rivers and port-rich itineraries with included excursions, effortless pacing, and classic charm.",
    cta: "Explore river cruises →",
    href: "/river-cruises",
  },
  {
    eyebrow: "Honeymoons & anniversaries",
    title: "Milestones & Getaways",
    text: "Adults-only escapes, bucket-list balcony voyages, and thoughtful touches that make big occasions feel effortless.",
    cta: "Tell me what you're celebrating →",
    hash: "#contact",
  },
] as const;

// Arranged by hand from a request: the live search and the chat only cover cruises.
const SERVICES: { tripType: TripType; eyebrow: string; title: string; text: string; cta: string }[] = [
  {
    tripType: "All-inclusive resort",
    eyebrow: "Stay in one place",
    title: "All-Inclusive Resorts",
    text: "Tell me the kind of beach, pace, and budget you have in mind. I'll compare resorts and what each one really includes, then arrange the stay for you.",
    cta: "Ask about resorts →",
  },
  {
    tripType: "Full trip planning",
    eyebrow: "Leave the details to me",
    title: "Full Trip Planning",
    text: "Have a place or an occasion in mind? I'll plan the whole trip around you, from where to stay to what to do, and bring it together in one plan.",
    cta: "Plan my trip →",
  },
];

// What to write in the contact form, by trip type.
const MESSAGE_HINTS: Record<TripType, string> = {
  Cruise: "Tell me about your dream cruise, or a booking you'd like help with…",
  "All-inclusive resort": "Where you'd like to go, rough dates, who's coming (and children's ages), and your budget…",
  "Full trip planning": "Where you'd like to go, rough dates, who's coming, your budget, and anything you don't want to miss…",
  "Not sure yet": "Tell me a little about the trip you have in mind, or a booking you'd like help with…",
};

function normalizePath(pathname: string): string {
  return pathname.replace(/\/+$/, "") || "/";
}

function updateMeta(title: string, description: string, canonicalPath: string) {
  document.title = title;
  document.querySelector('meta[name="description"]')?.setAttribute("content", description);
  document
    .querySelector('link[rel="canonical"]')
    ?.setAttribute("href", `${SITE.url}${canonicalPath === "/" ? "/" : canonicalPath}`);
}

export default function App() {
  const [path, setPath] = useState(() => normalizePath(window.location.pathname));
  const [prefs, setPrefs] = useState<Preferences>(EMPTY_PREFS);
  const [results, setResults] = useState<Preferences | null>(null);
  const [callMode, setCallMode] = useState(false);
  const [tripType, setTripType] = useState<TripType>("Not sure yet");
  // Starts off the visitor's message when they pick a line or destination elsewhere on the page.
  const [chatSeed, setChatSeed] = useState("");

  const landingPage = findLandingPage(path);

  useEffect(() => {
    function onPop() {
      setPath(normalizePath(window.location.pathname));
      setResults(null);
    }
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  useEffect(() => {
    if (landingPage) {
      updateMeta(landingPage.title, landingPage.metaDescription, landingPage.slug);
    } else if (path === "/") {
      updateMeta(HOMEPAGE_SEO.title, HOMEPAGE_SEO.description, "/");
    }
  }, [path, landingPage]);

  // Optional Cloudflare Web Analytics injection (only when token is configured).
  useEffect(() => {
    if (!SITE.cfAnalyticsToken) return;
    if (document.querySelector('script[data-cf-beacon]')) return;
    const s = document.createElement("script");
    s.defer = true;
    s.src = "https://static.cloudflareinsights.com/beacon.min.js";
    s.setAttribute("data-cf-beacon", JSON.stringify({ token: SITE.cfAnalyticsToken }));
    document.head.appendChild(s);
  }, []);

  function navigate(targetPath: string, hash?: string) {
    const clean = normalizePath(targetPath);
    setResults(null);
    if (clean !== path) {
      window.history.pushState({}, "", hash ? `${clean}${hash}` : clean);
      setPath(clean);
    }
    if (hash) {
      const id = hash.replace(/^#/, "");
      // Wait a tick so sections remount when leaving Results or another route.
      window.setTimeout(() => {
        document.getElementById(id)?.scrollIntoView({ behavior: "smooth" });
      }, 40);
    } else {
      window.scrollTo({ top: 0, behavior: "instant" });
    }
  }

  function pickLine(line: string) {
    trackEvent("partner_clicked", line);
    setPrefs((p) => ({ ...p, cruiseLine: line }));
    setChatSeed(`I'd like to sail with ${line}. `);
    navigate("/", "#find");
  }

  function pickDestinationFilter(dest: string) {
    trackEvent("destination_opened", dest);
    setPrefs((p) => ({ ...p, destination: dest }));
    setChatSeed(`I'd like a cruise in ${dest}. `);
    navigate("/", "#find");
  }

  function pickService(service: TripType) {
    trackEvent("service_clicked", service);
    setTripType(service);
    setCallMode(false);
    navigate("/", "#contact");
  }

  function requestCall() {
    trackEvent("call_cta_clicked", path);
    if (SITE.bookingCallUrl) {
      window.open(SITE.bookingCallUrl, "_blank", "noopener,noreferrer");
      return;
    }
    setCallMode(true);
    const id = "contact";
    window.setTimeout(() => {
      document.getElementById(id)?.scrollIntoView({ behavior: "smooth" });
    }, 20);
  }

  function launchSearch(nextPrefs: Preferences) {
    setPrefs(nextPrefs);
    setResults(nextPrefs);
  }

  const contact = (
    <Contact
      callMode={callMode}
      setCallMode={setCallMode}
      tripType={tripType}
      setTripType={setTripType}
    />
  );

  if (path === "/admin" || path.startsWith("/admin/")) {
    return <AdminApp />;
  }

  return (
    <>
      <Header onNavigate={navigate} currentPath={path} />
      <main>
        {path === "/privacy" ? (
          <PrivacyPage />
        ) : path === "/terms" ? (
          <TermsPage />
        ) : results ? (
          <Results prefs={results} onBack={() => setResults(null)} />
        ) : landingPage ? (
          <>
            <LandingPage
              page={landingPage}
              onNavigate={(slug) => navigate(slug)}
              onRunSearch={launchSearch}
            />
            {contact}
          </>
        ) : (
          <>
            <CruiseFinder
              prefs={prefs}
              setPrefs={setPrefs}
              chatSeed={chatSeed}
              onResults={launchSearch}
              onRequestCall={requestCall}
            />
            <PartnerStrip onPickLine={pickLine} />
            <Services onPick={pickService} />
            <WhyMe onRequestCall={requestCall} />
            <HowItWorks />
            <Specialties onNavigate={navigate} />
            <FeaturedDeals />
            <Destinations
              onNavigate={(slug) => {
                trackEvent("destination_opened", slug);
                navigate(slug);
              }}
              onFilter={pickDestinationFilter}
            />
            <LeadMagnet />
            <FaqSection />
            {contact}
          </>
        )}
      </main>
      <Footer onNavigate={navigate} />
    </>
  );
}

export function Header({
  onNavigate,
  currentPath = "/",
}: {
  onNavigate?: (path: string, hash?: string) => void;
  currentPath?: string;
}) {
  const [menuOpen, setMenuOpen] = useState(false);

  function go(targetPath: string, hash?: string) {
    setMenuOpen(false);
    if (onNavigate) {
      onNavigate(targetPath, hash);
      return;
    }
    window.location.href = hash ? `${targetPath}${hash}` : targetPath;
  }

  return (
    <header className="site-header">
      <div className="wrap site-header__inner">
        <a
          href="/#top"
          className="brand"
          aria-label="Atlas Odyssey home"
          onClick={(e) => {
            e.preventDefault();
            go("/");
          }}
        >
          <img src="/logo-mark.png" alt="" width="44" height="37" />
          <span className="brand__name">
            Atlas <span>Odyssey</span>
          </span>
        </a>

        <nav className="nav" aria-label="Main">
          <a
            href="/#find"
            onClick={(e) => {
              e.preventDefault();
              go("/", "#find");
            }}
          >
            Find a cruise
          </a>
          <a
            href="/#destinations"
            onClick={(e) => {
              e.preventDefault();
              go("/", "#destinations");
            }}
          >
            Destinations
          </a>
          <a
            href="/#services"
            onClick={(e) => {
              e.preventDefault();
              go("/", "#services");
            }}
          >
            Resorts &amp; trips
          </a>
          <a
            href="/#why"
            onClick={(e) => {
              e.preventDefault();
              go("/", "#why");
            }}
          >
            Why me
          </a>
          <a
            href="/#faq"
            onClick={(e) => {
              e.preventDefault();
              go("/", "#faq");
            }}
          >
            FAQ
          </a>
          <a
            href="/#contact"
            className="nav__cta"
            onClick={(e) => {
              e.preventDefault();
              go(currentPath === "/privacy" || currentPath === "/terms" ? "/" : currentPath, "#contact");
            }}
          >
            Get free help
          </a>
          <button
            type="button"
            className="nav__toggle"
            aria-expanded={menuOpen}
            aria-controls="mobile-nav"
            aria-label={menuOpen ? "Close menu" : "Open menu"}
            onClick={() => setMenuOpen((v) => !v)}
          >
            <span />
            <span />
          </button>
        </nav>
      </div>

      {menuOpen && (
        <div className="mobile-nav" id="mobile-nav">
          <div className="wrap mobile-nav__inner">
            <a href="/#find" onClick={(e) => { e.preventDefault(); go("/", "#find"); }}>
              Find a cruise
            </a>
            <a href="/#services" onClick={(e) => { e.preventDefault(); go("/", "#services"); }}>
              All-inclusive resorts &amp; trip planning
            </a>
            <a href="/#why" onClick={(e) => { e.preventDefault(); go("/", "#why"); }}>
              Why book with me ($0 fee)
            </a>
            <a href="/#deals" onClick={(e) => { e.preventDefault(); go("/", "#deals"); }}>
              Featured sailings
            </a>
            <a href="/#faq" onClick={(e) => { e.preventDefault(); go("/", "#faq"); }}>
              FAQ
            </a>
            <p className="mobile-nav__label">Cruise guides</p>
            <div className="mobile-nav__guides">
              {LANDING_PAGES.map((lp) => (
                <a
                  key={lp.slug}
                  href={lp.slug}
                  onClick={(e) => {
                    e.preventDefault();
                    go(lp.slug);
                  }}
                >
                  {lp.navLabel}
                </a>
              ))}
            </div>
          </div>
        </div>
      )}
    </header>
  );
}

function PartnerStrip({ onPickLine }: { onPickLine: (line: string) => void }) {
  return (
    <section className="partners" aria-label="Cruise lines I book">
      <div className="wrap">
        <p className="partners__label">Booking across major ocean &amp; river cruise lines — click any line to start with it</p>
        <ul className="partners__list">
          {PARTNER_LINES.map((line) => (
            <li key={line.name}>
              <button
                type="button"
                className="partners__btn"
                onClick={() => onPickLine(line.name)}
                title={line.style}
              >
                {line.name}
              </button>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

function CruiseFinder({
  prefs,
  setPrefs,
  chatSeed,
  onResults,
  onRequestCall,
}: {
  prefs: Preferences;
  setPrefs: React.Dispatch<React.SetStateAction<Preferences>>;
  chatSeed: string;
  onResults: (prefs: Preferences) => void;
  onRequestCall: () => void;
}) {
  const months = upcomingMonths();
  const [mode, setMode] = useState<"chat" | "form">("chat");

  const set = (key: keyof Preferences) => (e: { target: { value: string } }) =>
    setPrefs((p) => ({ ...p, [key]: e.target.value }));

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    onResults(prefs);
  }

  return (
    <section className="chat-hero" id="find" aria-labelledby="find-title">
      {/* Only a backdrop for the top of the page, so results below it stay easy to read. */}
      <div className="chat-hero__band">
        <img
          className="chat-hero__img"
          src="/images/hero-cruise-ship.webp"
          alt=""
          width="1360"
          height="768"
          fetchPriority="high"
        />
      </div>
      <div className="wrap chat-hero__wrap">
        <div className="chat-hero__head">
          <p className="eyebrow eyebrow--gold">AI cruise finder · $0 booking fee</p>
          <h1 id="find-title">Describe your perfect cruise.</h1>
          <p className="chat-hero__lede">
            Our AI finds real sailings that fit. Then I check the price and book it with you.
          </p>
        </div>

        {/* Hidden rather than removed, so switching to the form and back keeps the conversation. */}
        <div hidden={mode !== "chat"}>
          <CruiseChat seed={chatSeed} onUseFilters={() => setMode("form")} />
        </div>

        <form
          className="card finder"
          onSubmit={onSubmit}
          noValidate={false}
          hidden={mode !== "form"}
        >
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
              <span>Optional. Your answers decide which cruise line and ship I suggest.</span>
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
              <button type="button" className="text-link" onClick={() => setMode("chat")}>
                ← Describe it in your own words instead
              </button>
              <br />
              $0 booking fee.
            </p>
            <button className="btn btn--navy" type="submit">
              Find my cruise
            </button>
          </div>
        </form>

        <p className="chat-hero__trust">
          Same price as booking direct · No email needed to search ·{" "}
          <button type="button" className="text-link" onClick={onRequestCall}>
            Request a free 15-min call
          </button>
          <br />
          I also do <a href="#services">all-inclusive resorts and full trip planning</a>.
        </p>
      </div>
    </section>
  );
}

function Services({ onPick }: { onPick: (service: TripType) => void }) {
  return (
    <section className="section section--tint" id="services" aria-labelledby="services-title">
      <div className="wrap">
        <div className="section__head">
          <p className="eyebrow">More than cruises</p>
          <h2 id="services-title">Resorts and full trips, planned for you.</h2>
          <p className="section__lede">
            Not every vacation needs a ship. Send me the basics and I'll take it from there
            personally.
          </p>
        </div>
        <div className="specialty-grid specialty-grid--two">
          {SERVICES.map((s) => (
            <a
              key={s.tripType}
              className="card specialty-card"
              href="#contact"
              onClick={(e) => {
                e.preventDefault();
                onPick(s.tripType);
              }}
            >
              <p className="eyebrow">{s.eyebrow}</p>
              <h3>{s.title}</h3>
              <p>{s.text}</p>
              <span className="specialty-card__cta">{s.cta}</span>
            </a>
          ))}
        </div>
      </div>
    </section>
  );
}

function WhyMe({ onRequestCall }: { onRequestCall: () => void }) {
  const pillars = [
    {
      title: "Same price · $0 planning fee",
      text: "Advisor commission is already built into every cruise fare, whether you book direct or with me. You never pay extra for personal service.",
    },
    {
      title: "Smarter ship & cabin picks",
      text: "Not all cabins or cruise lines feel the same. I steer you away from noisy decks, awkward itineraries, and mismatched ships.",
    },
    {
      title: "Rate & perk watching",
      text: "I check resident, military, and past-guest fares, ask about onboard credit promos, and re-check pricing before your final payment.",
    },
    {
      title: "One real person, start to finish",
      text: "No call-center holds. I help compare dining, transfers, hotels, and travel insurance—and I'm in your corner if plans change.",
    },
  ];

  return (
    <section className="section" id="why" aria-labelledby="why-title">
      <div className="wrap">
        <div className="why-grid">
          <div>
            <div className="section__head">
              <p className="eyebrow">Why book with me</p>
              <h2 id="why-title">Better than booking alone. Same price as direct.</h2>
              <p className="section__lede">
                Most travelers assume using a cruise advisor costs extra. It doesn't—you keep your
                cruise-line loyalty points, promos, and direct reservation, plus someone looking out
                for you.
              </p>
            </div>
            <ul className="pillars">
              {pillars.map((p) => (
                <li key={p.title} className="pillar">
                  <h3>{p.title}</h3>
                  <p>{p.text}</p>
                </li>
              ))}
            </ul>
          </div>

          <aside className="card advisor-card" aria-label="Meet your advisor">
            {SITE.advisorPhoto && (
              <img
                className="advisor-card__photo"
                src={SITE.advisorPhoto}
                alt={SITE.advisorName || "Your Atlas Odyssey cruise advisor"}
                width="160"
                height="160"
                loading="lazy"
              />
            )}
            <p className="eyebrow">Independent cruise advisor</p>
            <h3>{SITE.advisorName ? `Meet ${SITE.advisorName}` : "Your personal point of contact"}</h3>
            <p>
              {SITE.advisorBio ||
                "Atlas Odyssey is run independently with one goal: making cruise planning calm, honest, and personal. Whether it's your very first voyage or a 10-cabin family reunion, I review every single inquiry by hand—no algorithms pushing you to check out."}
            </p>
            <div className="advisor-transfer">
              <strong>Already booked directly?</strong>
              <p>
                Most cruise lines let you transfer an unpaid direct booking within 30–60 days—same
                cabin, same fare, plus free price-drop watching and personal help.
              </p>
            </div>
            <button type="button" className="btn btn--navy" onClick={onRequestCall}>
              Request a free 15-min call
            </button>
          </aside>
        </div>

        {TESTIMONIALS.length > 0 && (
          <div className="testimonials">
            {TESTIMONIALS.map((t) => (
              <blockquote key={t.author} className="card quote-card">
                <p>“{t.quote}”</p>
                <footer>
                  <strong>{t.author}</strong> · <span>{t.trip}</span>
                </footer>
              </blockquote>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}

function HowItWorks() {
  const steps = [
    {
      title: "Tell the AI what you want",
      text: "Describe your perfect cruise in the chat. It asks about anything missing, then shows you real sailings that fit.",
    },
    {
      title: "I compare options by hand",
      text: "I check live availability, cabin locations, eligible discounts, and all-in costs—then send you clear picks with zero pressure.",
    },
    {
      title: "I book it & watch over it",
      text: "Once you approve, I book directly with the cruise line and stay available for price checks, add-ons, and questions until you're home.",
    },
  ];
  return (
    <section className="section section--tint" id="how" aria-labelledby="how-title">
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

function Specialties({ onNavigate }: { onNavigate: (path: string, hash?: string) => void }) {
  return (
    <section className="section" id="trips" aria-labelledby="trips-title">
      <div className="wrap">
        <div className="section__head">
          <p className="eyebrow">Who I help</p>
          <h2 id="trips-title">From quick first sailings to full family reunions.</h2>
        </div>
        <div className="specialty-grid">
          {SPECIALTIES.map((s) => (
            <a
              key={s.title}
              className="card specialty-card"
              href={"href" in s ? s.href : s.hash}
              onClick={(e) => {
                e.preventDefault();
                if ("href" in s) {
                  onNavigate(s.href);
                } else {
                  onNavigate("/", s.hash);
                }
              }}
            >
              <p className="eyebrow">{s.eyebrow}</p>
              <h3>{s.title}</h3>
              <p>{s.text}</p>
              <span className="specialty-card__cta">{s.cta}</span>
            </a>
          ))}
        </div>
      </div>
    </section>
  );
}

function FeaturedDeals() {
  return (
    <section className="section section--tint" id="deals" aria-labelledby="deals-title">
      <div className="wrap">
        <div className="section__head">
          <p className="eyebrow">Featured sailings</p>
          <h2 id="deals-title">Hand-picked voyages worth a closer look</h2>
          <p className="section__lede">
            Ask me to pull current dates, cabin availability, and promos on any sailing below—$0
            planning fee.
          </p>
        </div>
        <div className="deals-grid">
          {FEATURED_DEALS.map((deal) => (
            <DealCard key={deal.id} deal={deal} />
          ))}
        </div>
      </div>
    </section>
  );
}

function DealCard({ deal }: { deal: FeaturedDeal }) {
  const [open, setOpen] = useState(false);
  const [status, setStatus] = useState<SubmitState>({ state: "idle" });

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    setStatus({ state: "sending" });
    const cabin = String(form.get("cabin") ?? "");
    const note = String(form.get("notes") ?? "");
    setStatus(
      await sendInquiry({
        kind: "search",
        name: String(form.get("name") ?? ""),
        email: String(form.get("email") ?? ""),
        phone: String(form.get("phone") ?? ""),
        website: String(form.get("website") ?? ""),
        message:
          `Featured sailing inquiry: ${deal.title} (${deal.cruiseLine}, ${deal.ship}, ` +
          `${deal.nights} nights, departs ${deal.departs}, from ${money(deal.from)} pp)` +
          (cabin && cabin !== "No preference" ? `\nCabin preference: ${cabin}` : "") +
          (note ? `\n\n${note}` : ""),
        preferences: {
          destination: deal.destination,
          cruiseLine: deal.cruiseLine,
          length: deal.nights <= 5 ? LENGTHS[0] : deal.nights <= 9 ? LENGTHS[1] : LENGTHS[2],
          guests: "2",
        },
      }),
    );
  }

  return (
    <article className="card deal-card">
      <div className="deal-card__media">
        <img src={deal.image} alt={deal.alt} width="1360" height="768" loading="lazy" />
        <span className="deal-card__tag">{deal.tag}</span>
      </div>
      <div className="deal-card__body">
        <p className="result__line">
          {deal.cruiseLine} · {deal.ship}
        </p>
        <h3>{deal.title}</h3>
        <p className="result__meta">
          {deal.nights} nights · departs {deal.departs} · {deal.window}
        </p>
        <p className="deal-card__ports">{deal.ports.join(" → ")}</p>
        <p className="deal-card__perk">{deal.perkNote}</p>
        <div className="deal-card__foot">
          <div>
            <span className="result__from">from </span>
            <strong className="deal-card__price">{money(deal.from)}</strong>
            <span className="result__pp"> pp</span>
          </div>
          {!open && status.state !== "sent" && (
            <button
              type="button"
              className="btn btn--navy btn--sm"
              onClick={() => {
                setOpen(true);
                trackEvent("deal_opened", deal.title);
              }}
            >
              Check dates &amp; perks
            </button>
          )}
        </div>

        {status.state === "sent" ? (
          <div className="deal-card__thanks" role="status">
            <strong>Got it!</strong> I'll email live dates and promos for this sailing shortly.
          </div>
        ) : (
          open && (
            <form className="deal-card__form" onSubmit={onSubmit}>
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
                  <span>Phone (optional)</span>
                  <input name="phone" type="tel" autoComplete="tel" />
                </label>
                <label className="field">
                  <span>Cabin</span>
                  <select name="cabin" defaultValue="No preference">
                    {CABIN_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="field field--wide">
                  <span>Preferred month or notes (optional)</span>
                  <input name="notes" placeholder="e.g., June 2027, 2 adults" />
                </label>
              </div>
              <Honeypot />
              <div className="deal-card__submit">
                <button
                  type="submit"
                  className="btn btn--navy btn--sm"
                  disabled={status.state === "sending"}
                >
                  {status.state === "sending" ? "Sending…" : "Ask about this sailing"}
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
      </div>
    </article>
  );
}

function Destinations({
  onNavigate,
  onFilter,
}: {
  onNavigate: (slug: string) => void;
  onFilter: (dest: string) => void;
}) {
  return (
    <section className="section" id="destinations" aria-labelledby="dest-title">
      <div className="wrap">
        <div className="section__head">
          <p className="eyebrow">Destination &amp; planning guides</p>
          <h2 id="dest-title">Where will you sail next?</h2>
          <p className="section__lede">
            Explore planning tips, sample itineraries, and FAQs for our most-requested voyages.
          </p>
        </div>
        <div className="destinations">
          {FEATURED_DESTINATIONS.map((d) => (
            <button
              key={d.name}
              className="dest"
              type="button"
              onClick={() => {
                if ("href" in d) onNavigate(d.href);
                else onFilter(d.destination);
              }}
            >
              <img
                className="dest__img"
                src={d.image}
                alt={d.alt}
                width="1360"
                height="768"
                loading="lazy"
              />
              <span className="dest__name">{d.name}</span>
              <span className="dest__blurb">{d.blurb}</span>
              <span className="dest__link">
                {"href" in d ? `Explore ${d.name} guide →` : `Search ${d.name} cruises →`}
              </span>
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}

function LeadMagnet() {
  const [status, setStatus] = useState<SubmitState>({ state: "idle" });

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    setStatus({ state: "sending" });
    const res = await sendSubscription({
      email: String(form.get("email") ?? ""),
      name: String(form.get("name") ?? ""),
      interest: String(form.get("interest") ?? ""),
      travelWindow: String(form.get("travelWindow") ?? ""),
      source: "checklist_band",
      website: String(form.get("website") ?? ""),
    });
    setStatus(res);
    if (res.state === "sent") trackEvent("guide_unlocked", String(form.get("interest") ?? "any"));
  }

  return (
    <section className="beach" id="guide" aria-labelledby="beach-title">
      <img
        className="beach__img"
        src="/images/beach-cove.webp"
        alt="Aerial view of a turquoise tropical cove with a cruise ship anchored offshore"
        width="1360"
        height="768"
        loading="lazy"
      />
      <div className="wrap beach__inner">
        <div className="magnet">
          <div className="magnet__intro">
            <p className="eyebrow eyebrow--gold">Not ready to book yet?</p>
            <h2 id="beach-title">Free First-Time Cruiser Checklist &amp; Deal Alerts</h2>
            <p>
              Still browsing? Unlock my 7-point cabin &amp; embarkation checklist instantly—and get
              occasional emails when standout Wave Season, kids-sail-free, or price-drop deals open
              up. Zero spam, unsubscribe anytime.
            </p>
          </div>

          {status.state === "sent" ? (
            <div className="card magnet__unlocked" role="status">
              <p className="eyebrow">Unlocked — saved for your next trip</p>
              <h3>7-Point Smart Cruiser Checklist</h3>
              <ol className="checklist">
                {CRUISER_CHECKLIST.map((item) => (
                  <li key={item.title}>
                    <strong>{item.title}:</strong> {item.text}
                  </li>
                ))}
              </ol>
            </div>
          ) : (
            <form className="card magnet__form" onSubmit={onSubmit}>
              <div className="grid grid--2">
                <Field label="First name (optional)" name="name" autoComplete="given-name" />
                <Field label="Email" name="email" type="email" autoComplete="email" required />
                <label className="field">
                  <span>Region you're eyeing</span>
                  <select name="interest" defaultValue="">
                    <option value="">Open to ideas</option>
                    {DESTINATIONS.map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="field">
                  <span>Rough timing</span>
                  <select name="travelWindow" defaultValue="Just browsing">
                    <option>Next 6 months</option>
                    <option>6 to 12 months</option>
                    <option>Next year+</option>
                    <option>Just browsing</option>
                  </select>
                </label>
              </div>
              <Honeypot />
              <div className="form__footer">
                <p className="form__note">Reveals instantly right here on screen.</p>
                <button
                  type="submit"
                  className="btn btn--gold"
                  disabled={status.state === "sending"}
                >
                  {status.state === "sending" ? "Unlocking…" : "Unlock checklist & deals"}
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
      </div>
    </section>
  );
}

function FaqSection() {
  return (
    <section className="section" id="faq" aria-labelledby="faq-title">
      <div className="wrap faq-wrap">
        <div className="section__head">
          <p className="eyebrow">Frequently asked questions</p>
          <h2 id="faq-title">Straight answers before you sail.</h2>
        </div>
        <div className="faq">
          {HOME_FAQS.map((item) => (
            <details key={item.q} className="faq__item">
              <summary>{item.q}</summary>
              <p>{item.a}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}

function Contact({
  callMode,
  setCallMode,
  tripType,
  setTripType,
}: {
  callMode: boolean;
  setCallMode: React.Dispatch<React.SetStateAction<boolean>>;
  tripType: TripType;
  setTripType: (tripType: TripType) => void;
}) {
  const [status, setStatus] = useState<SubmitState>({ state: "idle" });

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    setStatus({ state: "sending" });
    const rawMsg = String(form.get("message") ?? "");
    const bestTime = String(form.get("bestTime") ?? "");
    setStatus(
      await sendInquiry({
        kind: callMode ? "call" : "help",
        tripType,
        name: String(form.get("name") ?? ""),
        email: String(form.get("email") ?? ""),
        phone: String(form.get("phone") ?? ""),
        contactPreference: callMode
          ? "Phone call"
          : String(form.get("contactPreference") ?? ""),
        message: callMode
          ? `15-minute discovery call requested${bestTime ? `\nBest time: ${bestTime}` : ""}${rawMsg ? `\n\n${rawMsg}` : ""}`
          : rawMsg,
        website: String(form.get("website") ?? ""),
      }),
    );
  }

  return (
    <section className="section section--navy" id="contact" aria-labelledby="contact-title">
      <div className="wrap contact">
        <div className="contact__intro">
          <p className="eyebrow eyebrow--gold">Personal help · $0 fee on cruises</p>
          <h2 id="contact-title">
            {callMode ? "Request a free 15-minute call." : "Rather talk it through?"}
          </h2>
          <p>
            {callMode
              ? "Share a quick note about your trip and the best times to reach you. I'll confirm a 15-minute call slot—no sales pressure, ever."
              : "Dreaming of a cruise, an all-inclusive resort, or a whole trip planned for you? Not sure where to start, celebrating something special, or wondering if you can transfer a booking you already made? Tell me a little about it and I'll reply personally."}
          </p>
          <div className="contact__cta-wrap">
            {SITE.bookingCallUrl ? (
              <a
                className="btn btn--gold"
                href={SITE.bookingCallUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => trackEvent("call_cta_clicked", "contact_external")}
              >
                Book a free 15-min call
              </a>
            ) : (
              <button
                type="button"
                className={callMode ? "btn btn--ghost" : "btn btn--gold"}
                onClick={() => {
                  setCallMode((v) => !v);
                  if (!callMode) trackEvent("call_cta_clicked", "contact_toggle");
                }}
              >
                {callMode ? "Switch back to message form" : "Prefer a quick 15-min phone call?"}
              </button>
            )}
          </div>
        </div>

        {status.state === "sent" ? (
          <Thanks
            title={
              callMode
                ? "Call request received. Talk soon!"
                : "Thanks, I've got your message."
            }
            text="I'll be in touch soon, usually within one business day."
            onReset={() => setStatus({ state: "idle" })}
          />
        ) : (
          <form className="card" onSubmit={onSubmit}>
            <div className="grid grid--2">
              <label className="field field--wide">
                <span>What are you planning?</span>
                <select
                  name="tripType"
                  value={tripType}
                  onChange={(e) => setTripType(e.target.value as TripType)}
                >
                  {TRIP_TYPES.map((t) => (
                    <option key={t}>{t}</option>
                  ))}
                </select>
              </label>
              <Field label="Your name" name="name" autoComplete="name" required />
              <Field label="Email" name="email" type="email" autoComplete="email" required />
              <Field
                label={callMode ? "Phone number" : "Phone (optional)"}
                name="phone"
                type="tel"
                autoComplete="tel"
                required={callMode}
              />
              {callMode ? (
                <label className="field">
                  <span>Best time for a call</span>
                  <select name="bestTime" defaultValue="Weekday evening">
                    <option>Weekday morning</option>
                    <option>Weekday afternoon</option>
                    <option>Weekday evening</option>
                    <option>Weekend</option>
                  </select>
                </label>
              ) : (
                <label className="field">
                  <span>Best way to reach you</span>
                  <select name="contactPreference" defaultValue="Email">
                    <option>Email</option>
                    <option>Phone call</option>
                    <option>Text message</option>
                  </select>
                </label>
              )}
              <label className="field field--wide">
                <span>{callMode ? "Anything you'd like to cover? (optional)" : "How can I help?"}</span>
                <textarea
                  name="message"
                  rows={4}
                  required={!callMode}
                  placeholder={
                    callMode
                      ? "Destination ideas, dates, number of guests, or questions about transferring an existing booking…"
                      : MESSAGE_HINTS[tripType]
                  }
                />
              </label>
            </div>
            <Honeypot />
            <div className="form__footer">
              <p className="form__note">{tripType === "Cruise" ? "$0 booking fee. " : ""}Always human. Nothing is booked without
                your approval.</p>
              <button
                className="btn btn--navy"
                type="submit"
                disabled={status.state === "sending"}
              >
                {status.state === "sending"
                  ? "Sending…"
                  : callMode
                    ? "Request 15-min call"
                    : "Send message"}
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

export function Footer({
  onNavigate,
}: {
  onNavigate?: (path: string, hash?: string) => void;
}) {
  function go(targetPath: string) {
    if (onNavigate) {
      onNavigate(targetPath);
      return;
    }
    window.location.href = targetPath;
  }

  return (
    <footer className="site-footer">
      <div className="wrap site-footer__grid">
        <div className="site-footer__brand">
          <img src="/logo.png" alt="Atlas Odyssey" width="96" height="123" />
          <div className="site-footer__text">
            <p>
              <strong>Cruises, all-inclusive resorts &amp; full trip planning.</strong>
            </p>
            <p>Personally booked. Cruises cost the same as booking direct, with a $0 booking fee.</p>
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
          </div>
        </div>

        <nav className="site-footer__col" aria-label="Cruise guides">
          <h3>Cruise guides</h3>
          {LANDING_PAGES.map((lp) => (
            <a
              key={lp.slug}
              href={lp.slug}
              onClick={(e) => {
                e.preventDefault();
                go(lp.slug);
              }}
            >
              {lp.navLabel}
            </a>
          ))}
        </nav>

        <nav className="site-footer__col" aria-label="Legal & quick links">
          <h3>Quick links</h3>
          <a href="/#find" onClick={(e) => { e.preventDefault(); if (onNavigate) onNavigate("/", "#find"); else window.location.href = "/#find"; }}>
            Find a cruise with AI
          </a>
          <a href="/#guide" onClick={(e) => { e.preventDefault(); if (onNavigate) onNavigate("/", "#guide"); else window.location.href = "/#guide"; }}>
            Free cruiser checklist
          </a>
          <a href="/#faq" onClick={(e) => { e.preventDefault(); if (onNavigate) onNavigate("/", "#faq"); else window.location.href = "/#faq"; }}>
            FAQ
          </a>
          <a href="/privacy" onClick={(e) => { e.preventDefault(); go("/privacy"); }}>
            Privacy policy
          </a>
          <a href="/terms" onClick={(e) => { e.preventDefault(); go("/terms"); }}>
            Booking terms
          </a>
        </nav>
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
