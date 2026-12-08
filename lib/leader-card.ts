import { showsOnBoardCard, type WorkRole } from "@/lib/work-role";
import { LEADER_PUSH_ON } from "@/lib/build-switches";
import type { LEADER_PROMPT_TRIGGERS } from "@/lib/analytics/events";

/**
 * "Send this to my leader" (19 Nov 2026): a quiet card, never a pop-up, that
 * appears under a story right after an educator copies it, from her second
 * story on, and offers to send that story to her leader for a quick look
 * through the leader check she already has (components/app/LeaderCheck.tsx;
 * the leader's page carries the centre's free period and one-tap invite).
 *
 * Why: of the routes to a first centre, the research ranked this first: the
 * leader meets StoryLoop through a real story about her own children, with no
 * cold contact. Nobody had ever sent a leader check, and the only way in was a
 * row of buttons she had no reason to look at.
 *
 * Who sees it, all decided here so it can be tested without a database:
 *  - her own story, and she has saved at least two (she has seen what it does);
 *  - someone in no centre, not on a centre plan, and not a leader or owner
 *    herself (the same people as "Get your centre on board", lib/work-role.ts);
 *  - ONCE (release decision, 19 Nov 2026): after it has been offered
 *    LEADER_CARD_MAX_SHOWS times it never comes back, whatever she did;
 *  - never again once she has sent any story to a leader, or said No thanks.
 * It takes the story's one prompt slot (lib/one-prompt.ts), so the review ask
 * never shows beside it. "Offered" and "No thanks" are kept on the server, as
 * page_events rows with her id like the centre card's (lib/work-role-server.ts),
 * so both hold on every device.
 */

export const LEADER_CARD_DISMISSED_EVENT = "leader_card_dismissed";
/** Kept when the server answers "show": how "once" is counted, on every device. */
export const LEADER_CARD_OFFERED_EVENT = "leader_card_offered";
/** The card starts with her second saved story. */
export const LEADER_CARD_MIN_STORIES = 2;
/** How many times it is ever offered: once (release decision, 19 Nov 2026). */
export const LEADER_CARD_MAX_SHOWS = 1;

/**
 * A second way in (3 Dec 2026, F5, switch LEADER_PUSH_ON): the same card,
 * once ever, also when a story is saved, with no copy needed. Every rule
 * above still holds, and the once-ever count is shared, so if the copy
 * already showed it no saved story does. Never a modal, never "pay".
 *
 * The repair (9 Dec 2026): it used to be due only on the story that took her
 * total to EXACTLY three. On a free educator's first and second story of a
 * month the upgrade prompt has the screen and outranks it (lib/one-prompt.ts),
 * so it was offered to nobody (0 of 2 chances, 3 to 8 Dec). It is now due on
 * every story saved from her third on ("third_story" at three,
 * "later_story" after), but only on a save where no wall, next-story card or
 * upgrade prompt has the screen: then it does not even ask the server, so the
 * once-ever offer is not used up, and it waits for her next saved story. The
 * order of the prompts is unchanged.
 */
export type LeaderCardTrigger = (typeof LEADER_PROMPT_TRIGGERS)[number];
/** The card is due on saved stories from this many on. */
export const LEADER_CARD_THIRD_STORY = 3;
/** The triggers that come from a saved story rather than a copy: LEADER_PUSH_ON only. */
const PUSH_TRIGGERS: readonly LeaderCardTrigger[] = ["third_story", "later_story"];

/** The card's first line, by what brought it. Pure. */
export function leaderCardHeading(trigger: LeaderCardTrigger): string {
  return trigger === "third_story" ? "Three stories in. Want your leader to see one?" : "Want your leader to see this one?";
}

/**
 * Whether the story just saved brings the card, and why: the switch is on,
 * her saved total (at page load, plus the stories saved on this page) is three
 * or more, and nothing that outranks the card (the wall, the next-story card,
 * the upgrade prompt) has the screen on this save. "third_story" at exactly
 * three, "later_story" above; null when it is not due. Pure.
 */
