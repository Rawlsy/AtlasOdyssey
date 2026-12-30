import { useEffect } from "react";
import { SITE } from "./site";

function useTitle(title: string, path: string) {
  useEffect(() => {
    document.title = `${title} · ${SITE.name}`;
    // index.html points the canonical address at the homepage; correct it for this page.
    document.querySelector('link[rel="canonical"]')?.setAttribute("href", `${SITE.url}${path}`);
    window.scrollTo(0, 0);
  }, [title, path]);
}

function ContactLine() {
  return (
    <p>
      Questions? Use the <a href="/#contact">contact form</a>
      {SITE.email && (
        <>
          , email <a href={`mailto:${SITE.email}`}>{SITE.email}</a>
        </>
      )}
      {SITE.phone && (
        <>
          , or call <a href={`tel:${SITE.phone.replace(/[^\d+]/g, "")}`}>{SITE.phone}</a>
        </>
      )}
      .
    </p>
  );
}

export function PrivacyPage() {
  useTitle("Privacy policy", "/privacy");
  return (
    <article className="legal wrap">
      <p className="eyebrow">Legal</p>
      <h1>Privacy policy</h1>
      <p className="legal__updated">Last updated {SITE.updated}</p>

      <p>
        {SITE.legalName} ("we", "us") runs this website to help travelers find and book
        cruises, resort stays and other trips. This policy explains what we collect, why, and the choices you have.
      </p>

      <h2>What we collect</h2>
      <ul>
        <li>
          <strong>Details you send us:</strong> your name, email address, phone number (if
          you give it), cabin preference, how you'd like to be contacted, and your message.
        </li>
        <li>
          <strong>Trip preferences:</strong> type of trip, destination, travel dates,
          length, number of guests, budget, travel style, and preferred cruise line.
        </li>
        <li>
          <strong>Cruise finder chat:</strong> what you type is used to answer you and to
          search for sailings. We don't keep the conversation unless you send us a request
          from it, in which case your messages are included with the request.
        </li>
        <li>
          <strong>Checklist &amp; deal-alert signups (optional):</strong> if you subscribe
          to our free first-time cruiser checklist or occasional cruise deal alerts, we store
          your email address and any optional travel interest or window you share.
        </li>
        <li>
          <strong>Technical &amp; aggregate usage data:</strong> our hosting provider keeps
          basic server logs, such as IP address (hashed for search rate-limiting), browser
          type, and pages requested. We also log anonymous, cookie-free interaction counts
          (like how many chats were started) without storing personal information.
        </li>
      </ul>
      <p>We don't use advertising cookies, and we don't sell your information.</p>

      <h2>How we use it</h2>
      <ul>
        <li>To answer your questions, confirm live fares, and send you cruise options.</li>
        <li>
          To send optional cruise checklists or seasonal deal alerts when you ask for them
          (reply or contact us anytime to opt out).
        </li>
        <li>To make bookings you approve, with the cruise line or travel supplier.</li>
        <li>To keep records the law requires and to protect the site from abuse.</li>
      </ul>

      <h2>Who we share it with</h2>
      <ul>
        <li>
          <strong>Cruise lines and travel suppliers,</strong> only when you ask us to quote
          or book a trip, and only what they need to do it.
        </li>
        <li>
          <strong>Service providers</strong> that run the site for us: Cloudflare (hosting,
          email delivery, data storage, and a check that visitors to the chat and live search
          are people, which looks at technical signals from your browser) and Google (the cruise finder chat sends
          your messages, and the live cruise search sends your search preferences, to Google's
          Gemini service; the contact details you enter in our forms are never sent to it; the
          site's fonts also load from Google).
        </li>
        <li>Authorities, when the law requires it.</li>
      </ul>

      <h2>How long we keep it</h2>
      <p>
        We keep inquiries and subscriber signups only as long as we need them to help you,
        send updates you requested, and meet legal and accounting requirements, then delete
        them.
      </p>

      <h2>Your choices</h2>
      <p>
        You can ask to see, correct, unsubscribe from, or delete the information we hold
        about you. Contact us and we'll respond within 30 days. Depending on where you live,
        such as California or the EU, you may have additional rights under local law.
      </p>

      <h2>Children</h2>
      <p>
        This site isn't meant for children under 13, and we don't knowingly collect their
        information.
      </p>

      <h2>Changes</h2>
      <p>If we change this policy, we'll update the date at the top of this page.</p>

      <h2>Contact</h2>
      <ContactLine />
    </article>
  );
}

export function TermsPage() {
  useTitle("Booking terms", "/terms");
  return (
    <article className="legal wrap">
      <p className="eyebrow">Legal</p>
      <h1>Booking terms</h1>
      <p className="legal__updated">Last updated {SITE.updated}</p>

      <p>
        {SITE.legalName} is an independent travel advisor. These terms explain how we work
        with you when you ask us to find, plan or book a cruise, resort stay or other trip.
      </p>

      <h2>Our role &amp; fees</h2>
      <p>
        We act as your agent in arranging travel with cruise lines and other suppliers. We
        don't operate ships, flights or hotels. Your contract for travel is with the
        supplier, and their terms and conditions apply to your trip. We charge $0 client
        booking or planning fee for cruise reservations; we are compensated by supplier
        commissions.
      </p>

      <h2>Search results and prices</h2>
      <p>
        Sailings and prices shown on this site are suggestions gathered from public sources.
        They can change or sell out at any time and aren't confirmed until we quote them to
        you directly.
      </p>

      <h2>Booking</h2>
      <p>
        Nothing is booked without your approval. Before we book, we'll confirm the sailing and
        cabin, or the resort, room and other trip details, along with the price and the supplier's deposit, payment and cancellation rules with you.
      </p>

      <h2>Payments, changes and cancellations</h2>
      <p>
        Deposits, final payment dates, change fees and cancellation penalties are set by the
        cruise line, resort or other supplier. We'll tell you what they are before you book. Refunds
        follow the supplier's policy.
      </p>

      <h2>Travel documents and insurance</h2>
      <p>
        You're responsible for having valid passports, visas and health documents for every
        port and country you visit. We strongly recommend travel insurance and can help you find a policy.
      </p>

      <h2>Limits of our responsibility</h2>
      <p>
        We aren't responsible for the acts or omissions of suppliers, including schedule
        changes, cancellations or service problems, or for events outside our control such
        as weather.
      </p>

      <h2>Contact</h2>
      <ContactLine />
    </article>
  );
}
