// Business & advisor details shown across the site, footer, and legal pages.
// Leave any optional field empty ("") to hide it cleanly without placeholders.
export const SITE = {
  name: "Atlas Odyssey",
  legalName: "Atlas Odyssey LLC",
  url: "https://atlasodysseytravels.com",
  advisorName: "",
  advisorBio: "",
  advisorPhoto: "",
  phone: "",
  email: "atlasodysseytravels@gmail.com",
  clia: "",
  bookingCallUrl: "",
  cfAnalyticsToken: "",
  updated: "December 19, 2026",
};

export type Testimonial = {
  quote: string;
  author: string;
  trip: string;
};

// Add real client quotes here once you have permission to publish them.
// While empty, the testimonials block stays hidden.
export const TESTIMONIALS: Testimonial[] = [];
