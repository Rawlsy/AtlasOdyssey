export type FeaturedDeal = {
  id: string;
  tag: string;
  title: string;
  destination: string;
  cruiseLine: string;
  ship: string;
  nights: number;
  departs: string;
  ports: string[];
  window: string;
  from: number;
  perkNote: string;
  image: string;
  alt: string;
};

// Hand-picked showcase sailings. Edit this single file anytime seasonal promos change.
export const FEATURED_DEALS: FeaturedDeal[] = [
  {
    id: "deal-alaska",
    tag: "Glacier Bay pick",
    title: "Inside Passage Glacier Cruise",
    destination: "Alaska",
    cruiseLine: "Princess",
    ship: "Discovery Princess",
    nights: 7,
    departs: "Seattle",
    ports: ["Juneau", "Skagway", "Glacier Bay", "Ketchikan"],
    window: "Peak summer sailings",
    from: 899,
    perkNote: "Ask me to check balcony upgrades & onboard credit offers.",
    image: "/images/alaska.webp",
    alt: "A cruise ship sailing past a towering glacier in Alaska",
  },
  {
    id: "deal-caribbean",
    tag: "Family favorite",
    title: "Eastern Caribbean Escape",
    destination: "Caribbean",
    cruiseLine: "Royal Caribbean",
    ship: "Wonder of the Seas",
    nights: 7,
    departs: "Fort Lauderdale",
    ports: ["San Juan", "St. Thomas", "St. Maarten"],
    window: "Year-round departures",
    from: 949,
    perkNote: "I'll check kids-sail-free windows and connecting cabins.",
    image: "/images/caribbean.webp",
    alt: "Turquoise Caribbean bay with white sand and thatched umbrellas",
  },
  {
    id: "deal-med",
    tag: "Milestone escape",
    title: "Greek Isles & Italy",
    destination: "Mediterranean",
    cruiseLine: "Celebrity",
    ship: "Celebrity Apex",
    nights: 10,
    departs: "Rome",
    ports: ["Santorini", "Mykonos", "Athens", "Naples"],
    window: "Spring through fall",
    from: 2399,
    perkNote: "Ask about shoulder-season pricing and all-included drink & Wi-Fi tiers.",
    image: "/images/mediterranean.webp",
    alt: "Cruise ship passing a whitewashed Mediterranean cliff village at sunset",
  },
  {
    id: "deal-river",
    tag: "All-inclusive feel",
    title: "Rhine Castles & Wine Villages",
    destination: "River cruises",
    cruiseLine: "Viking",
    ship: "Viking Mimir",
    nights: 7,
    departs: "Basel",
    ports: ["Strasbourg", "Heidelberg", "Cologne"],
    window: "Spring, summer & holiday markets",
    from: 3299,
    perkNote: "Includes daily excursions, Wi-Fi, and wine with meals — ask about airfare promos.",
    image: "/images/river-cruise.webp",
    alt: "European river cruise ship gliding past hillside vineyards and a stone castle",
  },
];
