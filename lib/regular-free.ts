/**
 * The regular free educator (23 December 2026, lane F, EDUCATOR_THANKS_ON).
 *
 * Three free accounts had used all three free stories in two or more months,
 * for up to six months, and nobody had ever asked them properly
 * (research/leaks.md, 22 Dec 2026). They are the warmest people we have: they
 * already do the job here every month. So when the last free story of a month is
 * finished in a second month or later, one warm line says what they have made,
 * what Educator gives and the price, with one button. Nothing is blocked, there
 * is no countdown, and it comes up once a month at most.
 *
 * The same line, worded for it, meets a second free account that opens on a
 * browser where another has just used its free stories (two of the three share
 * one phone). It accuses nobody and says nothing about the other account.
 * Pure, apart from the guarded browser-storage helpers at the end.
 */

export type RegularStory = { created_at: string; child_id?: string | null; child_name?: string | null };
export type RegularFacts = { stories: number; children: number; since: string };

/** The month a story counts in: the free count starts again on the first of the month, UTC (app/api/cron/reset-usage). */
const monthOf = (iso: string) => iso.slice(0, 7);

/** Each child once: by profile when the story has one, else by first name. */
export function childrenIn(stories: readonly RegularStory[]): number {
  const seen = new Set<string>();
  for (const story of stories) {
    const name = (story.child_name ?? "").replace(/\s+/g, " ").trim().toLowerCase();
    if (story.child_id) seen.add(`id:${story.child_id}`);
    else if (name) seen.add(`name:${name}`);
  }
  return seen.size;
}

/** "July", or "July 2026" once the year has turned. */
export function sinceMonth(iso: string, now: Date): string {
  const at = new Date(iso);
  const month = at.toLocaleDateString("en-NZ", { month: "long", timeZone: "UTC" });
  return at.getUTCFullYear() === now.getUTCFullYear() ? month : `${month} ${at.getUTCFullYear()}`;
}

/**
 * Whether the line is due, and what it can truthfully say. Null when it is not:
 * not on the ordinary free plan, free stories still left this month, no earlier
 * month where they were all used, or already asked this month. Asked earlier
 * today still counts as due, so a refresh does not make it blink away.
 */
export function regularFree(input: {
  stories: readonly RegularStory[];
  /** The ordinary three a month, on their own free plan: never a centre's cover or an access code. */
  ordinaryFree: boolean;
  monthlyLimit: number;
  storiesThisMonth: number;
  askedOn: string | null;
  now: Date;
}): RegularFacts | null {
  const { stories, ordinaryFree, monthlyLimit, storiesThisMonth, askedOn, now } = input;
  if (!ordinaryFree || monthlyLimit < 1 || storiesThisMonth < monthlyLimit) return null;
  const today = now.toISOString().slice(0, 10);
  if (askedOn && askedOn !== today && monthOf(askedOn) === monthOf(today)) return null;
  const byMonth = new Map<string, number>();
  for (const story of stories) byMonth.set(monthOf(story.created_at), (byMonth.get(monthOf(story.created_at)) ?? 0) + 1);
  const usedUpBefore = [...byMonth].some(([month, count]) => month < monthOf(today) && count >= monthlyLimit);
  if (!usedUpBefore) return null;
  const first = stories.reduce((min, story) => (story.created_at < min ? story.created_at : min), stories[0].created_at);
  return { stories: stories.length, children: childrenIn(stories), since: sinceMonth(first, now) };
}

/** "That's 14 stories since July, for 9 children." The children only when we know of two or more. */
export function regularLine({ stories, children, since }: RegularFacts): string {
  return `That's ${stories} stories since ${since}${children > 1 ? `, for ${children} children` : ""}.`;
}

export const REGULAR_WORDS = {
  body: "This month's free stories are used. On Educator you write as many as you like.",
  again: (day: string) => `Your free stories come back on ${day} either way.`,
  close: "Not this month",
} as const;

export const SECOND_ACCOUNT_WORDS = {
  title: "Writing more than three a month?",
  body: "On Educator one account writes as many stories as you like, with every child in one place.",
  close: "Not now",
} as const;

// ---- What this browser remembers. The last part of an account's id and a time; never sent anywhere. ----

export const LIMIT_HERE_KEY = "storyloop_free_limit_here";
export const SECOND_ASKED_KEY = "storyloop_second_account_asked";
/** "Just met the limit": both times it happened the other account was open within a minute. */
export const JUST_MET_HOURS = 48;

export type LimitHere = { who: string; at: number };

const shortId = (userId: string) => userId.slice(-12);

export function cleanLimitHere(raw: string | null | undefined): LimitHere | null {
  try {
    const value = JSON.parse(raw ?? "") as Partial<LimitHere> | null;
    return value && typeof value.who === "string" && typeof value.at === "number" ? { who: value.who, at: value.at } : null;
  } catch {
    return null;
  }
}

/** Whether another account met its limit on this browser in the last two days, and this has not been said here this month. Pure. */
export function secondAccountDue(input: { userId: string; here: LimitHere | null; askedOn: string | null; now: number }): boolean {
  const { userId, here, askedOn, now } = input;
  if (!here || here.who === shortId(userId) || now < here.at || now - here.at > JUST_MET_HOURS * 3_600_000) return false;
  // As above: said earlier today still counts as due, so signing in and moving to another page does not lose it.
  const today = new Date(now).toISOString().slice(0, 10);
  return !askedOn || askedOn === today || monthOf(askedOn) !== monthOf(today);
}

/** This free account has used this month's stories on this browser. */
export function rememberLimitHere(userId: string, now = Date.now()) {
  try {
    window.localStorage.setItem(LIMIT_HERE_KEY, JSON.stringify({ who: shortId(userId), at: now }));
  } catch {
    /* storage blocked: the line simply never shows */
  }
}

export function secondAccountHere(userId: string, now = Date.now()): boolean {
  try {
    return secondAccountDue({ userId, here: cleanLimitHere(window.localStorage.getItem(LIMIT_HERE_KEY)), askedOn: window.localStorage.getItem(SECOND_ASKED_KEY), now });
  } catch {
    return false;
  }
}

export function markSecondAccountAsked(now = Date.now()) {
  try {
    window.localStorage.setItem(SECOND_ASKED_KEY, new Date(now).toISOString().slice(0, 10));
  } catch {
    /* fine */
  }
}

/** "Not this month", on this browser, for this account: whichever of the two lines it was, wherever it shows. */
export const CLOSED_KEY = "storyloop_educator_line_closed";
const closedMark = (userId: string, now: number) => `${shortId(userId)}:${monthOf(new Date(now).toISOString())}`;

export function rememberLineClosed(userId: string, now = Date.now()) {
  try {
    window.localStorage.setItem(CLOSED_KEY, closedMark(userId, now));
  } catch {
    /* fine: at worst it is there again on the next page today */
  }
}

export function lineClosed(userId: string, now = Date.now()): boolean {
  try {
    return window.localStorage.getItem(CLOSED_KEY) === closedMark(userId, now);
  } catch {
    return false;
  }
}
