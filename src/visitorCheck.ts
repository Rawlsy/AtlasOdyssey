// Bot check for the calls that cost money (/api/chat and /api/search). Cloudflare Turnstile
// decides whether this looks like a person, almost always without showing anything, and the
// server swaps its answer for a pass that lasts an hour (see worker/guard.ts). While the
// check isn't set up, the server gives no site key and requests go out as normal.

type Turnstile = {
  render: (el: HTMLElement, options: Record<string, unknown>) => string;
  remove: (id: string) => void;
};
declare global {
  interface Window {
    turnstile?: Turnstile;
  }
}

const SCRIPT = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
// How long to wait when nobody has been asked to do anything.
const SILENT_TIMEOUT_MS = 15_000;

let siteKey: string | null | undefined; // undefined: not asked yet
let pass: { value: string; expires: number } | null = null;
let checking: Promise<string | null> | null = null;
let script: Promise<Turnstile> | null = null;

function loadTurnstile(): Promise<Turnstile> {
  script ??= new Promise<Turnstile>((resolve, reject) => {
    const el = document.createElement("script");
    const fail = () => {
      el.remove();
      script = null; // So a later try can load it again.
      reject(new Error("Turnstile didn't load"));
    };
    el.src = SCRIPT;
    el.async = true;
    el.onerror = fail;
    el.onload = () => (window.turnstile ? resolve(window.turnstile) : fail());
    document.head.append(el);
  });
  return script;
}

/** Runs one check. The panel only becomes visible if Cloudflare wants the visitor to click. */
function solve(turnstile: Turnstile, key: string): Promise<string> {
  const panel = document.createElement("div");
  panel.className = "visitor-check";
  const label = document.createElement("p");
  label.textContent = "One quick check before I answer: please confirm you're a person.";
  label.setAttribute("role", "status");
  label.hidden = true;
  const box = document.createElement("div");
  panel.append(label, box);
  document.body.append(panel);

  let id: string | undefined;
  let timer = 0;
  return new Promise<string>((resolve, reject) => {
    const fail = (why: unknown) => {
      reject(new Error(`Visitor check failed: ${String(why)}`));
      return true; // Tells Turnstile the error is handled.
    };
    timer = window.setTimeout(() => fail("timeout"), SILENT_TIMEOUT_MS);
    id = turnstile.render(box, {
      sitekey: key,
      theme: "light",
      appearance: "interaction-only",
      retry: "never",
      callback: resolve,
      "error-callback": fail,
      "timeout-callback": () => fail("no answer"),
      "unsupported-callback": () => fail("unsupported browser"),
      "before-interactive-callback": () => {
        window.clearTimeout(timer);
        label.hidden = false;
        panel.classList.add("visitor-check--open");
      },
    });
  }).finally(() => {
    window.clearTimeout(timer);
    if (id) turnstile.remove(id);
    panel.remove();
  });
}

async function requestPass(): Promise<string | null> {
  if (siteKey === undefined) {
    const res = await fetch("/api/visitor-check");
    if (!res.ok) return null;
    siteKey = ((await res.json()) as { siteKey: string | null }).siteKey;
  }
  if (!siteKey) return null;
  const token = await solve(await loadTurnstile(), siteKey);
  const res = await fetch("/api/visitor-check", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ token }),
  });
  if (!res.ok) return null;
  const value = ((await res.json()) as { pass: string | null }).pass;
  pass = value ? { value, expires: Number(value.split(".")[0]) } : null;
  return value;
}

/** Never throws: without a pass the server decides, and says so with a 403. */
function getPass(): Promise<string | null> {
  if (pass && pass.expires > Date.now() + 60_000) return Promise.resolve(pass.value);
  checking ??= requestPass()
    .catch((err) => {
      console.warn(err);
      return null;
    })
    .finally(() => {
      checking = null;
    });
  return checking;
}

/** Runs the check ahead of time, so the first message doesn't wait for it. */
export function prepareVisitorCheck() {
  void getPass();
}

/** POSTs JSON with the visitor's pass. Gets a new pass and tries once more if it is refused. */
export async function postWithPass(url: string, body: unknown, signal: AbortSignal): Promise<Response> {
  const send = (value: string | null) =>
    fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...(value ? { "X-Visitor-Pass": value } : {}) },
      body: JSON.stringify(body),
      signal,
    });
  const res = await send(await getPass());
  if (res.status !== 403) return res;
  // The pass ran out, the connection changed (Wi-Fi to mobile), or the check was just switched on.
  pass = null;
  siteKey = undefined;
  const fresh = await getPass();
  return fresh ? send(fresh) : res;
}
