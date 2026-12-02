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

## Cruise search and inquiries

- `POST /api/search` asks Gemini (with Google Search grounding) for cruise options.
- `POST /api/inquiry` saves a visitor's inquiry, plus the search they ran, to D1.
- `GET /api/inquiries` lists saved inquiries (`Authorization: Bearer <ADMIN_TOKEN>`).

Secrets (copy `.dev.vars.example` to `.dev.vars` locally, or use `wrangler secret put`):
`GEMINI_API_KEY` (from <https://aistudio.google.com/apikey>) and `ADMIN_TOKEN`.
The model defaults to `gemini-2.5-flash`; override with a `GEMINI_MODEL` var.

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
