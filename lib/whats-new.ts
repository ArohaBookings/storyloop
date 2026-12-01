import { centreOfferWording } from "@/lib/offer-wording";

/**
 * Release notes shown once per user in the What's New card.
 *
 * The version records which release a user acknowledged. Bumping it shows the
 * card again, once, to people who have already used StoryLoop.
 */
export const WHATS_NEW_VERSION = "2026-12a";

/**
 * The browser's "seen it" flag, per account and per version of the notes. It
 * once had no version in it, so a browser that saw ANY earlier card counted as
 * having seen every later one, and the new card never reached most existing
 * accounts (found 12 Nov 2026).
 */
export function whatsNewDismissedKey(userId: string, version: string) {
  return `storyloop-whats-new-dismissed:${userId}:${version}`;
}

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
/**
 * The month the card names, read from the version. The card said "What arrived
 * in September" for two months after September, over November's features
 * (found 10 Nov 2026): the month was typed into the page and nobody changed it.
 */
export function whatsNewMonth(version: string = WHATS_NEW_VERSION): string {
  return MONTHS[Number(version.slice(5, 7)) - 1] ?? "the last few weeks";
}

/**
 * The day these notes were published (NZ). Bump it together with the version
 * whenever the notes are rewritten.
 */
// RELEASE STEP: set this to the day the notes actually go live. It decides who
// counts as an existing user (accounts made before it) and starts the 21 days.
export const WHATS_NEW_PUBLISHED = "2026-12-02";

/**
 * How long a set of notes stays news. After this the card is not shown to
 * anyone, however long they have been away: "What arrived in September" read
 * in November is old news, not a welcome back. Leo, 28 Oct 2026: it should not
 * show again unless it has been updated with the new stuff.
 */
export const WHATS_NEW_SHOW_DAYS = 21;

/** Stories somebody must have written before a release note is worth showing. */
export const WHATS_NEW_MIN_STORIES = 1;

/** Whether the current notes are still recent enough to show. */
export function whatsNewIsFresh(now: Date = new Date()) {
  const published = Date.parse(`${WHATS_NEW_PUBLISHED}T00:00:00+12:00`);
  if (Number.isNaN(published)) return false;
  const elapsed = now.getTime() - published;
  return elapsed >= 0 && elapsed < WHATS_NEW_SHOW_DAYS * 86_400_000;
}

/**
 * Whether to show the card.
 *
 * It was disabled outright on 2026-09-16 because it fired for everybody who had
 * never dismissed it, which put a modal in front of a brand-new educator before
 * they had written anything. Signup to first story is the funnel step worth
 * protecting above all others, so nothing goes in front of it.
 *
 * Re-enabled with that lesson kept rather than forgotten: a release note is
 * only shown to somebody who has actually written a story. A person who has
 * not used the product yet does not need to hear what changed in it. And only
 * while the notes are recent (WHATS_NEW_SHOW_DAYS).
 */
export function shouldShowWhatsNew(
  seenVersion: string | null | undefined,
  storiesWritten: number,
  now: Date = new Date(),
  /**
   * When the account was created. Somebody who joined AFTER these notes were
   * published has nothing to be told is new: all of it is. Until 10 Nov 2026 a
   * new educator who wrote their first story met this card, with six features
   * on it, on the very next page. Leave it out to keep the old behaviour.
   */
  accountCreatedAt?: string | Date | null,
) {
  if (storiesWritten < WHATS_NEW_MIN_STORIES) return false;
  if (!whatsNewIsFresh(now)) return false;
  if (accountCreatedAt) {
    const created = accountCreatedAt instanceof Date ? accountCreatedAt.getTime() : Date.parse(accountCreatedAt);
    const published = Date.parse(`${WHATS_NEW_PUBLISHED}T00:00:00+12:00`);
    if (Number.isFinite(created) && created >= published) return false;
  }
  return seenVersion !== WHATS_NEW_VERSION;
}

export type WhatsNewItem = {
  icon: "quill" | "shield" | "voice" | "photo" | "guides" | "refresh" | "today" | "family" | "centre" | "review" | "group" | "card" | "download";
  title: string;
  body: string;
  /** Where to go and try it. */
  href?: string;
  /** Shown as a small tag when the feature is not on every plan. */
  plan?: string;
};

/**
 * The December 2026 release (3 Dec). Newest first, six at most: the three new
 * things an educator meets this month, then the three most useful from
 * November's card (Download everything, the family link, the centre referral
 * that pays her). The centre line takes its words from lib/offer-wording.ts.
 */
export const WHATS_NEW_ITEMS: WhatsNewItem[] = [
  {
    icon: "shield",
    title: "Your words kept",
    body:
      "Beside each story, one line shows how many of the child's quoted words were kept word for word. If a quote in the story is not in your note, it is flagged so you can check it before you share.",
    href: "/generate",
  },
  {
    icon: "guides",
    title: "End-of-year summaries, one child after another",
    body:
      "In summary season your dashboard shows who is ready for an end-of-year summary. Draft one, then tap Next child and keep going until the whole group is done before the break.",
    href: "/year",
  },
  {
    icon: "centre",
    title: "Show your leader a story",
    body:
      `Send one story to your leader in two taps, straight from the story. They read it beside your note with no account. If your centre wants StoryLoop for the whole team, a centre is ${centreOfferWording(new Date("2026-12-02T12:00:00+13:00")).words}, no card needed.`,
    href: "/history",
  },
  {
    icon: "download",
    title: "Download everything you have written",
    body:
      "On the History page: every story you have saved, in one file. Choose a text file to read and keep, or a spreadsheet file (CSV) with the date, the child, your note, the story, outcomes and next steps. Your stories are yours.",
    href: "/history",
  },
  {
    icon: "family",
    title: "Share a story with the family, and hear back",
    body:
      "Share with family now sits beside Copy on every story. Make a private link for Mum, Dad or Nana: no app and no password. They read the stories you share, with the child's own words left exactly as said, and what they write back comes to you.",
    href: "/history",
  },
  {
    // Kept from September on purpose: it is the one item that pays the reader.
    icon: "centre",
    title: "Get your centre on board",
    body:
      "If your centre subscribes using your code, you get three months of your own plan free. On the free plan they are held for you and applied the moment you start one. Centres now start with at least 30 days free and no card.",
    href: "/support",
  },
];
