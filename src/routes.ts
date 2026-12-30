export type FaqItem = { q: string; a: string };

export type TipItem = { title: string; text: string };

export type LandingPageConfig = {
  slug: string;
  navLabel: string;
  title: string;
  metaDescription: string;
  eyebrow: string;
  h1: string;
  lede: string;
  heroImage: string;
  heroAlt: string;
  defaultDestination: string;
  defaultGuests: string;
  tipsHeading: string;
  tips: TipItem[];
  faqs: FaqItem[];
};

export const HOMEPAGE_SEO = {
  title: "Atlas Odyssey · Personal Cruise Advisor ($0 Booking Fee)",
  description:
    "Describe your perfect cruise to our AI cruise finder and book with a personal advisor at $0 cruise booking fee. All-inclusive resorts and full trip planning too.",
};

export const HOME_FAQS: FaqItem[] = [
  {
    q: "Does it cost more to book my cruise through you?",
    a: "No. There is a $0 booking and planning fee. Cruise lines build advisor commission into every fare whether you use an advisor or book yourself, so you pay the exact same cruise-line price—and sometimes less with resident, military, past-guest, or promotional rates I watch for.",
  },
  {
    q: "Do I still get cruise-line promos and my loyalty points?",
    a: "Yes. Your booking sits directly with the cruise line under your existing loyalty number, so you keep every loyalty point, promo code, drink package offer, and onboard perk.",
  },
  {
    q: "Can I transfer a cruise I already booked directly?",
    a: "Often, yes! Most major cruise lines allow you to transfer an unpaid direct booking to a travel advisor within 30 to 60 days of booking (depending on the line). You keep your exact cabin and fare, and gain a personal advisor to watch for price drops and handle details for free.",
  },
  {
    q: "What happens if the cruise price drops after I book?",
    a: "Before final payment, many cruise lines let us re-price your sailing or adjust perks when a lower fare appears. Just ask me to keep an eye on your sailing—if a better eligible rate opens up, I'll check the math and let you know.",
  },
  {
    q: "Can you help with pre-cruise hotels, transfers, or travel insurance?",
    a: "Yes. I always recommend flying in at least one day early so a flight delay never costs you the ship. I can help coordinate travel insurance quotes, pre-cruise hotel ideas, and port transfers alongside your sailing.",
  },
  {
    q: "Do you only do cruises?",
    a: "No. I also arrange all-inclusive resort stays and plan full trips from start to finish. The AI finder on this page searches cruises only, so for a resort or a full trip, send me a few details in the contact form and I'll work on it personally.",
  },
  {
    q: "Do you handle family reunions and group cruises?",
    a: "Absolutely. When your group books multiple cabins together, I coordinate side-by-side or nearby staterooms, shared dining times, separate payment links for each family, and check for group-rate savings or bonus onboard credit.",
  },
];

export const CRUISER_CHECKLIST: TipItem[] = [
  {
    title: "Fly in the day before embarkation",
    text: "Ships rarely wait for delayed flights. Booking a hotel one night early is the single best stress-reducer for any cruise.",
  },
  {
    title: "Pick cabins away from noise zones",
    text: "Aim for a cabin sandwiched between two passenger decks—avoid being directly underneath the pool deck, buffet, or nightclub, or above a theater.",
  },
  {
    title: "Check your passport expiration",
    text: "Many international itineraries require passports valid for at least 6 months beyond your return date. Verify every traveler's documents early.",
  },
  {
    title: "Pack a day-one carry-on",
    text: "Checked luggage arrives outside your cabin later in the afternoon. Keep swimsuits, medications, chargers, passports, and dinner clothes in your personal bag.",
  },
  {
    title: "Compare drink & Wi-Fi packages before sailing",
    text: "Cruise lines frequently discount beverage, specialty dining, and internet packages before embarkation compared to onboard pricing.",
  },
  {
    title: "Re-check fares before final payment",
    text: "Prices fluctuate as sailing dates approach. Before your final payment deadline, ask me to check whether your cruise line released a lower eligible rate.",
  },
  {
    title: "Protect your trip with travel insurance",
    text: "Most domestic health plans don't cover medical evacuation at sea. A policy covering medical, cancellation, and delays gives peace of mind.",
  },
];

