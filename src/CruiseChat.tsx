import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { trackEvent, type Preferences, type TripType } from "./inquiry";
import { ResultCard, SearchSummaryCard, toMatch, type LiveCruise } from "./Results";
import type { Match } from "./sailings";
import { limitMessage, limitOf, WithEmailLink } from "./limits";
import { postWithPass, prepareVisitorCheck } from "./visitorCheck";

// The cruise finder as a conversation. /api/chat asks the questions and works out the
// preferences; /api/search finds the real sailings. Sample sailings are never shown here:
// if the live search has nothing, the visitor is told so and can send their request on.

type Message = { role: "user" | "assistant"; text: string };
type ChatReply = {
  action: "reply" | "search" | "handoff";
  service: "cruise" | "resort" | "trip"; // what a handoff is about
  reply: string;
  options: string[];
  pick: number | null; // the sailing they chose, counting from 1
  asked: string | null; // an essential the server stepped in to ask about
  preferences: Preferences;
};
type Outcome =
  | { state: "none" }
  | { state: "found"; prefs: Preferences; cruises: LiveCruise[]; matches: Match[]; formOpen: boolean; pick: Match | null; tripType?: TripType }
  // Nothing to show, or the visitor wants a person: offer the request form.
  | { state: "form"; prefs: Preferences; title: string; description: string; tripType?: TripType };

// Services the chat passes on instead of searching for.
const OTHER_SERVICES: Record<"resort" | "trip", { tripType: TripType; title: string }> = {
  resort: { tripType: "All-inclusive resort", title: "Ask your advisor about a resort" },
  trip: { tripType: "Full trip planning", title: "Ask your advisor to plan your trip" },
};
const OTHER_SERVICE_DESCRIPTION =
  "Add your contact details and anything you already know about the trip. Your advisor will reply personally, usually within one business day.";

// Keep in sync with worker/chat.ts.
const MAX_MESSAGES = 30;
const MAX_LENGTH = 600;

const EXAMPLES = [
  "A relaxed week in Alaska next summer, just the two of us, with great food",
  "A Caribbean cruise for our family of four at spring break, under $1,500 each",
  "Greek islands for our anniversary, adults only, about 10 nights",
];

const GREETING =
  "Where would you love to go, when, and who's coming? I'll ask about anything you leave out.";

const EMPTY_PREFS: Preferences = {
  destination: "", month: "", length: "", guests: "", budget: "", cruiseLine: "",
  travellers: "", focus: "", foodDrink: "", evenings: "",
};

class HttpError extends Error {
  constructor(readonly status: number, readonly limit?: string) {
    super(String(status));
  }
}

async function post<T>(url: string, body: unknown, signal: AbortSignal): Promise<T> {
  const res = await postWithPass(url, body, signal);
  if (!res.ok) throw new HttpError(res.status, res.status === 429 ? await limitOf(res) : undefined);
  return (await res.json()) as T;
}

function chipsFor(p: Preferences): string[] {
  return [
    p.destination,
    p.month,
    p.length,
    p.party || (p.guests && `${p.guests} ${p.guests === "1" ? "guest" : "guests"}`),
    p.budget,
    p.cruiseLine,
    p.departurePort && `From ${p.departurePort}`,
    p.travellers,
    p.focus,
    p.foodDrink,
    p.evenings,
    p.details,
  ].filter((c): c is string => Boolean(c));
}

function sailingLine({ sailing: s, departureMonth }: Match): string {
  const price = s.from > 0 ? `from $${s.from.toLocaleString("en-US")} pp` : "price not found";
  return `${s.title} (${s.cruiseLine}, ${s.ship}, ${s.sailingDates || departureMonth}, ${price})`;
}

function describeOutcome(matches: Match[]): string {
  const total = matches.length;
  const exact = matches.filter((m) => m.misses.length === 0).length;
  const found = `I found ${total} ${total === 1 ? "sailing" : "sailings"} for you, listed below.`;
  const fit =
    exact === total
      ? ""
      : exact === 0
        ? " None is a perfect match, so I've marked what's different on each."
        : " The closest fits come first, and I've marked anything that's different from what you asked for.";
  return `${found}${fit} If you like one, tell me which and I'll pass everything to your advisor to finish the booking. Or tell me what to change.`;
}

