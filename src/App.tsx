import { useState, type FormEvent } from "react";

type SearchResult = {
  query: string;
  answer: string;
  sources: { url: string; title: string }[];
};

async function postJson<T>(url: string, body: unknown): Promise<T> {
  const res = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) throw new Error(data.error || "Something went wrong.");
  return data;
}

export default function App() {
  const [query, setQuery] = useState("");
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState("");
  const [result, setResult] = useState<SearchResult | null>(null);

  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [inquiryError, setInquiryError] = useState("");

  async function onSearch(e: FormEvent) {
    e.preventDefault();
    setSearching(true);
    setSearchError("");
    setSent(false);
    try {
      const data = await postJson<Omit<SearchResult, "query">>("/api/search", { query });
      setResult({ ...data, query });
    } catch (err) {
      setResult(null);
      setSearchError((err as Error).message);
    } finally {
      setSearching(false);
    }
  }

  async function onInquiry(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    setSending(true);
    setInquiryError("");
    try {
      await postJson("/api/inquiry", {
        ...Object.fromEntries(form),
        searchQuery: result?.query ?? "",
        aiAnswer: result?.answer ?? "",
      });
      setSent(true);
    } catch (err) {
      setInquiryError((err as Error).message);
    } finally {
      setSending(false);
    }
  }

  return (
    <main className="page">
      <header className="hero">
        <p className="eyebrow">Atlas Odyssey</p>
        <h1>Find your cruise</h1>
        <p className="lede">
          Tell us where and when you'd like to sail. We'll suggest options, then send us an
          inquiry and we'll check availability and book it for you.
        </p>
      </header>

      <form className="search" onSubmit={onSearch}>
        <label htmlFor="q" className="sr-only">
          Describe your ideal cruise
        </label>
        <input
          id="q"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="e.g. 7-night Caribbean cruise in March, under $1,500 pp"
          maxLength={500}
          required
          minLength={3}
        />
        <button type="submit" disabled={searching}>
          {searching ? "Searching…" : "Find cruises"}
        </button>
      </form>
      {searchError && <p className="error" role="alert">{searchError}</p>}

      {result && (
        <section className="card" aria-live="polite">
          <div className="answer">{result.answer}</div>
          {result.sources.length > 0 && (
            <p className="sources">
              Sources:{" "}
              {result.sources.map((s, i) => (
                <span key={s.url}>
                  {i > 0 && " · "}
                  <a href={s.url} target="_blank" rel="noreferrer noopener">
                    {s.title}
                  </a>
                </span>
              ))}
            </p>
          )}
          <p className="muted small">
            AI-generated and indicative only. Prices and availability are confirmed when we
            book.
          </p>
        </section>
      )}

      <section className="card" id="inquiry">
        <h2>Send an inquiry</h2>
        {sent ? (
          <p className="success" role="status">
            Thanks! We've got your inquiry and will be in touch soon.
          </p>
        ) : (
          <form className="inquiry" onSubmit={onInquiry}>
            {result && (
              <p className="muted small">
                We'll include the search results above so we know what caught your eye.
              </p>
            )}
            <div className="row">
              <label>
                Name
                <input name="name" required maxLength={120} autoComplete="name" />
              </label>
              <label>
                Email
                <input name="email" type="email" required maxLength={200} autoComplete="email" />
              </label>
            </div>
            <div className="row">
              <label>
                Phone <span className="muted">(optional)</span>
                <input name="phone" type="tel" maxLength={60} autoComplete="tel" />
              </label>
              <label>
                Travelers
                <input name="travelers" placeholder="e.g. 2 adults" maxLength={60} />
              </label>
            </div>
            <label>
              Preferred dates
              <input name="travelDates" placeholder="e.g. March 2027, flexible" maxLength={120} />
            </label>
            <label>
              Anything else?
              <textarea name="message" rows={4} maxLength={4000} />
            </label>
            {/* Honeypot: hidden from people, tempting to bots. */}
            <input name="website" className="hp" tabIndex={-1} autoComplete="off" aria-hidden="true" />
            {inquiryError && <p className="error" role="alert">{inquiryError}</p>}
            <button type="submit" disabled={sending}>
              {sending ? "Sending…" : "Send inquiry"}
            </button>
          </form>
        )}
      </section>
    </main>
  );
}