export function leaderCardDue(totalAtLoad: number, savedThisPage: number, screenTaken: boolean, pushOn: boolean = LEADER_PUSH_ON): LeaderCardTrigger | null {
  const total = totalAtLoad + savedThisPage;
  if (!pushOn || screenTaken || total < LEADER_CARD_THIRD_STORY) return null;
  return total === LEADER_CARD_THIRD_STORY ? "third_story" : "later_story";
}

/**
 * The card arrives WITH the story (RR-1, second pass, 9 Dec 2026). It used to be
 * asked for after the story was on screen and was put in above it a server round
 * trip later, so on a phone the story she had started reading jumped down by
 * 190 to 270 px. Now, while the story is being written, the page asks the server
 * once whether she could have the card ("eligible": it records nothing), and keeps
 * the answer. At the save the card is due only if that answer was yes; if it has
 * not arrived yet, there is no card on this save and the offer waits for her next
 * one. So the story is never delayed and never moves.
 *
 * "unknown": not asked on this page (or the request failed, so the next save may
 * ask again); "asking": sent, no answer yet; "yes": the server said yes; "no": one
 * of the card's rules said no (an error is not a no: leaderServerAnswer below).
 */
export type LeaderEligibility = "unknown" | "asking" | "yes" | "no";

/**
 * When a story starts being written: which trigger to ask "eligible" about, or
 * null not to ask. Asks only with the switch on, the account loaded, no card
 * answer yet on this page, no rule "no" from the server on this page, and her
 * total after this story at three or more (the same rule as leaderCardDue, with
 * this story counted). Third pass (R2, 9 Dec 2026): a "yes" from an earlier
 * writing is never reused, so each writing asks for itself (leaderAskOnWrite).
 * Fourth pass (R7, 9 Dec 2026): not while a copy card's check is still on its way. That check may be
 * keeping the once-ever offer right now; an eligible read sent beside it can say yes before the offer is
 * kept, the next story paints with the card, its own check gets a rule no and the card is withdrawn,
 * moving her story. So a writing started while a copy check is out brings no card. Pure.
 */
export function leaderEligibilityAsk(input: { totalAtLoad: number | null; savedThisPage: number; answered: boolean; eligibility: LeaderEligibility; copyChecking?: boolean; pushOn?: boolean }): LeaderCardTrigger | null {
  if (input.totalAtLoad === null || input.answered || input.copyChecking || input.eligibility === "no") return null;
  return leaderCardDue(input.totalAtLoad, input.savedThisPage + 1, false, input.pushOn ?? LEADER_PUSH_ON);
}

/** At the save: the card comes with this story only when it is due AND the server already said yes. Pure. */
export function leaderCardWithStory(due: LeaderCardTrigger | null, eligibility: LeaderEligibility): LeaderCardTrigger | null {
  return due && eligibility === "yes" ? due : null;
}

/**
 * Third pass (9 Dec 2026). The rules the owner set for this path, in one place:
 *  A. a saved-story card is on screen from the first paint of its story or not at all; never put in
 *     later, never back for a story that left the screen and returned;
 *  B. offered once ever: after No thanks, or once shown, nothing paints it again;
 *  C. a card on screen is taken away only by the server's RULE saying no, never by an error;
 *  D. the "eligible" answer used for a story was asked for THAT story's writing;
 *  E. nothing changes for anyone not eligible, and with LEADER_PUSH_ON off none of this runs.
 */

/**
 * The server's answer, read the same way everywhere (rule C, R3). "yes": show; "no": a RULE said no
 * (the route marks it with final: true, LEADER_RULE_NO); "error": anything else (a refused or failed
 * request, a lapsed sign-in, the rate limit, a read or insert that failed). An error is not an answer. Pure.
 */
export type LeaderServerAnswer = "yes" | "no" | "error";
/** The body the route sends only when one of the card's rules says no (never for an error). */
export const LEADER_RULE_NO = { show: false, final: true } as const;

