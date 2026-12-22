import { useState, type FormEvent } from "react";
import {
  BUDGETS,
  sendInquiry,
  trackEvent,
  type Preferences,
  type SubmitState,
} from "./inquiry";
import {
  recommendFromQuiz,
  type QuizRecommendation,
  type Timing,
  type Travelers,
  type Vibe,
} from "./quiz";

const money = (n: number) => `$${n.toLocaleString("en-US")}`;

const TRAVELER_OPTIONS: { value: Travelers; label: string; hint: string }[] = [
  { value: "couple", label: "Couple", hint: "Just the two of us" },
  { value: "family", label: "Family", hint: "Parents & kids or teens" },
  { value: "group", label: "Group / Reunion", hint: "Friends or multi-gen" },
  { value: "solo", label: "Solo", hint: "Traveling on my own" },
];

const VIBE_OPTIONS: { value: Vibe; label: string; hint: string }[] = [
  { value: "first", label: "First cruise ever", hint: "Easy, low-stress starter" },
  { value: "beaches", label: "Sun & beaches", hint: "Islands, pools & warm sea" },
  { value: "scenery", label: "Glaciers & nature", hint: "Alaska, fjords & wildlife" },
  { value: "culture", label: "History & food", hint: "Europe, ports & excursions" },
  { value: "luxury", label: "Quiet & elevated", hint: "Upscale dining, fewer crowds" },
];

const TIMING_OPTIONS: { value: Timing; label: string; hint: string }[] = [
  { value: "3-6m", label: "In 3–6 months", hint: "Ready to plan soon" },
  { value: "6-12m", label: "In 6–12 months", hint: "Best cabin selection" },
  { value: "flexible", label: "Flexible / browsing", hint: "Open to the best value" },
];

