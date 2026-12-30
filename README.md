# Atlas Odyssey

A full-stack personal cruise advisor site on Cloudflare Workers: a React front end (Vite)
served as static assets, with a [Hono](https://hono.dev) API running in the same Worker.

```
src/              React app (client), cruise finder chat, deals, routes, SEO landing pages
worker/           Hono API — handles /api/*
scripts/          Post-build SEO prerendering for landing & legal routes
public/           Brand logos, photography, og-share.jpg, robots.txt, sitemap.xml
wrangler.jsonc    Worker + static assets + D1 + Email Service config
```

## Develop

```bash
npm install
npm run dev        # Vite dev server running your Worker in the Workers runtime
npm run typecheck
npm run build      # typecheck, Vite build, and static SEO prerendering
```

Everything except `/api/*` is served as a static asset (unknown paths fall back to
`index.html`). `/api/*` goes to `worker/index.ts`.

## Personalizing site details

- **`src/site.ts`** — Fill in `advisorName`, `advisorBio`, `advisorPhoto`, `phone`, `email`,
  `clia`, `bookingCallUrl` (e.g. Calendly/Cal.com), `cfAnalyticsToken` (optional Cloudflare
  Web Analytics token), and `TESTIMONIALS` once you have real quotes. Any empty field is
  hidden cleanly.
- **`src/deals.ts`** — Edit `FEATURED_DEALS` whenever seasonal promos or featured sailings change.
- **`src/routes.ts`** — Edit FAQs, the 7-point cruiser checklist, partner lines, and the 6 SEO
  guide pages (`/alaska-cruises`, `/caribbean-cruises`, `/mediterranean-cruises`,
  `/river-cruises`, `/group-cruises`, `/first-time-cruisers`). Keep `scripts/prerender-routes.mjs`
  in sync when changing route titles, descriptions, or FAQs.

## Inquiries, confirmations & alerts

The site sends inquiries (`kind`: `"search"`, `"help"`, `"call"`) to
`POST /api/inquiries`. Nothing is ever booked automatically: every inquiry is a request
for the owner to review and book personally ($0 client planning fee). Each inquiry is logged
to Workers Logs (`"event":"inquiry"`) and stored in D1 (`cruise_inquiries`).

Alert emails and client confirmations use Cloudflare Email Service (`SEND_EMAIL` binding):
1. Set up Email Service (Email Routing is enough for owner alerts; full Email Service is
   required to send confirmations to external visitor addresses) on `atlasodysseytravels.com`
   and verify your alert destination address.
2. Set `ALERT_TO` as a secret (`wrangler secret put ALERT_TO`, or Worker settings > Variables
   and Secrets).
3. Optional vars/secrets:
   - `ALERT_FROM` (defaults to `alerts@atlasodysseytravels.com`)
   - `REPLY_TO` (public reply-to address on client confirmation emails; `ALERT_TO` is never exposed)
   - `BOOKING_CALL_URL` (Calendly/Cal.com link included in client confirmation emails)

Read stored inquiries with `GET /api/inquiries` and `Authorization: Bearer <ADMIN_TOKEN>`.

## Price drop tracking

Turn on tracking for a booking in `/admin`. Every day at 14:00 UTC the Worker reads the price page of each
tracked booking until its full refund date (`worker/priceSpy.ts`), then emails `ALERT_TO` if a price fell
below what the client paid (`worker/priceAlerts.ts`). Each drop is emailed once, and again only if the
price falls further.

Hotels are looked up on Google Hotels through [SerpApi](https://serpapi.com) (`worker/hotelPrice.ts`), by hotel
name, room type and dates; set the `SERPAPI_KEY` secret. It takes one search per hotel booking a day. These are
public prices, so confirm the agent price before rebooking. Other bookings need a price page URL and a selector.

Bookings whose price can't be read automatically (no selector set, behind a login, or
blocked) are listed in the same email to check by hand; a price logged on the admin page skips that
day's reminder. Clients are never emailed. "Send a test email" on the admin page checks delivery.

## Checklist & deal-alert subscribers

The free 7-point First-Time Cruiser Checklist band posts to `POST /api/subscribe` and stores
signups in D1 (`cruise_subscribers`). Read subscribers with `GET /api/subscribers` and
`Authorization: Bearer <ADMIN_TOKEN>`.

## Funnel events

Client interactions (chats started, card opens, fallback requests, deal opens,
checklist unlocks, call CTAs) send anonymous, cookie-free events to `POST /api/events`,
which logs `"event":"funnel"` to Workers Logs with zero personal data.

## Cruise finder chat

The finder at the top of the homepage (`src/CruiseChat.tsx`) is a conversation. The visitor describes a
cruise, `POST /api/chat` asks about any gaps that matter, and once it knows enough the page
calls `POST /api/search` (below) for real sailings. The old search form is one click away.

- **What the AI does:** `worker/chat.ts` holds the prompt and checks every reply. The model only
  turns the conversation into search preferences. It is told never to name ships, dates or prices
  itself, and a reply with a dollar amount that neither the visitor nor a search result gave is
  replaced. It never books. Once someone picks a sailing, wants to
  book or asks for a quote, it hands over to the request form, which sends the owner their contact
  details, the sailing they chose, their preferences, what they typed and the sailings they saw.
- **House rules:** `GUIDELINES` at the top of `worker/chat.ts` is plain English. It keeps the chat on
  cruising and lists the essentials to get before searching: where, when, who (adults, children and
  their ages, and cabins for three or more people) and what (the kind of trip and a budget). "I'm
  flexible" counts as an answer. If the model is about to search with one missing, the code asks
  for it instead, at most once each.
- **Who is going:** cabins and headcount stay out of the search, so its cache is still shared. They
  set the estimated totals and the budget check instead, counting two fares for anyone alone in a
  cabin. Lines that don't carry children are always removed from a family's results.
- **No made-up results:** if the live search fails or finds nothing, the chat says so and offers
  the request form. It never shows the sample sailings.
- **Privacy:** conversations are not stored or logged. What the visitor typed is added to an
  inquiry only when they send one.
- **Limits:** `CHAT_MONTHLY_CAP` messages a month (default 3000), `CHAT_DAILY_CAP` a day (450),
  `CHAT_HOURLY_PER_IP` an hour (40) and `CHAT_DAILY_PER_IP` a day (100) per visitor, 30 messages of 600 characters per chat, and a search after 6 questions at
  most. Token usage is logged to Workers Logs as `"event":"chat_usage"`.

It uses the same `GEMINI_API_KEY` and `GEMINI_MODEL` as the search.

## Live cruise search

The results page calls `POST /api/search`, which asks Gemini (with Google Search
grounding) for current sailings matching the visitor's preferences. If search isn't
configured, fails, or finds nothing, the page falls back to the sample sailings in
`src/sailings.ts`.

Secrets (copy `.dev.vars.example` to `.dev.vars` locally, or use `wrangler secret put`):
`GEMINI_API_KEY` (from <https://aistudio.google.com/apikey>) and `ADMIN_TOKEN`.
The model defaults to `gemini-3.5-flash-lite`; override with a `GEMINI_MODEL` var.

Every search that reaches Google costs money, so it is guarded:

- **Cache:** identical searches (same destination, month, length, budget and cruise line)
  are answered from D1 for 24 hours and cost nothing.
- **Monthly cap:** `SEARCH_MONTHLY_CAP` searches per calendar month (default 500).
- **Daily cap:** `SEARCH_DAILY_CAP` searches a day (default 75), so one bad day can't use up the month.
- **Per-visitor caps:** `SEARCH_HOURLY_PER_IP` searches per hour (default 5) and
  `SEARCH_DAILY_PER_IP` per day (default 15). Visitors are stored only as a short hash. IPv6
  visitors are counted by /64 network, because one connection can use any address in it.
- **Output cap:** each reply is limited to 2,048 tokens.

Past a cap, `/api/search` returns 429 and the page shows the sample sailings. Failed
Google calls give their slot back. Token usage for each search is logged to Workers
Logs as `"event":"search_usage"`.

When a limit is reached, the chat and the results page say the search engine is in beta and give the
email in `src/site.ts`. The wording for each limit is in `src/limits.tsx`.

Days and months are counted in UTC. Change a cap under `vars` in `wrangler.jsonc`: plain-text
variables added in the Cloudflare dashboard are removed by the next deploy (secrets are kept).

## Bot check & usage emails

Both cover the chat and the live search (`worker/guard.ts`, `src/visitorCheck.ts`).

**Bot check.** Uses [Cloudflare Turnstile](https://developers.cloudflare.com/turnstile/), which is
free. It is off until both keys are set, and the site works without it. To switch it on:

1. In the Cloudflare dashboard, open Turnstile and add a widget in Managed mode for the hostnames
   `atlasodysseytravels.com` and `www.atlasodysseytravels.com`.
2. In the `atlasodyssey` Worker, open Settings > Variables and Secrets and add the two keys as
   **secrets** named `TURNSTILE_SITE_KEY` and `TURNSTILE_SECRET_KEY`.

Most visitors see nothing. The browser swaps one check for a signed pass that lasts an hour and only
works from the same connection. A visitor who fails can still use the request form, and the results
page shows the sample sailings. If Cloudflare can't answer or the secret key is wrong, visitors are let
through and the caps above still apply.

**Usage emails.** Sent to `ALERT_TO` when a month's searches or chat messages reach 80% and 100% of the
cap, when a day's cap is reached, and when the Turnstile secret key is wrong. Each is sent once.
They need the same email setup as inquiry alerts.

## Route maps

Each sailing card shows a small map of its route (`src/RouteMap.tsx`). It is built from the
place names on the card alone, so it uses no AI and no tokens:

- `POST /api/geocode` turns the names into coordinates. About 300 common ports and scenic
  spots are built in (`worker/ports.ts`), so almost every lookup is instant and free.
- A stop that isn't in that list is looked up once on OpenStreetMap's Nominatim and kept in D1
  (`geocode_cache`, 90 days; "not found" for 7 days). Nominatim allows one request a second,
  so lookups are spaced out and capped: 3 per request, 20 an hour per visitor, 150 a day overall.
  Past a cap the stop is simply left off the map; the response then carries a short `notes`
  field saying why a stop is missing.
- The browser draws the coastline (`public/geo/land-50m.json`, Natural Earth, public domain) with
  `d3-geo`. The line between stops is an approximate great-circle path, not a shipping lane.
  Sea days and similar non-places are skipped.

To add or fix a port, edit `scripts/ports-list.txt` (a query can also be exact `lat,lon`),
then run `node scripts/build-ports.mjs` to regenerate `worker/ports.ts`. It queries Nominatim,
so run it sparingly and review the result.

Coordinates are © OpenStreetMap contributors (ODbL); the map shows that credit.

## Deploy

```bash
npm run deploy     # builds (with static SEO prerendering), then `wrangler deploy`
```

The target Cloudflare account isn't pinned in `wrangler.jsonc` yet. Deploy needs either
`wrangler login` / a `CLOUDFLARE_API_TOKEN`, or Cloudflare Workers Builds connected to
this repo (Worker name `atlasodyssey`, build command `npm run build`, deploy command `npx wrangler deploy`).

## Adding bindings

Add D1 / R2 / KV bindings in `wrangler.jsonc` (without resource IDs, Wrangler
auto-provisions them on deploy), then run `npm run cf-typegen` to refresh
`worker-configuration.d.ts`.