export function leaderServerAnswer(ok: boolean, body: unknown): LeaderServerAnswer {
  if (!ok || !body || typeof body !== "object") return "error";
  const answer = body as Record<string, unknown>;
  if (answer.show === true) return "yes";
  return answer.show === LEADER_RULE_NO.show && answer.final === LEADER_RULE_NO.final ? "no" : "error";
}

/**
 * The copy card's answer, after the server was asked (R8, fourth pass, 9 Dec 2026). "show": a yes;
 * "declined": one of the card's rules said no, so the page counts the card as answered; "ask_again":
 * the check failed (a refused or failed request, a lapsed sign-in, the rate limit). That is not an
 * answer: nothing shows, the page is not marked answered, so her next saved story may still ask.
 * With LEADER_PUSH_ON off an error declines, exactly as before (rule E). Pure.
 */
export type LeaderCopyOutcome = "show" | "declined" | "ask_again";

export function leaderCopyOutcome(answer: LeaderServerAnswer, pushOn: boolean = LEADER_PUSH_ON): LeaderCopyOutcome {
  if (answer === "yes") return "show";
  return answer === "no" || !pushOn ? "declined" : "ask_again";
}

/**
 * R6 (third pass): a card painted with its story whose check never landed (offline right after the save,
 * a server error) sends check once more after this long, so the once-ever offer is kept, then gives up
 * quietly. No database constraint: the route counts, then keeps, as before.
 */
export const LEADER_CHECK_RETRY_MS = 4000;

/**
 * The page's "eligible" state, tagged with the writing it was asked for (rule D, R2 third pass).
 * `writing` counts the stories started on this page. The page only stores the value; these rules
 * decide everything. LC2-2: a yes that went unused (another prompt had the screen) used to be kept
 * for the rest of the page, so after she sent a story to her leader from the row button a later
 * story painted the card on that old yes, check said no, and the story jumped.
 */
export type LeaderAsk = { state: LeaderEligibility; writing: number };
export const LEADER_ASK_START: LeaderAsk = { state: "unknown", writing: 0 };

/**
 * A writing starts (or the account loads while it runs): what to send, if anything, and the state.
 * A rule "no" stays for the page. A writing already asked about is not asked twice. Anything left
 * from an earlier writing (a yes, or an answer still on its way) is replaced by a fresh ask. Pure.
 */
export function leaderAskOnWrite(previous: LeaderAsk, writing: number, trigger: LeaderCardTrigger | null): { next: LeaderAsk; ask: LeaderCardTrigger | null } {
  if (previous.state === "no") return { next: previous, ask: null };
  if (previous.writing === writing && previous.state !== "unknown") return { next: previous, ask: null };
  return trigger ? { next: { state: "asking", writing }, ask: trigger } : { next: { state: "unknown", writing }, ask: null };
}

/**
 * An "eligible" answer arrives for `writing`. It is kept only while that writing is still waiting
 * for it: an answer for an older writing, or one that arrives after its story was saved, is dropped,
 * never kept for the next story. A rule "no" is kept for the page; an error goes back to not asked. Pure.
 */
export function leaderAskAnswered(current: LeaderAsk, writing: number, answer: LeaderServerAnswer): LeaderAsk {
  if (current.state !== "asking" || current.writing !== writing) return current;
  return { state: answer === "yes" ? "yes" : answer === "no" ? "no" : "unknown", writing };
}

/**
 * At the save of `writing`: the card comes with the story only when it is due and THIS writing's
 * answer is yes. Then the writing is closed: a yes that went unused and an answer still on its way
 * go back to not asked, so the next writing asks again; a rule "no" stays. Pure.
 */
export function leaderAskAtSave(current: LeaderAsk, writing: number, due: LeaderCardTrigger | null): { withStory: LeaderCardTrigger | null; next: LeaderAsk } {
  const withStory = current.writing === writing ? leaderCardWithStory(due, current.state) : null;
  return { withStory, next: current.state === "no" ? current : { state: "unknown", writing } };
}

