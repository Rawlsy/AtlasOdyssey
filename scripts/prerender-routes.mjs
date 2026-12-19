// Post-build script: emits static HTML shells with route-specific title, meta description,
// canonical URL, Open Graph image, JSON-LD, and <noscript> copy for each SEO landing page
// and legal route. Zero Worker runtime cost.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const SITE_URL = "https://atlasodysseytravels.com";
const DEFAULT_OG_IMAGE = `${SITE_URL}/og-share.jpg`;
const TODAY = "2026-12-19";

const ROUTES = [
  {
    slug: "/alaska-cruises",
    title: "Alaska Cruise Advisor · Glacier Bay & Inside Passage ($0 Fee) | Atlas Odyssey",
    description:
      "Plan your Alaska cruise with a personal advisor at $0 booking fee. Compare Inside Passage, Glacier Bay, and Denali cruisetours from Seattle or Vancouver.",
    h1: "Alaska cruises, matched to your pace.",
    summary:
      "Glacier Bay permits, Seattle vs. Vancouver embarkation, and starboard vs. port balcony advice—booked at the direct cruise-line fare with $0 planning fee.",
    ogImage: `${SITE_URL}/images/alaska.webp`,
    faqs: [
      {
        q: "Is a balcony cabin worth it in Alaska?",
        a: "For most travelers, yes—watching whales, waterfalls, and calving glaciers quietly from your own balcony is a highlight you won't regret.",
      },
      {
        q: "Which side of the ship is best for Alaska?",
        a: "On roundtrip Inside Passage voyages, both sides see great scenery. On one-way northbound trips, starboard often faces the mainland; southbound, port side does.",
      },
      {
        q: "Do you need a passport for an Alaska cruise?",
        a: "A passport is strongly recommended—and required for Vancouver departures or emergency flights home from Canada.",
      },
    ],
  },
  {
    slug: "/caribbean-cruises",
    title: "Caribbean Cruise Advisor · Best Ships & Islands ($0 Fee) | Atlas Odyssey",
    description:
      "Find the right Caribbean cruise ship, departure port, and island route with $0 advisor fee. Same price as booking direct, with personal help picking cabins.",
    h1: "Caribbean cruises, beyond the guesswork.",
    summary:
      "Compare Eastern, Western, and Southern Caribbean routes, family ships, private islands, and connecting cabins at $0 planning fee.",
    ogImage: `${SITE_URL}/images/caribbean.webp`,
    faqs: [
      {
        q: "Which Caribbean departure port is easiest?",
        a: "Fort Lauderdale (Port Everglades) is roughly 15 minutes from FLL airport, making embarkation day fast and affordable.",
      },
      {
        q: "Are private island stops included in the fare?",
        a: "Yes—beach chairs, lunch, and swimming at places like CocoCay, Castaway Cay, Half Moon Cay, and Ocean Cay are included.",
      },
      {
        q: "How far ahead should I book holiday Caribbean sailings?",
        a: "Booking 9 to 15 months early secures connecting family cabins and the best early-booking fares.",
      },
    ],
  },
  {
    slug: "/mediterranean-cruises",
    title: "Mediterranean Cruise Advisor · Greek Isles & Italy ($0 Fee) | Atlas Odyssey",
    description:
      "Unpack once across Italy, Greece, Spain, and France. Plan your Mediterranean cruise with a personal advisor at $0 booking fee and zero guesswork.",
    h1: "Unpack once across the Mediterranean.",
    summary:
      "Compare Greek Isles and Western Mediterranean sailings, embarkation hubs, tender ports, and shoulder-season value at $0 planning fee.",
    ogImage: `${SITE_URL}/images/mediterranean.webp`,
    faqs: [
      {
        q: "Western Med or Greek Isles—which should I pick first?",
        a: "Western Med focuses on iconic cities and museums; Eastern Med leans toward scenic islands and relaxed waterfront towns.",
      },
      {
        q: "Should I book an ocean cruise or a smaller ship?",
        a: "Mid-size and luxury ships slip into smaller harbors closer to town, while larger ships give more onboard variety and lower per-night rates.",
      },
      {
        q: "Is $0 advisor service available for European sailings too?",
        a: "Yes—you pay the exact same fare as booking directly on the cruise line website.",
      },
    ],
  },
  {
    slug: "/river-cruises",
    title: "European River Cruise Advisor · Danube & Rhine ($0 Fee) | Atlas Odyssey",
    description:
      "Compare Danube, Rhine, and Seine river cruises with a personal advisor at $0 planning fee. Calm small-ship travel, included excursions, and castle views.",
    h1: "Calm waters, historic city centers.",
    summary:
      "Small-ship European river voyages along the Danube and Rhine with included excursions, calm waters, and $0 planning fee.",
    ogImage: `${SITE_URL}/images/river-cruise.webp`,
    faqs: [
      {
        q: "Are river cruises good if I get seasick?",
        a: "Yes! Rivers are calm and sheltered with virtually no ocean swell.",
      },
      {
        q: "Can river cruise ships handle occasional low or high water?",
        a: "Occasionally river levels require a short motorcoach bypass or ship swap; travel insurance is strongly recommended.",
      },
      {
        q: "What is included on a Viking river cruise?",
        a: "Typically an included shore excursion in every port, Wi-Fi, beer/wine/soft drinks with lunch and dinner, and onboard lectures.",
      },
    ],
  },
  {
    slug: "/group-cruises",
    title: "Group & Family Reunion Cruise Planner ($0 Fee) | Atlas Odyssey",
    description:
      "Organize a multi-generational family reunion, anniversary, or friends cruise with zero stress and $0 planning fee. Separate family billing & group perk checks.",
    h1: "Bring everyone together, without becoming the group planner.",
    summary:
      "Separate family billing, nearby staterooms, shared dining tables, and group-perk checks for multi-gen trips at $0 planning fee.",
    ogImage: `${SITE_URL}/images/beach-cove.webp`,
    faqs: [
      {
        q: "How many cabins do we need to qualify for group rates?",
        a: "Most cruise lines begin group considerations at 5 to 8 double-occupancy staterooms.",
      },
      {
        q: "Can different guests pick different cabin types?",
        a: "Yes! Each family chooses the cabin category that fits their budget and everyone still dines together.",
      },
      {
        q: "Does organizing a group cruise through you cost extra?",
        a: "No—$0 planning fee for you and every household in your group.",
      },
    ],
  },
  {
    slug: "/first-time-cruisers",
    title: "First-Time Cruise Advisor & Starter Guide ($0 Fee) | Atlas Odyssey",
    description:
      "New to cruising? Take our 30-second Cruise Match Quiz and get jargon-free help picking your first ship, cabin, and itinerary at $0 booking fee.",
    h1: "Your first cruise, minus the overwhelm.",
    summary:
      "Plain-English guidance on cruise length, mid-ship cabins, budgeting extras, and a 30-second Cruise Match Quiz—always $0 booking fee.",
    ogImage: DEFAULT_OG_IMAGE,
    faqs: [
      {
        q: "What if I'm worried about feeling crowded or bored?",
        a: "Matching you to the right cruise line solves 90% of first-timer worries.",
      },
      {
        q: "Do I have to dress up formally every night?",
        a: "Not anymore. Most lines offer relaxed resort-casual evenings and flexible dining.",
      },
      {
        q: "When is money due when I book a cruise?",
        a: "Most sailings only require a deposit upfront, with the balance typically due 60 to 120 days before sailing.",
      },
    ],
  },
  {
    slug: "/privacy",
    title: "Privacy policy · Atlas Odyssey",
    description: "How Atlas Odyssey collects, uses, and protects your inquiry and subscription details.",
    h1: "Privacy policy",
    summary: "Details about inquiry storage, optional deal-alert subscriptions, and your privacy choices.",
    ogImage: DEFAULT_OG_IMAGE,
    faqs: [],
  },
  {
    slug: "/terms",
    title: "Booking terms · Atlas Odyssey",
    description: "How Atlas Odyssey works as an independent cruise advisor at $0 client planning fee.",
    h1: "Booking terms",
    summary: "Our role as your independent travel advisor, $0 client fee policy, and supplier rules.",
    ogImage: DEFAULT_OG_IMAGE,
    faqs: [],
  },
];

