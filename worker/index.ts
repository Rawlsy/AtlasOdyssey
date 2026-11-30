import { Hono } from "hono";

// Cloudflare Worker entry. Requests to /api/* land here (see `run_worker_first`
// in wrangler.jsonc); every other request is served as a static asset.
const app = new Hono<{ Bindings: Env }>();

app.get("/api/", (c) =>
  c.json({
    name: "Atlas Odyssey",
    status: "ok",
    time: new Date().toISOString(),
  }),
);

app.notFound((c) => c.json({ error: "Not found" }, 404));

export default app;