/** What the leader card has said for one story on this page (lib/one-prompt.ts LeaderAnswer). */
type CardAnswer = "unknown" | "shown" | "declined";

/**
 * What the card has said for this story, for the page's bookkeeping (the review ask, R1 third pass).
 * With the switch on, once a card has been shown on this page no card shows again (rule B), so a story
 * the card was never asked about counts as declined: a copy of it may count toward the review ask at
 * once, as it did a round trip later before. With the switch off: exactly as before. Pure.
 */
export function leaderAnswerOnPage(answers: ReadonlyMap<string, CardAnswer>, storyId: string, pushOn: boolean = LEADER_PUSH_ON, seenOnDevice: boolean = false): CardAnswer {
  const own = answers.get(storyId);
  if (own) return own;
  // R9 (fourth pass): a card already painted for her on this device counts like one shown on this page.
  return pushOn && (seenOnDevice || [...answers.values()].includes("shown")) ? "declined" : "unknown";
}

/**
 * R9 (fourth pass, 9 Dec 2026, F2): once ever, on the same device, even when the server never kept the
 * offer. If a painted card's check and its one retry both fail (offline), no leader_card_offered row is
 * written and the server would offer the card again on a later visit. So when a card paints, a flag is
 * kept in this browser for her account, and while it is set the page sends no ask of either kind
 * (no eligible read, no copy check). localStorage can be missing, blocked or full: then nothing is read
 * or kept and the page goes on as before (the server's row stays the rule). With LEADER_PUSH_ON off
 * nothing is read or written. Pure apart from the storage passed in (the browser's by default).
 */
export const LEADER_CARD_SEEN_KEY = "storyloop_leader_card_shown_";
type SeenStore = Pick<Storage, "getItem" | "setItem">;

export function leaderCardSeenKey(userId: string): string {
  return `${LEADER_CARD_SEEN_KEY}${userId}`;
}

function deviceStore(): SeenStore | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null;
  }
}

export function leaderCardSeenHere(userId: string | null | undefined, pushOn: boolean = LEADER_PUSH_ON, store: () => SeenStore | null = deviceStore): boolean {
  if (!pushOn || !userId) return false;
  try {
    return store()?.getItem(leaderCardSeenKey(userId)) === "1";
  } catch {
    return false;
  }
}

export function markLeaderCardSeen(userId: string | null | undefined, pushOn: boolean = LEADER_PUSH_ON, store: () => SeenStore | null = deviceStore): void {
  if (!pushOn || !userId) return;
  try {
    store()?.setItem(leaderCardSeenKey(userId), "1");
  } catch {
    // Blocked or full: the server's offer row is still the rule.
  }
}

/**
 * How the card is mounted under the story on screen (rule A, R1 third pass), or null for no card.
 *  - "with_story": a saved-story card on its story's first paint, with the server's yes in hand. It is
 *    in the page from its first frame, or (if the screen is not free in that frame) never.
 *  - "ask": the copy card: asks the server first and shows only on a yes, as it does live today.
 *  - "silent": the card has already answered for this story (shown, No thanks or declined), or a card
 *    was shown on this page: it renders nothing and asks nothing. So a remount (her story put back
 *    after the free-limit wall turned down Generate or Regenerate) never paints, and never asks and
 *    paints a round trip later.
 * The card's own state keeps a card that is already on screen there; only a fresh mount reads the mode.
 * With the switch off: the copy card only, always "ask", exactly as before. Pure.
 */
export type LeaderCardMode = "with_story" | "ask" | "silent";