export const PARTNER_LINES: { name: string; style: string }[] = [
  { name: "Royal Caribbean", style: "Family & adventure" },
  { name: "Celebrity", style: "Modern upscale" },
  { name: "Princess", style: "Classic & Alaska" },
  { name: "Viking", style: "River & adults-only" },
  { name: "Holland America", style: "Scenic & wildlife" },
  { name: "Disney", style: "Family magic" },
  { name: "Virgin Voyages", style: "Adults-only modern" },
  { name: "Norwegian", style: "Freestyle flexible" },
  { name: "Carnival", style: "Value & fun" },
  { name: "MSC", style: "European value" },
];

export const LANDING_PAGES: LandingPageConfig[] = [
  {
    slug: "/alaska-cruises",
    navLabel: "Alaska Cruises",
    title: "Alaska Cruise Advisor · Glacier Bay & Inside Passage ($0 Fee) | Atlas Odyssey",
    metaDescription:
      "Plan your Alaska cruise with a personal advisor at $0 booking fee. Compare Inside Passage, Glacier Bay, and Denali cruisetours from Seattle or Vancouver.",
    eyebrow: "Destination guide · Alaska",
    h1: "Alaska cruises, matched to your pace.",
    lede: "Glacier Bay permits, Seattle vs. Vancouver embarkation, starboard vs. port balconies—let me handle the fine print at the exact same cruise-line fare ($0 planning fee).",
    heroImage: "/images/alaska.webp",
    heroAlt: "A cruise ship gliding past an Alaskan glacier",
    defaultDestination: "Alaska",
    defaultGuests: "2",
    tipsHeading: "Before you book Alaska",
    tips: [
      {
        title: "Prioritize Glacier Bay permits",
        text: "Only a limited number of ships enter Glacier Bay National Park each day. Princess and Holland America hold the most frequent permits—I'll verify it's actually on your itinerary.",
      },
      {
        title: "Know the Seattle vs. Vancouver difference",
        text: "Seattle roundtrips offer simpler domestic flights, while Vancouver departures sail calmer, more scenic waters inside Vancouver Island right away.",
      },
      {
        title: "Shoulder months save real money",
        text: "May and September often bring dramatically lower balcony fares and fewer crowds, while June–August offers the longest daylight and peak wildlife viewing.",
      },
      {
        title: "Add Denali only once you know the pace",
        text: "A 7-night cruise plus 3–5 nights on land by dome rail turns Alaska into a bucket-list cruisetour. I'll help compare pacing so it doesn't feel rushed.",
      },
    ],
    faqs: [
      {
        q: "Is a balcony cabin worth it in Alaska?",
        a: "For most travelers, yes—watching whales, waterfalls, and calving glaciers quietly from your own balcony (with a warm jacket) is a highlight you won't regret.",
      },
      {
        q: "Which side of the ship is best for Alaska?",
        a: "On roundtrip Inside Passage voyages, both sides see great scenery. On one-way northbound trips, starboard often faces the mainland; southbound, port side does.",
      },
      {
        q: "Do you need a passport for an Alaska cruise?",
        a: "Closed-loop Seattle sailings have narrow exceptions for U.S. citizens, but a passport is strongly recommended—and required for Vancouver departures or emergency flights home from Canada.",
      },
    ],
  },
  {
    slug: "/caribbean-cruises",
    navLabel: "Caribbean Cruises",
    title: "Caribbean Cruise Advisor · Best Ships & Islands ($0 Fee) | Atlas Odyssey",
    metaDescription:
      "Find the right Caribbean cruise ship, departure port, and island route with $0 advisor fee. Same price as booking direct, with personal help picking cabins.",
    eyebrow: "Destination guide · Caribbean",
    h1: "Caribbean cruises, beyond the guesswork.",
    lede: "Eastern, Western, or Southern? Miami, Fort Lauderdale, or Galveston? I compare ships, private islands, and connecting cabins for you—free of charge.",
    heroImage: "/images/caribbean.webp",
    heroAlt: "Turquoise Caribbean bay with white sand beach and umbrellas",
    defaultDestination: "Caribbean",
    defaultGuests: "2",
    tipsHeading: "Smart Caribbean planning tips",
    tips: [
      {
        title: "Match the itinerary to your energy",
        text: "Eastern routes shine for postcard beaches and shopping; Western suits snorkeling and ruins; Southern Caribbean (Aruba, Curaçao, St. Lucia) brings warmer year-round seas and lush scenery.",
      },
      {
        title: "Pick the ship as carefully as the islands",
        text: "With multiple sea days, the ship itself is half the vacation. A quiet Celebrity retreat feels completely different from a lively Royal Caribbean family ship.",
      },
      {
        title: "Compare total costs, not just headline fares",
        text: "Once you add drinks, Wi-Fi, and specialty dining, an all-included fare sometimes beats a lower teaser rate. I'll run the apples-to-apples total for you.",
      },
      {
        title: "Watch hurricane season & insurance",
        text: "Late summer through early fall brings some of the year's lowest fares—pair those savings with solid travel insurance and flexible flights.",
      },
    ],
    faqs: [
      {
        q: "Which Caribbean departure port is easiest?",
        a: "Fort Lauderdale (Port Everglades) is roughly 15 minutes from FLL airport, making embarkation day fast and affordable compared to many other ports.",
      },
      {
        q: "Are private island stops included in the fare?",
        a: "Yes—beach chairs, lunch, and swimming at places like CocoCay, Castaway Cay, Half Moon Cay, and Ocean Cay are included. Cabanas and waterparks cost extra.",
      },
      {
        q: "How far ahead should I book holiday Caribbean sailings?",
        a: "For Thanksgiving, Christmas, New Year's, and spring break, booking 9 to 15 months early secures connecting family cabins and the best early-booking fares.",
      },
    ],
  },
  {
    slug: "/mediterranean-cruises",
    navLabel: "Mediterranean Cruises",
    title: "Mediterranean Cruise Advisor · Greek Isles & Italy ($0 Fee) | Atlas Odyssey",
    metaDescription:
      "Unpack once across Italy, Greece, Spain, and France. Plan your Mediterranean cruise with a personal advisor at $0 booking fee and zero guesswork.",
    eyebrow: "Destination guide · Mediterranean",
    h1: "Unpack once across the Mediterranean.",
    lede: "Rome, Santorini, Barcelona, Dubrovnik—comparing embarkation hubs, overnight stays, and tender ports makes all the difference. Book at the direct rate with $0 fee.",
    heroImage: "/images/mediterranean.webp",
    heroAlt: "Cruise ship sailing past a whitewashed Mediterranean village at sunset",
    defaultDestination: "Mediterranean",
    defaultGuests: "2",
    tipsHeading: "Mediterranean insider tips",
    tips: [
      {
        title: "Travel in May, June, September, or October",
        text: "July and August bring peak heat and heavy crowds at ruins and islands. Shoulder months offer warm seas, comfortable sightseeing, and friendlier fares.",
      },
      {
        title: "Account for port-to-city transfer times",
        text: "Civitavecchia ('Rome') and Livorno ('Florence/Pisa') sit 60–90 minutes from the city center. Plan pre- or post-cruise nights if you want extra time there.",
      },
      {
        title: "Watch tender ports closely",
        text: "Popular stops like Santorini and Mykonos use tender boats to shuttle ashore. Knowing which ships dock longest helps you beat midday congestion.",
      },
      {
        title: "Build in recovery days",
        text: "Med cruises are wonderfully port-intensive. Choose an itinerary with one or two sea days—or arrive two days early to adjust to jet lag.",
      },
    ],
    faqs: [
      {
        q: "Western Med or Greek Isles—which should I pick first?",
        a: "Western Med (Barcelona, Rome, southern France) is packed with iconic cities and museums; Eastern Med (Greece, Croatia, Amalfi Coast) leans toward scenic islands and relaxed waterfront towns.",
      },
      {
        q: "Should I book an ocean cruise or a smaller ship?",
        a: "Mid-size and luxury ships slip into smaller harbors (like Kotor or boutique Greek islands) closer to town, while larger ships give more onboard variety and lower per-night rates.",
      },
      {
        q: "Is $0 advisor service available for European sailings too?",
        a: "Yes—you pay the exact same fare as booking directly on the cruise line website, with my help comparing cabins, port times, and pre-cruise logistics.",
      },
    ],
  },
  {
    slug: "/river-cruises",
    navLabel: "River Cruises",
    title: "European River Cruise Advisor · Danube & Rhine ($0 Fee) | Atlas Odyssey",
    metaDescription:
      "Compare Danube, Rhine, and Seine river cruises with a personal advisor at $0 planning fee. Calm small-ship travel, included excursions, and castle views.",
    eyebrow: "Destination guide · River cruises",
    h1: "Calm waters, historic city centers.",
    lede: "Step right off a 150-guest ship into Vienna, Strasbourg, or Budapest—no tenders, no lines, and excursions typically included. Personal guidance, $0 fee.",
    heroImage: "/images/river-cruise.webp",
    heroAlt: "European river cruise ship gliding past vineyards and a historic stone castle",
    defaultDestination: "River cruises",
    defaultGuests: "2",
    tipsHeading: "River cruising, made simple",
    tips: [
      {
        title: "Choose Rhine vs. Danube by scenery & cities",
        text: "The Rhine showcases castles, half-timbered villages, and vineyards; the Danube connects grand imperial capitals like Vienna, Budapest, and Salzburg/Melk.",
      },
      {
        title: "Check what each line includes",
        text: "Most river fares include daily shore excursions, Wi-Fi, and wine/beer with lunch and dinner—making the all-in cost much closer to upscale ocean cruising than headline prices suggest.",
      },
      {
        title: "Cabin deck matters more than you'd think",
        text: "French-balcony and full-balcony decks bring sweeping riverside views, while lower decks save budget if you plan to spend most daylight hours on the top sun deck.",
      },
      {
        title: "Book holiday markets a year or more out",
        text: "Late November and December Christmas Market sailings are among the first river voyages to sell out every single year.",
      },
    ],
    faqs: [
      {
        q: "Are river cruises good if I get seasick?",
        a: "Yes! Rivers are calm and sheltered with virtually no ocean swell, making river cruising ideal for travelers sensitive to motion.",
      },
      {
        q: "Can river cruise ships handle occasional low or high water?",
        a: "Occasionally river levels require a short motorcoach bypass or ship swap. I'll explain each line's contingency approach and strongly recommend travel insurance for peace of mind.",
      },
      {
        q: "What is included on a Viking river cruise?",
        a: "Typically an included shore excursion in every port, Wi-Fi, beer/wine/soft drinks with lunch and dinner, specialty coffee/tea, and all onboard lectures.",
      },
    ],
  },
  {
    slug: "/group-cruises",
    navLabel: "Group Cruises",
    title: "Group & Family Reunion Cruise Planner ($0 Fee) | Atlas Odyssey",
    metaDescription:
      "Organize a multi-generational family reunion, anniversary, or friends cruise with zero stress and $0 planning fee. Separate family billing & group perk checks.",
    eyebrow: "Specialty · Groups & celebrations",
    h1: "Bring everyone together, without becoming the group planner.",
    lede: "Stop chasing cousins for deposits and cabin choices. I coordinate nearby staterooms, separate billing, shared dining, and group-perk checks at $0 planning fee.",
    heroImage: "/images/beach-cove.webp",
    heroAlt: "Aerial view of a turquoise cove with a cruise ship anchored offshore",
    defaultDestination: "",
    defaultGuests: "6+",
    tipsHeading: "How I make group cruises effortless",
    tips: [
      {
        title: "Every household gets its own invoice",
        text: "Nobody has to put the whole reunion on one credit card. Each cabin pays its own deposit and final payment securely on its own schedule.",
      },
      {
        title: "Ask about group space & perks early",
        text: "Usually starting around 5 to 8 cabins (depending on the cruise line), groups can unlock locked-in pricing, onboard credit, or tour-conductor berth credits.",
      },
      {
        title: "Pick a ship that fits every generation",
        text: "Multi-gen trips thrive when toddlers, teens, parents, and grandparents all have favorite spaces—then reconnect effortlessly every evening at one table.",
      },
      {
        title: "Book 12+ months ahead for nearby cabins",
        text: "Adjoining balcony doors and clusters of 3- and 4-guest cabins go fast, especially during school breaks and summer months.",
      },
    ],
    faqs: [
      {
        q: "How many cabins do we need to qualify for group rates?",
        a: "Most cruise lines begin group considerations at 5 to 8 double-occupancy staterooms, though exact thresholds and perks vary by line and sailing date.",
      },
      {
        q: "Can different guests pick different cabin types?",
        a: "Yes! Some families can pick suites or balconies while others choose interior cabins to match their own budgets, and everyone still dines together.",
      },
      {
        q: "Does organizing a group cruise through you cost extra?",
        a: "No—$0 planning fee for you and every household in your group.",
      },
    ],
  },
  {
    slug: "/first-time-cruisers",
    navLabel: "First-Time Cruisers",
    title: "First-Time Cruise Advisor & Starter Guide ($0 Fee) | Atlas Odyssey",
    metaDescription:
      "New to cruising? Get jargon-free help picking your first ship, cabin, and itinerary from a personal cruise advisor at $0 booking fee.",
    eyebrow: "Starter guide · First-time cruisers",
    h1: "Your first cruise, minus the overwhelm.",
    lede: "Short 4-night getaway or classic 7-night voyage? Balcony or interior? Drink package or pay-as-you-go? I walk you through every choice in plain English—$0 fee.",
    heroImage: "/images/hero-cruise-ship.webp",
    heroAlt: "White cruise ship gliding across a calm blue ocean at golden hour",
    defaultDestination: "Bahamas",
    defaultGuests: "2",
    tipsHeading: "4 things every first-time cruiser should know",
    tips: [
      {
        title: "Start with 4 to 7 nights from an easy port",
        text: "A 4- to 5-night Bahamas or Mexico trip lets you test the waters quickly; a 7-night Caribbean or Alaska sailing gives the full unhurried rhythm of life at sea.",
      },
      {
        title: "Pick a mid-ship cabin for maximum stability",
        text: "If you're worried about motion, a lower-to-mid deck cabin in the center of the ship feels the steadiest—much smoother than the very front or back.",
      },
      {
        title: "Budget for the few extras beyond the fare",
        text: "Cruise fares cover lodging, main dining, buffet, pools, and shows. Set aside extra for port taxes/fees, daily crew gratuities, excursions, Wi-Fi, and specialty drinks.",
      },
      {
        title: "Skip the guesswork with our AI cruise finder",
        text: "Describe the trip you have in mind in the chat on our homepage. It asks about anything missing and shows you real sailings that fit, before you commit a dime.",
      },
    ],
    faqs: [
      {
        q: "What if I'm worried about feeling crowded or bored?",
        a: "Cruise lines have totally different personalities! Matching you to the right line—quiet adults-only, lively family resort, or cozy river ship—solves 90% of first-timer worries.",
      },
      {
        q: "Do I have to dress up formally every night?",
        a: "Not anymore. Most lines now have relaxed resort-casual evenings, with optional 'dress to impress' nights and flexible dining where you eat whenever you like.",
      },
      {
        q: "When is money due when I book a cruise?",
        a: "Most cruises booked several months ahead only require a refundable or standard deposit upfront, with the remaining balance typically due 60 to 120 days before sailing.",
      },
    ],
  },
];

export function findLandingPage(pathname: string): LandingPageConfig | undefined {
  const clean = pathname.replace(/\/+$/, "") || "/";
  return LANDING_PAGES.find((p) => p.slug === clean);
}
