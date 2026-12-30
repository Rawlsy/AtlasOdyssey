import { SITE } from "./site";

// What visitors see when the chat or live search has reached a usage limit. The server says
// which limit it was (worker/guard.ts), because only some of them are about this visitor.

export type Limit = "visitor-hour" | "visitor-day" | "day" | "month";

const REASON: Record<Limit, string> = {
  "visitor-day": "we limit how much each person can use it per day. You've reached today's limit.",
  "visitor-hour": "we limit how much each person can use it per hour. You can try again in a little while.",
  day: "we limit how much it can be used each day. It has reached today's limit, so please try again tomorrow.",
  month: "we limit how much it can be used each month. It has reached this month's limit.",
};

export function limitMessage(limit: string | undefined): string {
  const reason = REASON[limit as Limit] ?? "we limit how much it can be used. It has reached its limit for now.";
  const contact = SITE.email ? `please email us at ${SITE.email} or send your request below.` : "please send your request below.";
  return `Our cruise search engine is in beta, and for stability ${reason} If you're interested in booking, ${contact}`;
}

/** The limit named in a 429 reply, or undefined if it doesn't say. */
export async function limitOf(res: Response): Promise<string | undefined> {
  const body = (await res.json().catch(() => null)) as { limit?: string } | null;
  return body?.limit;
}

/** Text with our own email address turned into a link. */
export function WithEmailLink({ text }: { text: string }) {
  if (!SITE.email || !text.includes(SITE.email)) return text;
  const [before, ...after] = text.split(SITE.email);
  return (
    <>
      {before}
      <a href={`mailto:${SITE.email}`}>
        {SITE.email.split("@")[0]}
        <wbr />@{SITE.email.split("@")[1]}
      </a>
      {after.join(SITE.email)}
    </>
  );
}