export function leaderCardMount(input: {
  storyId: string;
  copied: boolean;
  due: { id: string; trigger: LeaderCardTrigger };
  answer: CardAnswer;
  pushOn?: boolean;
}): { trigger: LeaderCardTrigger; mode: LeaderCardMode } | null {
  if (!input.storyId) return null;
  if (!(input.pushOn ?? LEADER_PUSH_ON)) return input.copied ? { trigger: "copy", mode: "ask" } : null;
  const saved = input.due.id === input.storyId;
  if (!input.copied && !saved) return null;
  const trigger: LeaderCardTrigger = input.copied ? "copy" : input.due.trigger;
  if (input.answer !== "unknown") return { trigger, mode: "silent" };
  return { trigger, mode: input.copied ? "ask" : "with_story" };
}

export type LeaderCardFacts = {
  /** The story she copied is one of her own saved stories. */
  storyIsHers: boolean;
  /** How many stories she has saved. */
  stories: number;
  inCentre: boolean;
  centrePlan: boolean;
  role: WorkRole | null;
  /** She said No thanks to the card. */
  dismissed: boolean;
  /** She has made a leader check before, for any story. */
  sentBefore: boolean;
  /** How many times the card has been offered to her before. */
  offeredBefore: number;
  /** What brought the card: a copy (the default) or a saved story from her third on (F5). */
  trigger?: LeaderCardTrigger;
  /** LEADER_PUSH_ON, passed in tests. */
  pushOn?: boolean;
};

/** Whether the card shows after this copy. Pure. */
export function showsLeaderCard(facts: LeaderCardFacts): boolean {
  if (!facts.storyIsHers || facts.stories < LEADER_CARD_MIN_STORIES) return false;
  if (facts.trigger && PUSH_TRIGGERS.includes(facts.trigger) && (!(facts.pushOn ?? LEADER_PUSH_ON) || facts.stories < LEADER_CARD_THIRD_STORY)) return false;
  if (facts.dismissed || facts.sentBefore) return false;
  if (!(facts.offeredBefore < LEADER_CARD_MAX_SHOWS)) return false;
  return showsOnBoardCard({ role: facts.role, inCentre: facts.inCentre, centrePlan: facts.centrePlan });
}

/**
 * What the browser may ask for. Anything else is refused. "eligible" (RR-1) is
 * asked while a story is being written, so there is no story id yet; it is only
 * for the saved-story triggers (the copy card asks with "check" as before). Pure.
 */
export function readLeaderCardRequest(body: unknown):
  | { action: "check"; storyId: string; trigger: LeaderCardTrigger }
  | { action: "eligible"; trigger: LeaderCardTrigger }
  | { action: "dismiss" }
  | { action: "billing" }
  | null {
  const input = body && typeof body === "object" ? (body as Record<string, unknown>) : {};
  if (input.action === "dismiss") return { action: "dismiss" };
  if (input.action === "billing") return { action: "billing" };
  if (input.action === "eligible") {
    const trigger = PUSH_TRIGGERS.find((push) => push === input.trigger);
    return trigger ? { action: "eligible", trigger } : null;
  }
  if (input.action === "check" && typeof input.storyId === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(input.storyId)) {
    return { action: "check", storyId: input.storyId.toLowerCase(), trigger: PUSH_TRIGGERS.find((push) => push === input.trigger) ?? "copy" };
  }
  return null;
}

/**
 * The quiet line under the Educator plan on Billing (F5): "Your centre can
 * pay for this." The only place in the product the push says "pay", and only
 * where she is already thinking about paying. Shown to the same people as the
 * card (showsOnBoardCard), while LEADER_PUSH_ON, and only with a story of
 * hers to send (the link opens that story's leader check in History). Pure.
 */
export const BILLING_CENTRE_LINE = "Your centre can pay for this. Send your leader one story and they can start the whole team free.";

export function billingCentreLine(input: { role: WorkRole | null; inCentre: boolean; centrePlan: boolean; newestStoryId: string | null; pushOn?: boolean }): { href: string } | null {
  if (!(input.pushOn ?? LEADER_PUSH_ON) || !input.newestStoryId) return null;
  if (!showsOnBoardCard({ role: input.role, inCentre: input.inCentre, centrePlan: input.centrePlan })) return null;
  return { href: `/history#leader-${input.newestStoryId}` };
}
