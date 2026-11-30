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
the owner to review and book personally. For now inquiries are only written to Workers
Logs (`"event":"inquiry"`); storing them and emailing a notification is still to do.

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