function escHtml(s) {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function buildJsonLd(route) {
  const graph = [
    {
      "@type": "TravelAgency",
      name: "Atlas Odyssey",
      legalName: "Atlas Odyssey LLC",
      url: `${SITE_URL}${route.slug}`,
      image: route.ogImage,
      description: route.description,
      priceRange: "$0 planning fee",
    },
  ];
  if (route.faqs.length > 0) {
    graph.push({
      "@type": "FAQPage",
      mainEntity: route.faqs.map((f) => ({
        "@type": "Question",
        name: f.q,
        acceptedAnswer: { "@type": "Answer", text: f.a },
      })),
    });
  }
  return JSON.stringify({ "@context": "https://schema.org", "@graph": graph });
}

const clientDir = existsSync("dist/client/index.html")
  ? "dist/client"
  : existsSync("dist/index.html")
    ? "dist"
    : null;

if (!clientDir) {
  console.error("prerender-routes: Could not find built index.html in dist/client or dist.");
  process.exit(1);
}

const template = readFileSync(join(clientDir, "index.html"), "utf8");

for (const route of ROUTES) {
  const canonical = `${SITE_URL}${route.slug}`;
  let html = template;

  html = html.replace(/<title>[\s\S]*?<\/title>/i, `<title>${escHtml(route.title)}</title>`);
  html = html.replace(
    /<meta\s+name="description"\s+content="[^"]*"\s*\/?>/i,
    `<meta name="description" content="${escHtml(route.description)}" />`,
  );
  html = html.replace(
    /<meta\s+property="og:title"\s+content="[^"]*"\s*\/?>/i,
    `<meta property="og:title" content="${escHtml(route.title)}" />`,
  );
  html = html.replace(
    /<meta\s+property="og:description"\s+content="[^"]*"\s*\/?>/i,
    `<meta property="og:description" content="${escHtml(route.description)}" />`,
  );
  html = html.replace(
    /<meta\s+property="og:url"\s+content="[^"]*"\s*\/?>/i,
    `<meta property="og:url" content="${canonical}" />`,
  );
  html = html.replace(
    /<meta\s+property="og:image"\s+content="[^"]*"\s*\/?>/i,
    `<meta property="og:image" content="${route.ogImage}" />`,
  );
  html = html.replace(
    /<meta\s+name="twitter:title"\s+content="[^"]*"\s*\/?>/i,
    `<meta name="twitter:title" content="${escHtml(route.title)}" />`,
  );
  html = html.replace(
    /<meta\s+name="twitter:description"\s+content="[^"]*"\s*\/?>/i,
    `<meta name="twitter:description" content="${escHtml(route.description)}" />`,
  );
  html = html.replace(
    /<meta\s+name="twitter:image"\s+content="[^"]*"\s*\/?>/i,
    `<meta name="twitter:image" content="${route.ogImage}" />`,
  );
  html = html.replace(
    /<link\s+rel="canonical"\s+href="[^"]*"\s*\/?>/i,
    `<link rel="canonical" href="${canonical}" />`,
  );
  html = html.replace(
    /<script\s+type="application\/ld\+json">[\s\S]*?<\/script>/i,
    `<script type="application/ld+json">${buildJsonLd(route)}</script>`,
  );

  const noscript = `<noscript><h1>${escHtml(route.h1)}</h1><p>${escHtml(route.summary)}</p><p><a href="${SITE_URL}/">Atlas Odyssey home</a></p></noscript>`;
  html = html.replace("</body>", `${noscript}\n  </body>`);

  const outDir = join(clientDir, route.slug.replace(/^\/+/, ""));
  mkdirSync(outDir, { recursive: true });
  writeFileSync(join(outDir, "index.html"), html, "utf8");
  console.log(`prerender-routes: wrote ${join(outDir, "index.html")}`);
}

// Keep sitemap.xml in sync in the built client dir as well.
const urls = ["/", ...ROUTES.map((r) => r.slug)];
const sitemap = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls
  .map(
    (u) => `  <url>
    <loc>${SITE_URL}${u}</loc>
    <lastmod>${TODAY}</lastmod>
  </url>`,
  )
  .join("\n")}
</urlset>
`;
writeFileSync(join(clientDir, "sitemap.xml"), sitemap, "utf8");
console.log(`prerender-routes: updated ${join(clientDir, "sitemap.xml")} (${urls.length} URLs)`);
