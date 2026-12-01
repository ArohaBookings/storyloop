import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import {
  LEADER_CARD_DISMISSED_EVENT,
  LEADER_CARD_MAX_SHOWS,
  LEADER_CARD_MIN_STORIES,
  LEADER_CARD_OFFERED_EVENT,
  readLeaderCardRequest,
  showsLeaderCard,
  type LeaderCardFacts,
} from "../lib/leader-card";

/**
 * "Send this to my leader" (19 Nov 2026): who sees the quiet card after a copy.
 * Written as people: the card is for an educator in no centre who has written
 * at least two stories, and for nobody else; it is offered once ever, and
 * never again after No thanks or after she has sent a story to a leader.
 */

const writer: LeaderCardFacts = { storyIsHers: true, stories: 2, inCentre: false, centrePlan: false, role: "educator", dismissed: false, sentBefore: false, offeredBefore: 0 };

test("an educator in no centre sees it from her second story", () => {
  assert.equal(LEADER_CARD_MIN_STORIES, 2);
  assert.equal(showsLeaderCard(writer), true);
  assert.equal(showsLeaderCard({ ...writer, stories: 14 }), true);
  assert.equal(showsLeaderCard({ ...writer, role: null }), true, "she has not answered the role question");
  assert.equal(showsLeaderCard({ ...writer, role: "student" }), true);
});

test("never on her first story", () => {
  assert.equal(showsLeaderCard({ ...writer, stories: 1 }), false);
  assert.equal(showsLeaderCard({ ...writer, stories: 0 }), false);
});

test("never for someone else's story", () => {
  assert.equal(showsLeaderCard({ ...writer, storyIsHers: false }), false);
});

test("never for a leader or owner, or anyone already in a centre or on a centre plan", () => {
  assert.equal(showsLeaderCard({ ...writer, role: "leader" }), false);
  assert.equal(showsLeaderCard({ ...writer, role: "owner" }), false);
  assert.equal(showsLeaderCard({ ...writer, inCentre: true }), false);
  assert.equal(showsLeaderCard({ ...writer, centrePlan: true }), false);
});

test("gone for good after No thanks, or once she has sent any story to a leader", () => {
  assert.equal(showsLeaderCard({ ...writer, dismissed: true }), false);
  assert.equal(showsLeaderCard({ ...writer, sentBefore: true }), false);
});

test("offered once ever (release decision, 19 Nov 2026): whatever she did with it, it does not come back", () => {
  assert.equal(LEADER_CARD_MAX_SHOWS, 1);
  assert.equal(showsLeaderCard({ ...writer, offeredBefore: 1 }), false);
  assert.equal(showsLeaderCard({ ...writer, offeredBefore: 7, stories: 30 }), false);
  assert.equal(showsLeaderCard({ ...writer, offeredBefore: 0, stories: 30 }), true, "a long-time writer who has never been offered it sees it");
});

test("the browser may only ask about one story by id, or say No thanks", () => {
  assert.deepEqual(readLeaderCardRequest({ action: "check", storyId: "0F6C9A52-1B2C-4D3E-8F90-1234567890AB" }), { action: "check", storyId: "0f6c9a52-1b2c-4d3e-8f90-1234567890ab", trigger: "copy" });
  assert.deepEqual(readLeaderCardRequest({ action: "dismiss" }), { action: "dismiss" });
  assert.equal(readLeaderCardRequest({ action: "check", storyId: "sample-story-1" }), null);
  assert.equal(readLeaderCardRequest({ action: "check" }), null);
  assert.equal(readLeaderCardRequest({ action: "send", storyId: "0f6c9a52-1b2c-4d3e-8f90-1234567890ab" }), null);
  assert.equal(readLeaderCardRequest(null), null);
  assert.equal(readLeaderCardRequest("dismiss"), null);
});

