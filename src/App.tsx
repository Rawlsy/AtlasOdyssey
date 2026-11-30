import { useEffect, useState } from "react";

type ApiStatus =
  | { state: "loading" }
  | { state: "ok"; time: string }
  | { state: "error" };

export default function App() {
  const [api, setApi] = useState<ApiStatus>({ state: "loading" });

  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/", { signal: controller.signal })
      .then((res) => {
        if (!res.ok) throw new Error(String(res.status));
        return res.json() as Promise<{ time: string }>;
      })
      .then((data) => setApi({ state: "ok", time: data.time }))
      .catch((err) => {
        if (err?.name !== "AbortError") setApi({ state: "error" });
      });
    return () => controller.abort();
  }, []);

  return (
    <main className="page">
      <header className="hero">
        <p className="eyebrow">Welcome to</p>
        <h1>Atlas Odyssey</h1>
        <p className="lede">
          A full-stack site running on Cloudflare Workers. Edit{" "}
          <code>src/App.tsx</code> to start shaping it.
        </p>
      </header>

      <section className="status" aria-live="polite">
        <span className={`dot dot--${api.state}`} aria-hidden="true" />
        {api.state === "loading" && "Checking API…"}
        {api.state === "ok" && (
          <>
            API online <span className="muted">· {api.time}</span>
          </>
        )}
        {api.state === "error" && "API unreachable"}
      </section>
    </main>
  );
}