export default function CruiseQuiz({
  onLaunchSearch,
  id = "quiz",
}: {
  onLaunchSearch: (prefs: Preferences) => void;
  id?: string;
}) {
  const [step, setStep] = useState(1);
  const [travelers, setTravelers] = useState<Travelers | null>(null);
  const [vibe, setVibe] = useState<Vibe | null>(null);
  const [timing, setTiming] = useState<Timing | null>(null);
  const [budget, setBudget] = useState<string>(BUDGETS[1]);
  const [rec, setRec] = useState<QuizRecommendation | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [status, setStatus] = useState<SubmitState>({ state: "idle" });

  function pickTravelers(val: Travelers) {
    if (!travelers) trackEvent("quiz_started", val);
    setTravelers(val);
    setStep(2);
  }

  function pickVibe(val: Vibe) {
    setVibe(val);
    setStep(3);
  }

  function completeQuiz(selectedTiming: Timing, selectedBudget: string) {
    if (!travelers || !vibe) return;
    setTiming(selectedTiming);
    setBudget(selectedBudget);
    const out = recommendFromQuiz({
      travelers,
      vibe,
      timing: selectedTiming,
      budget: selectedBudget,
    });
    setRec(out);
    setStep(4);
    trackEvent("quiz_completed", `${travelers}:${vibe}`);
  }

  function reset() {
    setStep(1);
    setTravelers(null);
    setVibe(null);
    setTiming(null);
    setBudget(BUDGETS[1]);
    setRec(null);
    setFormOpen(false);
    setStatus({ state: "idle" });
  }

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!rec) return;
    const form = new FormData(e.currentTarget);
    setStatus({ state: "sending" });
    const note = String(form.get("notes") ?? "");
    setStatus(
      await sendInquiry({
        kind: "quiz",
        name: String(form.get("name") ?? ""),
        email: String(form.get("email") ?? ""),
        phone: String(form.get("phone") ?? ""),
        website: String(form.get("website") ?? ""),
        message:
          `Cruise Match Quiz result: ${rec.summary}\n` +
          `Who's going: ${travelers} · Vibe: ${vibe} · Timing: ${timing} · Budget: ${budget}\n` +
          `Recommended lines: ${rec.lines.map((l) => l.name).join(", ")}` +
          (note ? `\n\n${note}` : ""),
        preferences: rec.suggestedPrefs,
      }),
    );
  }

  const progress = rec ? 100 : Math.round(((step - 1) / 3) * 100);

  return (
    <section className="section section--tint" id={id} aria-labelledby={`${id}-title`}>
      <div className="wrap">
        <div className="section__head">
          <p className="eyebrow">30-second cruise matcher</p>
          <h2 id={`${id}-title`}>Not sure which cruise fits? Let's narrow it down.</h2>
          <p className="section__lede">
            Answer three quick questions for instant cruise line picks—no email required to see your
            results.
          </p>
        </div>

        <div className="card quiz">
          <div className="quiz__top">
            <span className="quiz__step-label">
              {rec ? "Your match" : `Question ${step} of 3`}
            </span>
            <div className="quiz__bar" aria-hidden="true">
              <span style={{ width: `${Math.max(12, progress)}%` }} />
            </div>
            {(step > 1 || rec) && (
              <button type="button" className="quiz__reset" onClick={reset}>
                Start over
              </button>
            )}
          </div>

          {step === 1 && (
            <div className="quiz__panel">
              <h3>Who's going on this trip?</h3>
              <div className="quiz__options">
                {TRAVELER_OPTIONS.map((o) => (
                  <button
                    key={o.value}
                    type="button"
                    className={`quiz__opt${travelers === o.value ? " is-active" : ""}`}
                    onClick={() => pickTravelers(o.value)}
                  >
                    <strong>{o.label}</strong>
                    <span>{o.hint}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="quiz__panel">
              <h3>What sounds most like your ideal voyage?</h3>
              <div className="quiz__options quiz__options--5">
                {VIBE_OPTIONS.map((o) => (
                  <button
                    key={o.value}
                    type="button"
                    className={`quiz__opt${vibe === o.value ? " is-active" : ""}`}
                    onClick={() => pickVibe(o.value)}
                  >
                    <strong>{o.label}</strong>
                    <span>{o.hint}</span>
                  </button>
                ))}
              </div>
              <button type="button" className="quiz__back" onClick={() => setStep(1)}>
                ← Back
              </button>
            </div>
          )}

          {step === 3 && (
            <div className="quiz__panel">
              <h3>When are you hoping to sail, and what's your rough budget?</h3>
              <div className="quiz__budget-row">
                <label className="field">
                  <span>Comfort budget (per person)</span>
                  <select value={budget} onChange={(e) => setBudget(e.target.value)}>
                    {BUDGETS.map((b) => (
                      <option key={b} value={b}>
                        {b}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              <div className="quiz__options quiz__options--3">
                {TIMING_OPTIONS.map((o) => (
                  <button
                    key={o.value}
                    type="button"
                    className={`quiz__opt${timing === o.value ? " is-active" : ""}`}
                    onClick={() => completeQuiz(o.value, budget)}
                  >
                    <strong>{o.label}</strong>
                    <span>{o.hint}</span>
                  </button>
                ))}
              </div>
              <button type="button" className="quiz__back" onClick={() => setStep(2)}>
                ← Back
              </button>
            </div>
          )}

          {step === 4 && rec && (
            <div className="quiz__results">
              <p className="eyebrow">Instant recommendation</p>
              <h3>{rec.summary}</h3>

              <div className="quiz__lines">
                {rec.lines.map((line) => (
                  <div key={line.name} className="quiz__line-card">
                    <strong>{line.name}</strong>
                    <p>{line.reason}</p>
                  </div>
                ))}
              </div>

              {rec.matches.length > 0 && (
                <div className="quiz__sailings">
                  <p className="quiz__subhead">Sample sailings to spark ideas</p>
                  <ul>
                    {rec.matches.map((m) => (
                      <li key={m.sailing.id}>
                        <div>
                          <strong>{m.sailing.title}</strong>
                          <span>
                            {m.sailing.cruiseLine} · {m.sailing.nights} nights · departs{" "}
                            {m.sailing.departs}
                          </span>
                        </div>
                        <span className="quiz__price">from {money(m.sailing.from)} pp</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="quiz__actions">
                <button
                  type="button"
                  className="btn btn--navy"
                  onClick={() => onLaunchSearch(rec.suggestedPrefs)}
                >
                  Search live sailings with these picks
                </button>
                {!formOpen && status.state !== "sent" && (
                  <button
                    type="button"
                    className="btn btn--ghost-dark"
                    onClick={() => setFormOpen(true)}
                  >
                    Send me 3 hand-picked quotes ($0 fee)
                  </button>
                )}
              </div>

              {status.state === "sent" ? (
                <div className="result__form thanks" role="status">
                  <h3>Got your quiz results!</h3>
                  <p>
                    I'll compare live cabins and promos across {rec.lines.map((l) => l.name).join(", ")}{" "}
                    and send you 3 tailored options, usually within one business day.
                  </p>
                </div>
              ) : (
                formOpen && (
                  <form className="result__form" onSubmit={onSubmit}>
                    <p className="result__form-title">
                      Where should I send your 3 custom cruise quotes?
                    </p>
                    <div className="grid grid--2">
                      <label className="field">
                        <span>Your name</span>
                        <input name="name" autoComplete="name" required />
                      </label>
                      <label className="field">
                        <span>Email</span>
                        <input name="email" type="email" autoComplete="email" required />
                      </label>
                      <label className="field">
                        <span>Phone / text (optional)</span>
                        <input name="phone" type="tel" autoComplete="tel" />
                      </label>
                      <label className="field">
                        <span>Any notes? (optional)</span>
                        <input
                          name="notes"
                          placeholder="Departure port, celebration, cabin preference…"
                        />
                      </label>
                    </div>
                    <label className="honeypot" aria-hidden="true">
                      Website
                      <input name="website" tabIndex={-1} autoComplete="off" />
                    </label>
                    <div className="form__footer">
                      <p className="form__note">
                        $0 planning fee. Same price as booking direct—nothing booked without your OK.
                      </p>
                      <button
                        className="btn btn--navy"
                        type="submit"
                        disabled={status.state === "sending"}
                      >
                        {status.state === "sending" ? "Sending…" : "Send my 3 quotes"}
                      </button>
                    </div>
                    {status.state === "error" && (
                      <p className="form__error" role="alert">
                        {status.message}
                      </p>
                    )}
                  </form>
                )
              )}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