test("the server answers from her own account and keeps No thanks with her id only", () => {
  const route = readFileSync(new URL("../app/api/leader-card/route.ts", import.meta.url), "utf8");
  assert.match(route, /auth\.getUser\(\)/);
  assert.match(route, /\.eq\("user_id", user\.id\)/);
  assert.match(route, /event_type: LEADER_CARD_DISMISSED_EVENT/);
  assert.match(route, /metadata: \{\}/, "No thanks stores nothing but that it was said");
  assert.match(route, /consumeRateLimit\(\{ scope: "leader-card"/);
  assert.equal(LEADER_CARD_DISMISSED_EVENT, "leader_card_dismissed");
  // "Once" is counted on the server from her own rows, and kept BEFORE the card is shown.
  assert.equal(LEADER_CARD_OFFERED_EVENT, "leader_card_offered");
  assert.match(route, /\.eq\("user_id", user\.id\)\.eq\("event_type", LEADER_CARD_OFFERED_EVENT\)/);
  assert.match(route, /offeredBefore: offered\.count \?\? 0/);
  const keep = route.indexOf("event_type: LEADER_CARD_OFFERED_EVENT");
  assert.ok(keep > 0 && keep < route.indexOf("NextResponse.json({ show: true }"), "the offer is kept before the answer");
  assert.match(route, /metadata: \{ story_id: ask\.storyId, trigger: ask\.trigger \}/, "the offer keeps the story's id and what brought it, nothing else (F5)");
  assert.match(route, /if \(keepError\) \{[\s\S]*?return hide\(\);/, "an offer that cannot be kept is not shown");
  const card = readFileSync(new URL("../components/app/LeaderCard.tsx", import.meta.url), "utf8");
  // A quiet card in the page: no dialog, no overlay, no fixed position.
  assert.equal(/role="dialog"|aria-modal|fixed inset|position: ?"fixed"/.test(card), false);
  // Events carry the story's id, the trigger and the choice only (F5: funnel steps, 3 Dec 2026).
  for (const call of card.match(/trackEvent\([^)]*\)/g) ?? []) assert.match(call, /^trackEvent\("leader_prompt_(shown|tap)", \{ story_id: storyId, trigger: (why|askedWith)(, choice: "(send|no)")? \}\)$/);
  // It never talks about pausing or cancelling (Billing only).
  assert.equal(/pause|cancel/i.test(card.replace(/\/\*[\s\S]*?\*\//g, "")), false);
});

test("the card takes the story's one prompt slot: it does not even ask while another card holds it", () => {
  const card = readFileSync(new URL("../components/app/LeaderCard.tsx", import.meta.url), "utf8");
  assert.match(card, /if \(!storyId \|\| !canShow \|\| asked\.current === storyId\) return;/);
  assert.match(card, /shown\.current\?\.\(\);/);
  assert.match(card, /if \(!show \|\| !canShow\) return null;/, "and it stays out of sight if another card took the slot first");
  // Send: the card leaves first, then the page moves, so the leader check lands with its heading on screen.
  assert.match(card, /setShow\(false\);\s*\/\/[^\n]*\n\s*\/\/[^\n]*\n\s*window\.requestAnimationFrame\(\(\) => window\.requestAnimationFrame\(\(\) => onSend\(\)\)\);/);
  const page = readFileSync(new URL("../app/(app)/generate/page.tsx", import.meta.url), "utf8");
  assert.match(page, /canShow=\{mayShowPrompt\("leader_card", promptScreen\)\}/);
  assert.match(page, /claimSlot\("leader_card", storyId\);/);
  assert.match(page, /onDeclined=\{\(\) => leaderDeclined\(storyId\)\}/);
  // The review ask under the story gives way while the card holds the slot, and so does the price reminder line.
  assert.match(page, /hidden=\{loading \|\| !story \|\| !mayShowPrompt\("review_ask", promptScreen\)\}/);
  assert.match(page, /mayShowPrompt\("price_reminder", promptScreen\) && !checkoutReturn && <PriceReminder/);
});

// ---- F5, 3 Dec 2026: the third-story way in and Billing's centre line (switch LEADER_PUSH_ON). ----
import { BILLING_CENTRE_LINE, billingCentreLine, isThirdStory, LEADER_CARD_THIRD_STORY, leaderCardHeading } from "../lib/leader-card";
import { LEADER_PUSH_ON } from "../lib/build-switches";

const third: LeaderCardFacts = { ...writer, stories: 3, trigger: "third_story", pushOn: true };

test("F5: her third saved story brings the card with no copy, once", () => {
  assert.equal(LEADER_CARD_THIRD_STORY, 3);
  assert.equal(isThirdStory(2, 1, true), true, "two before the page, one saved here");
  assert.equal(isThirdStory(0, 3, true), true, "three saved on this page");
  assert.equal(isThirdStory(2, 2, true), false, "the fourth story never brings it");
  assert.equal(isThirdStory(1, 1, true), false);
  assert.equal(showsLeaderCard(third), true);
  assert.equal(showsLeaderCard({ ...third, stories: 2 }), false, "the server's own count must say three");
  assert.equal(showsLeaderCard({ ...third, offeredBefore: 1 }), false, "never twice: if the copy showed it, the third story does not");
  assert.equal(showsLeaderCard({ ...third, inCentre: true }), false, "never in a centre");
  assert.equal(showsLeaderCard({ ...third, centrePlan: true }), false);
  assert.equal(showsLeaderCard({ ...third, role: "leader" }), false, "never for a leader");
  assert.equal(showsLeaderCard({ ...third, dismissed: true }), false, "never after No thanks");
  assert.equal(showsLeaderCard({ ...third, sentBefore: true }), false);
});

test("F5: the words are calm, ask once, and never say pay", () => {
  assert.equal(leaderCardHeading("third_story"), "Three stories in. Want your leader to see one?");
  assert.equal(leaderCardHeading("copy"), "Want your leader to see this one?", "the copy card reads as before");
  const card = readFileSync("components/app/LeaderCard.tsx", "utf8");
  for (const words of [leaderCardHeading("third_story"), card]) assert.doesNotMatch(words, /\bpay\b/i, "the prompt never says pay");
  assert.doesNotMatch(card, /fixed inset-0|role="dialog"|aria-modal/, "never a modal");
  assert.match(card, /trackEvent\("leader_prompt_shown", \{ story_id: storyId, trigger: why \}\)/);
  assert.match(card, /trackEvent\("leader_prompt_tap", \{ story_id: storyId, trigger: askedWith, choice: "send" \}\)/);
  assert.doesNotMatch(card, /ui_action/, "funnel steps, not the consent-gated ui_action");
});

test("F5: the request carries what brought the card, and only two answers", () => {
  const id = "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee";
  assert.deepEqual(readLeaderCardRequest({ action: "check", storyId: id, trigger: "third_story" }), { action: "check", storyId: id, trigger: "third_story" });
  assert.deepEqual(readLeaderCardRequest({ action: "check", storyId: id }), { action: "check", storyId: id, trigger: "copy" });
  assert.deepEqual(readLeaderCardRequest({ action: "check", storyId: id, trigger: "anything" }), { action: "check", storyId: id, trigger: "copy" });
  assert.deepEqual(readLeaderCardRequest({ action: "billing" }), { action: "billing" });
  const route = readFileSync("app/api/leader-card/route.ts", "utf8");
  assert.match(route, /trigger: ask\.trigger,\n\s*\}\);/);
  assert.match(route, /metadata: \{ story_id: ask\.storyId, trigger: ask\.trigger \}/);
});

test("F5: Billing's centre line, for the same people as the card, linking her newest story", () => {
  const base = { role: "educator" as const, inCentre: false, centrePlan: false, newestStoryId: "s1", pushOn: true };
  assert.deepEqual(billingCentreLine(base), { href: "/history#leader-s1" });
  assert.equal(billingCentreLine({ ...base, newestStoryId: null }), null, "no story yet: nothing to send");
  assert.equal(billingCentreLine({ ...base, inCentre: true }), null);
  assert.equal(billingCentreLine({ ...base, centrePlan: true }), null);
  assert.equal(billingCentreLine({ ...base, role: "owner" }), null);
  assert.match(BILLING_CENTRE_LINE, /^Your centre can pay for this\./);
  const billing = readFileSync("app/(app)/billing/page.tsx", "utf8");
  assert.match(billing, /\{LEADER_PUSH_ON && plan\.key === "educator" && centreLine && \(/, "under the Educator plan only");
  assert.match(billing, /trackEvent\("billing_centre_line_tap", \{ plan: currentPlan \}\)/);
});

test("LEADER_PUSH_ON off: no third-story card, no Billing line, the copy card as before", () => {
  assert.equal(typeof LEADER_PUSH_ON, "boolean");
  assert.equal(isThirdStory(2, 1, false), false);
  assert.equal(showsLeaderCard({ ...third, pushOn: false }), false);
  assert.equal(showsLeaderCard({ ...writer, pushOn: false }), true, "the copy card does not read the switch");
  assert.equal(billingCentreLine({ role: "educator", inCentre: false, centrePlan: false, newestStoryId: "s1", pushOn: false }), null);
  const page = readFileSync("app/(app)/generate/page.tsx", "utf8");
  assert.match(page, /\{storyId && \(packBesideCopy === storyId \|\| \(LEADER_PUSH_ON && thirdStoryId === storyId\)\) && !loading && \(/);
  assert.match(readFileSync("app/(app)/billing/page.tsx", "utf8"), /if \(LEADER_PUSH_ON\) \{\n\s*fetch\("\/api\/leader-card"/);
});
