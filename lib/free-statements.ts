/**
 * Free statements and summaries (22 Dec 2026, ONE_FREE_STATEMENT_ON). One
 * place for the rule and for every sentence that states it.
 *
 * Leo, 22 Dec 2026: "100% the free page stops doing the paid job... only 1, to
 * be honest. 1, and then you have to sign up for 3 free a month."
 * The number behind it: free drafting on its own did not lead to a plan
 * (the counts are in the build notes, not in this public file).
 *
 *  - The public page: one finished draft per browser, ever. Behind it, at most
 *    three finished drafts per network address in 7 days, so clearing cookies
 *    does not reopen it (three, not one, because a centre shares one address).
 *  - A free account: three drafts a month, the same calendar month as their
 *    three stories (profiles.stories_this_month, set back to 0 on the 1st, UTC,
 *    by reset_monthly_usage).
 *  - A paid plan: unchanged (STATEMENT_PAID_LIMIT a day).
 *
 * Pure: no database, no request. The counting is in lib/free-statements-server.ts.
 */
export const PUBLIC_FREE_DRAFTS = 1;
export const NETWORK_FREE_DRAFTS = 3;
export const NETWORK_WINDOW_DAYS = 7;
export const ACCOUNT_FREE_DRAFTS = 3;
/** What a paid plan covers in a day: STATEMENT_PAID_LIMIT, repeated because lib/child-statement.ts brings the writer with it (a test keeps them equal). */
export const STATEMENT_PAID_DAILY = 30;

/** Before they start, by the button on the public pages. */
export const FREE_BEFORE_LINE = `One free draft here. ${ACCOUNT_FREE_DRAFTS} a month with a free account.`;
/** The same line for a browser that has had its draft (a hint kept in the browser; the server decides). */
export const FREE_BEFORE_LINE_USED = `You have had your free draft here. A free account gives you ${ACCOUNT_FREE_DRAFTS} a month.`;
/** The second time, in the drafter's place. */
export const FREE_USED_LINE = `That was your free one. A free account gives you ${ACCOUNT_FREE_DRAFTS} a month, and your notes come with you.`;
/** Turned away by the network rule: this person may never have had a draft, so it never says they have. */
export const FREE_NETWORK_LINE = `Make a free account to write this one. It gives you ${ACCOUNT_FREE_DRAFTS} a month, and your notes come with you.`;

export type FreeDraftRefusal = "browser" | "network";
export type FreeDraftDecision = "ok" | FreeDraftRefusal;

/** The public page's rule. The browser's own draft first, then its network's count. Pure. */
export function freeDraftDecision(input: { browserUsed: boolean; networkUsed: number }): FreeDraftDecision {
  if (input.browserUsed) return "browser";
  return input.networkUsed >= NETWORK_FREE_DRAFTS ? "network" : "ok";
}

/** What the public route answers when it is not "ok". Never a time to come back: the next step is the account. Pure. */
export function freeDraftRefusal(why: FreeDraftRefusal) {
  return { error: why === "browser" ? FREE_USED_LINE : FREE_NETWORK_LINE, code: "free_used" as const, why };
}

/** The start of this month, in UTC: when stories_this_month was last set back to 0. Pure. */
export function freeMonthStart(now: Date): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
}

/** The day the free drafts come back: the 1st of next month. Pure. */
export function freeAgainOn(now: Date): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1));
}

/** "1 January", from the date the server sent; "the 1st" if it is not a date. Pure. */
export function freeAgainWords(date: Date | string | null | undefined): string {
  const at = date instanceof Date ? date : new Date(date ?? "");
  if (Number.isNaN(at.getTime())) return "the 1st";
  return at.toLocaleDateString("en-NZ", { day: "numeric", month: "long", timeZone: "UTC" });
}

/** How many free drafts are left of the month's three. Pure. */
export function freeDraftsLeft(used: number): number {
  return Math.min(ACCOUNT_FREE_DRAFTS, Math.max(0, ACCOUNT_FREE_DRAFTS - used));
}

/** Where they draft: "2 of 3 free drafts left this month." Pure. */
export function freeLeftLine(left: number | null, again: Date | string): string {
  if (left === null) return `A free account has ${ACCOUNT_FREE_DRAFTS} drafts a month.`;
  if (left <= 0) return `No free drafts left this month. They come back on ${freeAgainWords(again)}.`;
  return `${left} of ${ACCOUNT_FREE_DRAFTS} free drafts left this month.`;
}

/** The wall's own line at the limit. Pure. */
export function freeWallLine(input: { again: Date | string | null; freeWeek: boolean; paidDaily: number }): string {
  const back = `They come back on ${freeAgainWords(input.again)}.`;
  return input.freeWeek
    ? `Your free week covers stories, with ${ACCOUNT_FREE_DRAFTS} statement drafts a month. You have used them. ${back} Your plan covers up to ${input.paidDaily} a day, from today.`
    : `You have used your ${ACCOUNT_FREE_DRAFTS} free drafts for this month. ${back} Educator covers up to ${input.paidDaily} a day.`;
}

/** The refusal body for a signed-in account at its limit; code free_limit is what the pages turn into the wall. Pure. */
export function freeMonthRefusal(now: Date) {
  const again = freeAgainOn(now);
  return {
    error: `The free plan includes ${ACCOUNT_FREE_DRAFTS} of these a month. Yours come back on ${freeAgainWords(again)}. Educator includes as many as you need.`,
    code: "free_limit" as const,
    limit: "month" as const,
    freeAgain: again.toISOString(),
  };
}
