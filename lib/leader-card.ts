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

/** What the browser may ask for. Anything else is refused. Pure. */
export function readLeaderCardRequest(body: unknown):
  | { action: "check"; storyId: string; trigger: LeaderCardTrigger }
  | { action: "dismiss" }
  | { action: "billing" }
  | null {
  const input = body && typeof body === "object" ? (body as Record<string, unknown>) : {};
  if (input.action === "dismiss") return { action: "dismiss" };
  if (input.action === "billing") return { action: "billing" };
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