export default function CruiseChat({
  seed,
  onUseFilters,
}: {
  /** Starts off the visitor's message, from a line or destination picked elsewhere on the page. */
  seed: string;
  onUseFilters: () => void;
}) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [draft, setDraft] = useState("");
  const [options, setOptions] = useState<string[]>([]);
  const [busy, setBusy] = useState<"" | "thinking" | "searching">("");
  const [error, setError] = useState("");
  const [limitHit, setLimitHit] = useState<string | null>(null); // which limit `error` is about
  const [outcome, setOutcome] = useState<Outcome>({ state: "none" });
  const lastPrefs = useRef<Preferences>(EMPTY_PREFS);
  const lastSeed = useRef("");
  const searched = useRef(false);
  const asked = useRef<string[]>([]);
  const log = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const below = useRef<HTMLDivElement>(null);
  const formBelow = useRef<HTMLDivElement>(null);
  const request = useRef<AbortController | null>(null);

  useEffect(() => () => request.current?.abort(), []);

  useEffect(() => {
    if (!seed) return;
    // Replaces an earlier pick, but never something the visitor typed.
    const previous = lastSeed.current;
    lastSeed.current = seed;
    setDraft((d) => (!d.trim() || d === previous ? seed : d));
  }, [seed]);

  // Scroll only the conversation, never the page, as messages arrive.
  useEffect(() => {
    log.current?.scrollTo({ top: log.current.scrollHeight, behavior: "smooth" });
  }, [messages, busy, options, error]);

  useEffect(() => {
    if (outcome.state === "none") return;
    const wantsForm = outcome.state === "found" && outcome.formOpen;
    const target = wantsForm ? formBelow.current : below.current;
    target?.scrollIntoView({ behavior: "smooth", block: wantsForm ? "center" : "start" });
  }, [outcome]);

  const full = messages.length >= MAX_MESSAGES - 1;

  function offerForm(title: string, description: string, prefs = lastPrefs.current, tripType?: TripType) {
    setOutcome({ state: "form", prefs, title, description, tripType });
  }

  // Keeps any results on screen: they are probably what the visitor wants to ask about.
  function offerFormBesideResults(title: string, description: string, pick: number | null = null, tripType?: TripType) {
    if (outcome.state === "found") {
      setOutcome({ ...outcome, formOpen: true, tripType, pick: tripType ? null : pick ? (outcome.matches[pick - 1] ?? null) : outcome.pick });
    } else {
      offerForm(title, description, lastPrefs.current, tripType);
    }
  }

  async function run(history: Message[]) {
    const controller = new AbortController();
    request.current = controller;
    setError("");
    setOptions([]);
    setBusy("thinking");
    try {
      // In the order they are on screen, so "the second one" means the same to everyone.
      const shown =
        outcome.state === "found"
          ? outcome.matches.map(({ sailing }) => outcome.cruises.find((c) => c.id === sailing.id))
          : [];
      const answer = await post<ChatReply>(
        "/api/chat",
        { messages: history, shown, searched: searched.current, asked: asked.current },
        controller.signal,
      );
      const said: Message[] = [...history, { role: "assistant", text: answer.reply }];
      setMessages(said);
      setOptions(answer.options);
      lastPrefs.current = answer.preferences;
      if (answer.asked) asked.current.push(answer.asked);

      if (answer.action === "handoff") {
        trackEvent("chat_handoff", answer.service);
        const other = answer.service === "cruise" ? null : OTHER_SERVICES[answer.service];
        if (other) offerFormBesideResults(other.title, OTHER_SERVICE_DESCRIPTION, null, other.tripType);
        else offerFormBesideResults(
          "Send this to your advisor",
          "A real person reviews every request and makes every booking. You'll hear back by email, usually within one business day.",
          answer.pick,
        );
      } else if (answer.action === "search") {
        setBusy("searching");
        searched.current = true;
        await search(said, answer.preferences, controller.signal);
      }
    } catch (err) {
      if (controller.signal.aborted) return;
      const limited = err instanceof HttpError && err.status === 429;
      const unchecked = err instanceof HttpError && err.status === 403;
      setLimitHit(limited ? (err.limit ?? "other") : null);
      setError(
        limited
          ? limitMessage(err.limit)
          : unchecked
          ? "I couldn't confirm that you're a person, which can happen with an ad blocker or a VPN. You can try again, or send your request to your advisor below."
          : "Sorry, I couldn't answer just then. You can also use the search form below.",
      );
      if (limited || unchecked) {
        offerFormBesideResults(
          "Send your request instead",
          "Your advisor will look for sailings that fit and email you, usually within one business day.",
        );
      }
    } finally {
      if (!controller.signal.aborted) setBusy("");
    }
  }

  // Handles its own failures: by now the visitor's message has been answered.
  async function search(history: Message[], prefs: Preferences, signal: AbortSignal) {
    const say = (text: string) => setMessages([...history, { role: "assistant", text }]);
    try {
      const { cruises } = await post<{ cruises: LiveCruise[] }>("/api/search", { preferences: prefs }, signal);
      trackEvent("chat_results", String(cruises.length));
      if (cruises.length === 0) {
        say("I couldn't find a current sailing that fits all of that. We could loosen the dates, length or budget, or your advisor can look into it for you.");
        offerForm("Let your advisor look for you", "Send what you've told me and they'll check every cruise line for sailings that fit, usually within one business day.", prefs);
        return;
      }
      const matches = cruises
        .map((c) => toMatch(c, prefs))
        .sort((a, b) => a.misses.length - b.misses.length);
      say(describeOutcome(matches));
      setOutcome({ state: "found", prefs, cruises, matches, formOpen: false, pick: null });
    } catch (err) {
      if (signal.aborted) return;
      say(
        err instanceof HttpError && err.status === 429
          ? limitMessage(err.limit)
          : "The live search isn't working right now, so I can't show you real sailings. Your advisor can look for you if you send them your request below.",
      );
      offerForm("Let your advisor look for you", "Send what you've told me and they'll find sailings that fit, usually within one business day.", prefs);
    }
  }

  function send(text: string) {
    const clean = text.trim();
    if (!clean || busy || full) return;
    if (messages.length === 0) trackEvent("chat_started");
    const history: Message[] = [...messages, { role: "user", text: clean }];
    setMessages(history);
    setDraft("");
    void run(history);
  }

  function startOver() {
    request.current?.abort();
    setMessages([]);
    setOptions([]);
    setError("");
    setBusy("");
    setOutcome({ state: "none" });
    lastPrefs.current = EMPTY_PREFS;
    searched.current = false;
    asked.current = [];
    input.current?.focus({ preventScroll: true });
  }

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    send(draft);
  }

  function onKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    // isComposing: Enter also confirms a word when typing in Japanese, Chinese and others.
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      send(draft);
    }
  }

  const canRetry = error !== "" && (limitHit === null || limitHit === "visitor-hour") && messages[messages.length - 1]?.role === "user";
  const theirWords = messages.filter((m) => m.role === "user").map((m) => `- ${m.text}`).join("\n").slice(0, 2000);
  const conversation = theirWords && `From the website chat, in their words:\n${theirWords}`;
  // For requests that aren't tied to one card, so "the second one" still means something.
  const pick = outcome.state === "found" ? outcome.pick : null;
  const conversationWithResults =
    outcome.state === "found"
      ? `${pick ? `They chose: ${sailingLine(pick)}\n\n` : ""}${conversation}\n\nSailings they were shown:\n${outcome.matches
          .map((m, i) => `${i + 1}. ${sailingLine(m)}`)
          .join("\n")}`
      : conversation;

  const otherService =
    outcome.state === "found" && Object.values(OTHER_SERVICES).find((s) => s.tripType === outcome.tripType);
  const outcomeOther = otherService
    ? { title: otherService.title, description: OTHER_SERVICE_DESCRIPTION }
    : null;

  return (
    <>
      <div className="card chat">
        <div className="chat__bar">
          <p className="chat__who">
            AI cruise assistant
            <span>Finds sailings. Your advisor handles the booking.</span>
          </p>
          {messages.length > 0 && (
            <button type="button" className="text-link" onClick={startOver}>
              Start over
            </button>
          )}
        </div>

        <div className="chat__log" ref={log} role="log" aria-label="Conversation" tabIndex={0}>
          <p className="chat__msg chat__msg--assistant">{GREETING}</p>
          {messages.map((m, i) => (
            <p key={i} className={`chat__msg chat__msg--${m.role}`}>
              <span className="sr-only">{m.role === "user" ? "You: " : "Assistant: "}</span>
              {m.role === "assistant" ? <WithEmailLink text={m.text} /> : m.text}
            </p>
          ))}
          {busy && (
            <p className="chat__msg chat__msg--assistant chat__msg--busy">
              <span className="spinner" aria-hidden="true" />
              {busy === "searching" ? "Searching current sailings…" : "Thinking…"}
            </p>
          )}
          {error && (
            <p className={limitHit === null ? "chat__error" : "chat__msg chat__msg--assistant"} role="alert">
              <WithEmailLink text={error} />{" "}
              {canRetry && (
                <button type="button" className="text-link" onClick={() => void run(messages)}>
                  Try again
                </button>
              )}
            </p>
          )}
          {full && !busy && (
            <p className="chat__error">
              That's as long as one chat can get. Start over, or send your request from the form below.
            </p>
          )}
        </div>

        {messages.length > 0 && options.length > 0 && !busy && (
          <div className="chat__options" role="group" aria-label="Quick answers">
            {options.map((o) => (
              <button key={o} type="button" className="chat__option" onClick={() => send(o)}>
                {o}
              </button>
            ))}
          </div>
        )}

        <form className="chat__composer" onSubmit={onSubmit}>
          <label className="field">
            <span className="sr-only">Your message</span>
            <textarea
              ref={input}
              rows={2}
              value={draft}
              maxLength={MAX_LENGTH}
              onChange={(e) => setDraft(e.target.value)}
              onFocus={prepareVisitorCheck}
              onKeyDown={onKeyDown}
              placeholder={messages.length === 0 ? "Describe your perfect cruise…" : "Type your answer…"}
            />
          </label>
          <button className="btn btn--navy" type="submit" disabled={Boolean(busy) || full || !draft.trim()}>
            Send
          </button>
        </form>

        {/* Below the box, so a phone shows where to type without scrolling. */}
        {messages.length === 0 && (
          <div className="chat__options" role="group" aria-label="Examples to start from">
            {EXAMPLES.map((ex) => (
              <button
                key={ex}
                type="button"
                className="chat__option"
                onClick={() => {
                  setDraft(ex);
                  input.current?.focus({ preventScroll: true });
                }}
              >
                {ex}
              </button>
            ))}
          </div>
        )}

        <p className="form__note chat__note">
          Messages are answered by AI and processed by Google, so please leave out payment or
          passport details (<a href="/privacy">privacy</a>). Prefer to pick from lists?{" "}
          <button type="button" className="text-link" onClick={onUseFilters}>
            Use the search form
          </button>
        </p>
      </div>

      <div ref={below} className="chat__below">
        {outcome.state === "found" && (
          <>
            <h3 className="chat__results-title">Cruises I found for you</h3>
            <ul className="chips" aria-label="What I searched for">
              {chipsFor(outcome.prefs).map((c) => (
                <li key={c}>{c}</li>
              ))}
            </ul>
            <ol className="results__list">
              {outcome.matches.map((m, i) => (
                <ResultCard
                  key={m.sailing.id}
                  match={m}
                  rank={i}
                  badgeLabel={outcome.matches.length > 1 && m.misses.length === 0 ? "Best match" : undefined}
                  guests={Number.parseInt(outcome.prefs.guests, 10) || 1}
                  prefs={outcome.prefs}
                  conversation={conversation}
                />
              ))}
            </ol>
            <div className="results__fallback-wrap" ref={formBelow}>
              <SearchSummaryCard
                key={outcome.tripType ?? "cruise"}
                tripType={outcome.tripType}
                prefs={outcome.prefs}
                chips={chipsFor(outcome.prefs)}
                conversation={conversationWithResults}
                defaultOpen={outcome.formOpen}
                {...(outcome.formOpen && (outcomeOther ?? {
                  title: pick ? `Send ${pick.sailing.title} to your advisor` : "Send this to your advisor",
                  description:
                    "Add your contact details and your advisor will confirm the real price and cabins, then finish the booking with you. What you told me goes with it, so you won't have to repeat yourself.",
                }))}
              />
            </div>
            <p className="results__note">
              These come from a live web search, so dates and fares can change or be out of date.
              Pick one and I'll confirm the real price and cabin availability with the cruise line.
              Prices are per person based on two people in a cabin and may exclude taxes, port fees,
              and gratuities. Estimated totals count two fares for anyone alone in a cabin; a 3rd or
              4th person sharing one often sails for less. Nothing is booked without your approval, and there is $0 booking fee.
            </p>
          </>
        )}
        {(outcome.state === "form" || (full && outcome.state === "none")) && (
          <SearchSummaryCard
            key={(outcome.state === "form" && outcome.tripType) || "cruise"}
            tripType={outcome.state === "form" ? outcome.tripType : undefined}
            prefs={outcome.state === "form" ? outcome.prefs : lastPrefs.current}
            chips={chipsFor(outcome.state === "form" ? outcome.prefs : lastPrefs.current)}
            conversation={conversation}
            title={outcome.state === "form" ? outcome.title : "Send this to your advisor"}
            description={
              outcome.state === "form"
                ? outcome.description
                : "They'll look for sailings that fit and email you, usually within one business day."
            }
            defaultOpen
          />
        )}
      </div>
    </>
  );
}
