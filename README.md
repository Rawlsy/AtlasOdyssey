# Atlas Odyssey

A full-stack site on Cloudflare Workers: a React front end (Vite) served as static
assets, with a [Hono](https://hono.dev) API running in the same Worker.

```
src/          React app (client)
worker/       Hono API — handles /api/*
wrangler.jsonc  Worker + static assets config
```

## Develop

```bash
npm install
npm run dev        # Vite dev server running your Worker in the Workers runtime
npm run typecheck
npm run build
```

Everything except `/api/*` is served as a static asset (unknown paths fall back to
`index.html`). `/api/*` goes to `worker/index.ts`.

## Inquiries

The homepage has two forms, the cruise finder and the "get help" form. Both POST to
`/api/inquiries`. Nothing is ever booked automatically: every inquiry is a request for
the owner to review and book personally. Each inquiry is logged to Workers Logs
(`"event":"inquiry"`) and stored in D1, and an alert email goes to the owner.

Alert emails use Cloudflare Email Service (the `SEND_EMAIL` binding). To turn them on:
1. In the Cloudflare dashboard, set up Email Service (Email Routing is enough) on
   atlasodysseytravels.com and add the alert address as a verified destination address.
2. Set the `ALERT_TO` secret to that address (`wrangler secret put ALERT_TO`, or Worker
   settings > Variables and Secrets). Optional: `ALERT_FROM` (defaults to
   alerts@atlasodysseytravels.com).

Until both are done, alerts are skipped and inquiries are still stored.

Read stored inquiries with `GET /api/inquiries` and `Authorization: Bearer <ADMIN_TOKEN>`.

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
- **Per-visitor cap:** `SEARCH_HOURLY_PER_IP` searches per hour per visitor (default 5).
  Visitors are stored only as a short hash.
- **Output cap:** each reply is limited to 2,048 tokens.

Past a cap, `/api/search` returns 429 and the page shows the sample sailings. Failed
Google calls give their slot back. Token usage for each search is logged to Workers
Logs as `"event":"search_usage"`.

**Source links.** The model often gives only a cruise line's home page, or one of
Google's own `vertexaisearch…/grounding-api-redirect/` links, as a cruise's link. After
each search the worker follows those redirect links one hop (only ever to that Google
host) to find the real pages, then gives each cruise the page whose address names its
ship and starting date (`worker/sources.ts`). A cruise with no matching page gets no
link and its card says so. The resolved links are cached with the results. This costs a
few extra requests to Google's redirect host and no tokens.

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
npm run deploy     # builds, then `wrangler deploy`
```

The target Cloudflare account isn't pinned in `wrangler.jsonc` yet. Deploy needs either
`wrangler login` / a `CLOUDFLARE_API_TOKEN`, or Cloudflare Workers Builds connected to
this repo (Worker name `atlasodyssey`, build command `npm run build`, deploy command `npx wrangler deploy`).

## Adding bindings

Add D1 / R2 / KV bindings in `wrangler.jsonc` (without resource IDs, Wrangler
auto-provisions them on deploy), then run `npm run cf-typegen` to refresh
`worker-configuration.d.ts`.
