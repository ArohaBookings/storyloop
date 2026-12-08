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
  // Pin replaced 9 Dec 2026 (R10, fourth pass; F1): the R4 pin counted the literal text of a yes and passed with an
  // early `{ show }` that skipped keeping the offer. "Kept before answering" is now tested on the route's behaviour
  // (see "R10" below); this test keeps only what the offer row holds.
  assert.match(route, /metadata: \{ story_id: ask\.storyId, trigger: ask\.trigger \}/, "the offer keeps the story's id and what brought it, nothing else (F5)");
  assert.match(route, /if \(keepError\) \{[\s\S]*?return hide\(\);/, "an offer that cannot be kept is not shown");
  const card = readFileSync(new URL("../components/app/LeaderCard.tsx", import.meta.url), "utf8");
  // A quiet card in the page: no dialog, no overlay, no fixed position.
  assert.equal(/role="dialog"|aria-modal|fixed inset|position: ?"fixed"/.test(card), false);
  // Events carry the story's id, the trigger and the choice only (F5: funnel steps, 3 Dec 2026).
  // Pin changed 9 Dec 2026 (R5, third pass): leader_prompt_withdrawn joins, with the same two keys.
  for (const call of card.match(/trackEvent\([^)]*\)/g) ?? []) assert.match(call, /^trackEvent\("leader_prompt_(shown|tap|withdrawn)", \{ story_id: storyId, trigger: (why|askedWith)(, choice: "(send|no)")? \}\)$/);
  // It never talks about pausing or cancelling (Billing only).
  assert.equal(/pause|cancel/i.test(card.replace(/\/\*[\s\S]*?\*\//g, "")), false);
});

test("the card takes the story's one prompt slot: it does not even ask while another card holds it", () => {
  const card = readFileSync(new URL("../components/app/LeaderCard.tsx", import.meta.url), "utf8");
  // Pin changed 9 Dec 2026 (R1, third pass): the guard no longer waits on canShow for every mode (a saved-story card
  // decides in its first frame); the copy card still waits for the slot before it asks.
  assert.match(card, /if \(!storyId \|\| asked\.current === storyId\) return;/);
  // Pin changed 9 Dec 2026 (R7, fourth pass): the copy card tells the page its check is out just before it sends it.
  assert.match(card, /if \(!canShow\) return;\n\s*asked\.current = storyId;\n\s*setAskedWith\(why\);\n\s*\/\/[^\n]*\n\s*checking\.current\?\.\(true\);\n\s*fetch\("\/api\/leader-card"/, "the copy card does not even ask while another card holds the slot");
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
import { BILLING_CENTRE_LINE, billingCentreLine, leaderCardDue, LEADER_CARD_THIRD_STORY, leaderCardHeading } from "../lib/leader-card";
import { LEADER_PROMPT_TRIGGERS, sanitizeEventMetadata } from "../lib/analytics/events";
import { LEADER_PUSH_ON } from "../lib/build-switches";

const third: LeaderCardFacts = { ...writer, stories: 3, trigger: "third_story", pushOn: true };

test("F5: her third saved story brings the card with no copy, once", () => {
  assert.equal(LEADER_CARD_THIRD_STORY, 3);
  assert.equal(leaderCardDue(2, 1, false, true), "third_story", "two before the page, one saved here");
  assert.equal(leaderCardDue(0, 3, false, true), "third_story", "three saved on this page");
  assert.equal(leaderCardDue(1, 1, false, true), null, "two stories: not yet");
  assert.equal(leaderCardDue(0, 0, false, true), null);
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
  assert.equal(leaderCardDue(2, 1, false, false), null);
  assert.equal(leaderCardDue(5, 1, false, false), null, "and no later story either");
  assert.equal(showsLeaderCard({ ...third, trigger: "later_story", stories: 6, pushOn: false }), false);
  assert.equal(showsLeaderCard({ ...third, pushOn: false }), false);
  assert.equal(showsLeaderCard({ ...writer, pushOn: false }), true, "the copy card does not read the switch");
  assert.equal(billingCentreLine({ role: "educator", inCentre: false, centrePlan: false, newestStoryId: "s1", pushOn: false }), null);
  const page = readFileSync("app/(app)/generate/page.tsx", "utf8");
  // Pin changed 9 Dec 2026 (R1, third pass): the mount is decided by leaderCardMount, which reads the switch (tested below).
  assert.match(page, /\{leaderMount && !loading && \(/);
  assert.match(readFileSync("app/(app)/billing/page.tsx", "utf8"), /if \(LEADER_PUSH_ON\) \{\n\s*fetch\("\/api\/leader-card"/);
});

// ---- The repair, 9 Dec 2026: the card was offered to nobody (0 of 2 third stories, 3 to 8 Dec) because
// it was due only at exactly three, and on a free educator's first and second story of a month the
// upgrade prompt has the screen. It is now due on every saved story from her third on, never while a
// prompt that outranks it has the screen; once ever, on the server, as before. ----
import { PROMPT_ORDER } from "../lib/one-prompt";

test("repair: due on every saved story from her third on, third_story at three, later_story after", () => {
  assert.equal(leaderCardDue(3, 1, false, true), "later_story", "her fourth story");
  assert.equal(leaderCardDue(5, 1, false, true), "later_story", "a paying educator with five stories, on her next save");
  assert.equal(leaderCardDue(0, 4, false, true), "later_story", "four saved on this page");
  assert.equal(leaderCardDue(400, 1, false, true), "later_story");
  assert.equal(leaderCardDue(2, 1, false, true), "third_story", "exactly three keeps its own trigger and heading");
});

test("repair: never while the wall, the next-story card or the upgrade prompt has the screen, so it waits", () => {
  assert.equal(leaderCardDue(2, 1, true, true), null, "third-ever story is her first of the month: the upgrade prompt wins, nothing asked");
  assert.equal(leaderCardDue(3, 1, true, true), null, "second of the month: 1 free story left wins too");
  assert.equal(leaderCardDue(4, 1, false, true), "later_story", "her next save with the screen free brings it");
  assert.deepEqual([...PROMPT_ORDER], ["wall", "next_story", "upgrade", "leader_card", "review_ask", "price_reminder"], "the order of the prompts is unchanged");
});

test("repair: later_story is allowed end to end and keeps every other rule", () => {
  const later: LeaderCardFacts = { ...writer, stories: 6, trigger: "later_story", pushOn: true };
  assert.equal(showsLeaderCard(later), true);
  assert.equal(showsLeaderCard({ ...later, stories: 2 }), false, "the server's own count must say three or more");
  assert.equal(showsLeaderCard({ ...later, offeredBefore: 1 }), false, "once ever, shared with the copy and the third story");
  assert.equal(showsLeaderCard({ ...later, dismissed: true }), false, "never after No thanks");
  assert.equal(showsLeaderCard({ ...later, sentBefore: true }), false, "never after she has sent a story to a leader");
  assert.equal(showsLeaderCard({ ...later, inCentre: true }), false, "never in a centre");
  assert.equal(showsLeaderCard({ ...later, centrePlan: true }), false, "never on a centre plan");
  assert.equal(showsLeaderCard({ ...later, role: "leader" }), false, "never for a leader");
  assert.equal(showsLeaderCard({ ...later, role: "owner" }), false, "never for an owner");
  assert.equal(showsLeaderCard({ ...later, storyIsHers: false }), false);
  assert.equal(leaderCardHeading("later_story"), "Want your leader to see this one?");
  assert.doesNotMatch(leaderCardHeading("later_story"), /\bpay\b/i);
  const id = "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee";
  assert.deepEqual(readLeaderCardRequest({ action: "check", storyId: id, trigger: "later_story" }), { action: "check", storyId: id, trigger: "later_story" });
  assert.deepEqual([...LEADER_PROMPT_TRIGGERS], ["copy", "third_story", "later_story"]);
  assert.deepEqual(sanitizeEventMetadata("leader_prompt_shown", { story_id: id, trigger: "later_story" }), { story_id: id, trigger: "later_story" }, "the event allow-list keeps it");
  assert.deepEqual(sanitizeEventMetadata("leader_prompt_tap", { story_id: id, trigger: "later_story", choice: "no" }), { story_id: id, trigger: "later_story", choice: "no" });
  assert.deepEqual(sanitizeEventMetadata("leader_prompt_shown", { story_id: id, trigger: "fifth_story" }), { story_id: id }, "anything else is dropped");
});

test("repair: the page asks only on a free screen, and stops once the server has answered", () => {
  const page = readFileSync("app/(app)/generate/page.tsx", "utf8");
  assert.match(page, /leaderCardDue\(accountAtLoad\.totalStories, savedThisPage\.current\.size, shouldShowUpgradePrompt \|\| showFirstStoryUpgradePrompt \|\| nextStory === "offered"\)/);
  assert.match(page, /if \(newlySaved && accountAtLoad && !leaderAnswered\.current\) \{/);
  assert.match(page, /trigger=\{leaderMount\.trigger\}/, "pin changed 9 Dec 2026 (R1): copy or the saved story's trigger, decided in leaderCardMount");
  assert.equal((page.match(/leaderAnswered\.current = true;/g) ?? []).length, 2, "shown and declined both end the asking on this page");
  assert.doesNotMatch(page, /isThirdStory|thirdStoryId/);
});

// ---- RR-1, second pass (9 Dec 2026): the card arrives WITH the story. While the story is written the page asks
// "eligible" (records nothing); at the save the card is due only if that answer was yes. ----
import { leaderCardWithStory, leaderEligibilityAsk } from "../lib/leader-card";

test("RR-1: the browser may ask 'eligible' for a saved-story trigger, with no story id, and nothing else", () => {
  assert.deepEqual(readLeaderCardRequest({ action: "eligible", trigger: "third_story" }), { action: "eligible", trigger: "third_story" });
  assert.deepEqual(readLeaderCardRequest({ action: "eligible", trigger: "later_story" }), { action: "eligible", trigger: "later_story" });
  assert.equal(readLeaderCardRequest({ action: "eligible", trigger: "copy" }), null, "the copy card asks with check, as before");
  assert.equal(readLeaderCardRequest({ action: "eligible" }), null);
  assert.equal(readLeaderCardRequest({ action: "eligible", trigger: "fifth_story" }), null);
  const parsed = readLeaderCardRequest({ action: "eligible", trigger: "later_story", storyId: "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee" });
  assert.deepEqual(parsed, { action: "eligible", trigger: "later_story" }, "a story id is not carried: eligible never looks a story up");
});

test("RR-1: 'eligible' is the same rule with the story being written counted, and it records nothing", () => {
  // The rule it runs: showsLeaderCard with storyIsHers true and her count plus one.
  const facts = (count: number, extra: Partial<LeaderCardFacts> = {}): LeaderCardFacts => ({ ...writer, storyIsHers: true, stories: count + 1, trigger: "later_story", pushOn: true, ...extra });
  assert.equal(showsLeaderCard(facts(2, { trigger: "third_story" })), true, "two saved, the third being written");
  assert.equal(showsLeaderCard(facts(1, { trigger: "third_story" })), false, "one saved: two after this one, not yet");
  assert.equal(showsLeaderCard(facts(6, { offeredBefore: 1 })), false, "already offered once");
  assert.equal(showsLeaderCard(facts(6, { inCentre: true })), false, "a centre member");
  assert.equal(showsLeaderCard(facts(6, { role: "owner" })), false, "an owner");
  assert.equal(showsLeaderCard(facts(6, { dismissed: true })), false, "after No thanks");
  assert.equal(showsLeaderCard(facts(6, { pushOn: false })), false, "switch off");
  const route = readFileSync("app/api/leader-card/route.ts", "utf8");
  assert.match(route, /const eligible = ask\.action === "eligible";/);
  assert.match(route, /eligible \? null : admin\.from\("stories"\)\.select\("id"\)\.eq\("id", ask\.storyId\)\.eq\("user_id", user\.id\)\.maybeSingle\(\)/, "no story lookup for eligible");
  assert.match(route, /storyIsHers: eligible \|\| Boolean\(story\?\.data\),/);
  assert.match(route, /stories: \(count\.count \?\? 0\) \+ \(eligible \? 1 : 0\),/);
  // Same sign-in and rate limit: both come before any action is read.
  assert.ok(route.indexOf("auth.getUser()") < route.indexOf("const eligible") && route.indexOf("consumeRateLimit(") < route.indexOf("const eligible"));
  // It answers before the only insert of an offer, and the dismiss insert is in its own branch.
  const eligibleAnswer = route.indexOf("if (eligible) return NextResponse.json({ show: true }");
  assert.ok(eligibleAnswer > 0 && eligibleAnswer < route.indexOf("event_type: LEADER_CARD_OFFERED_EVENT"));
  assert.equal((route.match(/\.insert\(/g) ?? []).length, 2, "two inserts in the route: No thanks and the offer kept by check");
});

test("RR-1: while the story is written, the page asks once, only when her total after it is three or more", () => {
  const base = { totalAtLoad: 2, savedThisPage: 0, answered: false, eligibility: "unknown" as const, pushOn: true };
  assert.equal(leaderEligibilityAsk(base), "third_story", "two before the page: this one is her third");
  assert.equal(leaderEligibilityAsk({ ...base, totalAtLoad: 5 }), "later_story");
  assert.equal(leaderEligibilityAsk({ ...base, totalAtLoad: 0, savedThisPage: 2 }), "third_story", "two saved on this page");
  assert.equal(leaderEligibilityAsk({ ...base, totalAtLoad: 1 }), null, "her second: not asked");
  assert.equal(leaderEligibilityAsk({ ...base, totalAtLoad: null }), null, "account not loaded yet");
  assert.equal(leaderEligibilityAsk({ ...base, answered: true }), null, "the card already answered on this page");
  // Pin changed 9 Dec 2026 (R2, third pass): only a rule "no" stops the asking for the page; a "yes" or an "asking"
  // left from an earlier writing is asked again (leaderAskOnWrite stops a second ask within one writing).
  assert.equal(leaderEligibilityAsk({ ...base, eligibility: "no" }), null, "a rule no: not asked again on this page");
  for (const eligibility of ["asking", "yes"] as const) assert.equal(leaderEligibilityAsk({ ...base, eligibility }), "third_story", `${eligibility} from an earlier writing: asked again`);
  assert.equal(leaderEligibilityAsk({ ...base, totalAtLoad: 9, pushOn: false }), null, "switch off: never asked");
});

test("RR-1: at the save the card is due only with a yes already in hand; missing or no means no card on this save", () => {
  assert.equal(leaderCardWithStory("later_story", "yes"), "later_story");
  assert.equal(leaderCardWithStory("third_story", "yes"), "third_story");
  assert.equal(leaderCardWithStory("later_story", "asking"), null, "the answer has not arrived: no card, so the story never waits or moves");
  assert.equal(leaderCardWithStory("later_story", "unknown"), null);
  assert.equal(leaderCardWithStory("later_story", "no"), null);
  assert.equal(leaderCardWithStory(null, "yes"), null, "the screen is taken (or under three): a yes waits for her next free save");
});

test("RR-1: a pre-approved card is in the page from its first paint, then keeps the offer with check in the background", () => {
  const card = readFileSync("components/app/LeaderCard.tsx", "utf8");
  // Pins changed 9 Dec 2026 (R1, third pass): preApproved became mode "with_story".
  assert.match(card, /const \[show, setShow\] = useState\(mode === "with_story"\);/, "shown from the first render, in the same paint as the story");
  const pre = card.slice(card.indexOf('if (mode === "with_story") {'), card.indexOf("return;\n    }\n    if (!canShow) return;", card.indexOf('if (mode === "with_story") {')));
  assert.ok(pre.length > 0, "the pre-approved branch exists");
  const claim = pre.indexOf("shown.current?.();");
  const event = pre.indexOf('trackEvent("leader_prompt_shown", { story_id: storyId, trigger: why });');
  const check = pre.indexOf('JSON.stringify({ action: "check", storyId, trigger: why }), keepalive: true');
  assert.ok(claim >= 0 && claim < event && event < check, "takes the slot, records the shown event, then sends check (keepalive)");
  // Pins changed 9 Dec 2026 (R3, third pass): only a RULE "no" hides it; any error leaves it (it used to hide on anything but show true).
  assert.match(pre, /\.then\(async \(response\) => leaderServerAnswer\(response\.ok, await response\.json\(\)\.catch\(\(\) => null\)\)\)\s*\.catch\(\(\) => "error" as const\)/, "the answer is read with response.ok, and a failed request is an error");
  assert.match(pre, /if \(answer !== "no"\) return;[\s\S]*?if \(!mounted\.current\) return;\s*setShow\(false\);\s*declined\.current\?\.\(\);/, "a rule no from the server hides it and tells the page; nothing else does (pin moved with R5)");
  // The copy card asks first (no keepalive, no pre-approval) and shows only on a yes.
  // Pin changed 9 Dec 2026 (R8, fourth pass): its answer is read with the same one reader (it used to be show === true).
  const copy = card.slice(card.indexOf("return;\n    }\n    if (!canShow) return;", card.indexOf('if (mode === "with_story") {')));
  assert.match(copy, /body: JSON\.stringify\(\{ action: "check", storyId, trigger: why \}\) \}\)\n\s*\.then\(async \(response\) => leaderServerAnswer\(response\.ok, await response\.json\(\)\.catch\(\(\) => null\)\)\)\n\s*\.catch\(\(\) => "error" as const\)/);
  assert.equal((card.match(/keepalive: true/g) ?? []).length, 1, "keepalive only on the pre-approved check");
});

test("RR-1: the page asks 'eligible' in its own effect on the loading state, and the card comes only with a yes", () => {
  const page = readFileSync("app/(app)/generate/page.tsx", "utf8");
  // Pins changed 9 Dec 2026 (R2, third pass): each ask is tagged with its writing (D).
  assert.match(page, /useEffect\(\(\) => \{\n\s*if \(loading\) leaderWriting\.current \+= 1;\n\s*\}, \[loading\]\);/, "one writing per story started, counted on loading only");
  // Pin changed 9 Dec 2026 (R7, fourth pass): no eligible read while a copy card's check is out; (R9) nor once a card painted on this device.
  assert.match(page, /useEffect\(\(\) => \{\n\s*if \(!loading \|\| !LEADER_PUSH_ON\) return;\n\s*const writing = leaderWriting\.current;\n\s*const trigger = leaderEligibilityAsk\(\{ totalAtLoad: accountAtLoad\?\.totalStories \?\? null, savedThisPage: savedThisPage\.current\.size, answered: leaderAnswered\.current \|\| leaderSeenHere, copyChecking: leaderCopyChecks\.current > 0, eligibility: leaderEligible\.current\.state \}\);\n\s*const \{ next, ask \} = leaderAskOnWrite\(leaderEligible\.current, writing, trigger\);/);
  assert.match(page, /JSON\.stringify\(\{ action: "eligible", trigger: ask \}\)/);
  // Pins changed 9 Dec 2026 (R3, third pass): an error answer is not a "no" (it used to be kept as no for the page).
  assert.match(page, /\.then\(async \(response\) => leaderServerAnswer\(response\.ok, await response\.json\(\)\.catch\(\(\) => null\)\)\)\n\s*\.catch\(\(\) => "error" as const\)/);
  assert.match(page, /leaderEligible\.current = leaderAskAnswered\(leaderEligible\.current, writing, answer\);/, "pin changed 9 Dec 2026 (R2): kept only for its own writing; an error is not asked again only through leaderAskAnswered");
  assert.match(page, /\}, \[loading, accountAtLoad, leaderSeenHere\]\);/, "pin changed 9 Dec 2026 (R9): the device flag is read with the account");
  // Pin changed 9 Dec 2026 (R2, third pass): only this writing's yes, then the writing is closed with the value just computed.
  assert.match(page, /const \{ withStory, next \} = leaderAskAtSave\(leaderEligible\.current, leaderWriting\.current, due\);\n\s*leaderEligible\.current = next;\n\s*if \(withStory\) setLeaderDue\(\{ id: newlySaved, trigger: withStory \}\);/);
  assert.match(page, /mode=\{leaderMount\.mode\}/, "pin changed 9 Dec 2026 (R1): pre-approval only on the story's first mount, decided in leaderCardMount");
  // The generate handler builds its request and handles the story as before: the effect is not inside it.
  const handler = page.slice(page.indexOf("setLoading(true);"), page.indexOf("setLoading(false);"));
  assert.doesNotMatch(handler, /action: "eligible"/);
});

test("RR-4: an answer that arrives after the card has unmounted changes nothing", () => {
  const card = readFileSync("components/app/LeaderCard.tsx", "utf8");
  assert.match(card, /const mounted = useRef\(true\);\n\s*useEffect\(\(\) => \{\n\s*mounted\.current = true;\n\s*return \(\) => \{ mounted\.current = false; \};\n\s*\}, \[\]\);/);
  // The copy card's answer: nothing at all after unmount, before setShow, onShown or the shown event.
  const copy = card.slice(card.indexOf("return;\n    }\n    if (!canShow) return;", card.indexOf('if (mode === "with_story") {')));
  const guard = copy.indexOf("if (!mounted.current) return;");
  assert.ok(guard > 0 && guard < copy.indexOf("setShow(true);") && guard < copy.indexOf("shown.current?.();") && guard < copy.indexOf('trackEvent("leader_prompt_shown"'), "the guard comes first");
  // Pin changed 9 Dec 2026 (R8, fourth pass): a failed request is read as an error before the guard; nothing runs after unmount.
  assert.equal((copy.match(/declined\.current\?\.\(\);/g) ?? []).length, 1, "one decline, behind the guard");
  assert.ok(guard < copy.indexOf("declined.current?.();"));
  // The pre-approved check: a late no does not touch an unmounted card (pin moved with R3's reader and R5's event).
  assert.match(card, /if \(!mounted\.current\) return;\n\s*setShow\(false\);\n\s*declined\.current\?\.\(\);/);
  // Every setShow(true) and onShown in the file sits behind the guard or in the first render.
  assert.equal((card.match(/setShow\(true\)/g) ?? []).length, 1);
});

test("RR-3: while the card renders nothing, its wrapper adds no gap above the story", () => {
  const page = readFileSync("app/(app)/generate/page.tsx", "utf8");
  assert.match(page, /<div className="mb-4 min-w-0 empty:hidden" hidden=\{!mayShowPrompt\("leader_card", promptScreen\)\}>\n\s*<LeaderCard/, "empty:hidden: an empty wrapper is display none, so its mb-4 is gone");
  // The card renders null when it does not show, so the wrapper really is empty then.
  assert.match(readFileSync("components/app/LeaderCard.tsx", "utf8"), /if \(!show \|\| !canShow\) return null;/);
});

// ---- Third pass, 9 Dec 2026 (R3, LC2-3 and V2-1): an error is not an answer. Only one of the card's own
// rules saying no may take a painted card away, or be kept as "no" for the page. ----
import { LEADER_RULE_NO, leaderServerAnswer } from "../lib/leader-card";

test("R3: the server's answer is read one way: yes, a rule no, or an error", () => {
  assert.equal(leaderServerAnswer(true, { show: true }), "yes");
  assert.equal(leaderServerAnswer(true, { ...LEADER_RULE_NO }), "no", "a rule said no");
  assert.equal(leaderServerAnswer(true, { show: false }), "error", "a read or insert failed, the role is unknown, or the rate limit: not a rule no");
  assert.equal(leaderServerAnswer(false, { error: "Sign in first." }), "error", "a lapsed sign-in (401)");
  assert.equal(leaderServerAnswer(false, { error: "Not a request this answers." }), "error", "400");
  assert.equal(leaderServerAnswer(false, { ...LEADER_RULE_NO }), "error", "a refused request is never a rule no, whatever its body");
  assert.equal(leaderServerAnswer(false, { show: true }), "error");
  assert.equal(leaderServerAnswer(true, null), "error", "a body that is not JSON (an HTML error page)");
  assert.equal(leaderServerAnswer(true, "no"), "error");
  assert.equal(leaderServerAnswer(true, { show: false, final: "true" }), "error");
});

test("R3: the route marks only a rule no as final; every failure answers a plain no card", () => {
  const route = readFileSync("app/api/leader-card/route.ts", "utf8");
  assert.match(route, /const ruleNo = \(\) => NextResponse\.json\(LEADER_RULE_NO, \{ headers: NO_STORE \}\);/);
  assert.equal((route.match(/ruleNo\(\)/g) ?? []).length, 2, "defined once, used once");
  assert.match(route, /if \(!show\) return ruleNo\(\);/, "used only where showsLeaderCard said no");
  assert.match(route, /if \(!allowed\) return hide\(\);/, "the rate limit is not a rule no");
  assert.match(route, /role === "unknown"\) return hide\(\);/, "a read error or an unknown role is not a rule no");
  assert.match(route, /if \(keepError\) \{[\s\S]*?return hide\(\);/, "an insert that failed is not a rule no");
  assert.match(route, /catch \(error\) \{[\s\S]*?return hide\(\);/, "nor is anything thrown");
  assert.doesNotMatch(route, /final: true/, "the rule-no body comes from lib/leader-card.ts only");
  assert.deepEqual(LEADER_RULE_NO, { show: false, final: true });
});

// ---- Third pass, 9 Dec 2026 (R1, LC2-1): a saved-story card is on screen from the first paint of its story or
// not at all, and it never comes back for a story that left the screen and returned (the free-limit wall puts
// her story back after Generate or Regenerate). ----
import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import LeaderCard from "../components/app/LeaderCard";
import { leaderAnswerOnPage, leaderCardMount, type LeaderCardMode } from "../lib/leader-card";
import { claimPrompt, mayShowPrompt, reviewCopyCounts, type LeaderAnswer, type PromptSlot } from "../lib/one-prompt";
(globalThis as unknown as { React: typeof React }).React = React; // the components use the classic JSX runtime

const N = "11111111-1111-4111-8111-111111111111";
const M = "22222222-2222-4222-8222-222222222222";
const firstRender = (mode: LeaderCardMode, canShow = true) =>
  renderToStaticMarkup(React.createElement(LeaderCard, { storyId: N, trigger: "third_story", mode, canShow, onSend: () => {} }));

test("R1: the card's first render: with_story is in it, ask and silent are not", () => {
  assert.match(firstRender("with_story"), /data-testid="leader-card"/, "in the same paint as the story");
  assert.equal(firstRender("ask"), "", "the copy card asks first");
  assert.equal(firstRender("silent"), "", "a silent card paints nothing");
  assert.equal(firstRender("with_story", false), "", "and never over another prompt");
  assert.match(readFileSync("components/app/LeaderCard.tsx", "utf8"), /if \(mode === "silent"\) \{[^}]*asked\.current = storyId;\s*return;\s*\}/, "a silent card never asks");
  assert.match(readFileSync("components/app/LeaderCard.tsx", "utf8"), /if \(!canShow\) \{\s*\/\/[^\n]*\n\s*setShow\(false\);\s*declined\.current\?\.\(\);\s*return;\s*\}/, "a saved-story card that cannot be in the first paint never comes later");
});

test("R1: how the card mounts: with the story only on its first mount, silent after any answer", () => {
  const due = { id: N, trigger: "third_story" as const };
  const at = (extra: Partial<Parameters<typeof leaderCardMount>[0]> = {}) => leaderCardMount({ storyId: N, copied: false, due, answer: "unknown", pushOn: true, ...extra });
  assert.deepEqual(at(), { trigger: "third_story", mode: "with_story" }, "her saved story's first paint");
  assert.deepEqual(at({ answer: "shown" }), { trigger: "third_story", mode: "silent" }, "the card was shown for it: a remount paints nothing");
  assert.deepEqual(at({ answer: "declined" }), { trigger: "third_story", mode: "silent" }, "declined: a remount asks nothing");
  assert.equal(at({ storyId: M }), null, "another story: no card");
  assert.equal(at({ storyId: "" }), null);
  assert.deepEqual(at({ storyId: M, copied: true }), { trigger: "copy", mode: "ask" }, "a copy asks first, as live today");
  assert.deepEqual(at({ copied: true, answer: "shown" }), { trigger: "copy", mode: "silent" }, "a copy of a story the card already showed on: nothing");
  assert.deepEqual(at({ copied: true }), { trigger: "copy", mode: "ask" }, "never with_story once a copy is involved (only the copy may ask, then show)");
  // Switch off: the copy card only, always asking, exactly as before (rule E).
  assert.equal(at({ pushOn: false }), null);
  assert.deepEqual(at({ pushOn: false, copied: true, answer: "shown" }), { trigger: "copy", mode: "ask" });
});

test("R1: once a card was shown on this page, every other story counts as declined (switch on only)", () => {
  const answers = new Map<string, LeaderAnswer>([[N, "shown"]]);
  assert.equal(leaderAnswerOnPage(answers, N, true), "shown");
  assert.equal(leaderAnswerOnPage(answers, M, true), "declined", "no card can show for it: a copy may count toward the review ask");
  assert.equal(leaderAnswerOnPage(answers, M, false), "unknown", "switch off: as before");
  assert.equal(leaderAnswerOnPage(new Map(), M, true), "unknown");
  assert.equal(leaderAnswerOnPage(new Map([[N, "declined"]]), M, true), "unknown", "a no for one story says nothing about another");
  assert.deepEqual(leaderCardMount({ storyId: M, copied: true, due: { id: N, trigger: "third_story" }, answer: leaderAnswerOnPage(answers, M, true), pushOn: true }), { trigger: "copy", mode: "silent" }, "rule B: no copy card asks again on this page");
  assert.equal(reviewCopyCounts({ wanted: {}, storyId: M, slot: { storyId: N, prompt: "leader_card" } }, leaderAnswerOnPage(answers, M, true)), "count", "and the review ask is not left waiting for it");
});

test("R1 (LC2-1 replayed): No thanks or ignored, then Generate or Regenerate refused by the wall, then Not now: no card, no second shown", () => {
  for (const tapped of ["no_thanks", "ignored"]) {
    const answers = new Map<string, LeaderAnswer>();
    let slot: PromptSlot = null;
    const due = { id: N, trigger: "third_story" as const };
    // Her third story of the month is saved with this writing's yes: first mount, with the story.
    const first = leaderCardMount({ storyId: N, copied: false, due, answer: leaderAnswerOnPage(answers, N, true), pushOn: true });
    assert.equal(first?.mode, "with_story");
    assert.match(firstRender(first!.mode), /data-testid="leader-card"/);
    answers.set(N, "shown"); // onShown, in the card's first effect
    slot = claimPrompt(slot, N, "leader_card");
    // (No thanks: the card's own state hides it.) Generate or Regenerate: loading unmounts it; the wall refuses
    // and puts story N back; the wall holds the screen, then "Not now" frees it.
    assert.equal(mayShowPrompt("leader_card", { wanted: { wall: true }, storyId: N, slot }), false);
    const canShow = mayShowPrompt("leader_card", { wanted: { wall: false }, storyId: N, slot });
    const again = leaderCardMount({ storyId: N, copied: false, due, answer: leaderAnswerOnPage(answers, N, true), pushOn: true });
    assert.equal(again?.mode, "silent", `${tapped}: the remount is silent`);
    assert.equal(firstRender(again!.mode, canShow), "", `${tapped}: nothing paints above her story`);
    assert.equal(reviewCopyCounts({ wanted: {}, storyId: N, slot }, leaderAnswerOnPage(answers, N, true)), "skip", "the slot stays the leader card's: the review ask does not take it");
  }
});

// ---- Third pass, 9 Dec 2026 (R2, LC2-2, and rule D): the server's yes used for a story was asked for THAT story's
// writing. An unused yes goes back to not asked; an answer that arrives after its own save is dropped. ----
import { LEADER_ASK_START, leaderAskAnswered, leaderAskAtSave, leaderAskOnWrite, type LeaderAsk } from "../lib/leader-card";

test("R2: each writing asks for itself; a rule no stays; one writing never asks twice", () => {
  assert.deepEqual(leaderAskOnWrite(LEADER_ASK_START, 1, "third_story"), { next: { state: "asking", writing: 1 }, ask: "third_story" });
  assert.deepEqual(leaderAskOnWrite({ state: "yes", writing: 1 }, 2, "later_story"), { next: { state: "asking", writing: 2 }, ask: "later_story" }, "a yes from an earlier writing is asked again");
  assert.deepEqual(leaderAskOnWrite({ state: "asking", writing: 1 }, 2, "later_story"), { next: { state: "asking", writing: 2 }, ask: "later_story" }, "an earlier ask still on its way is replaced");
  assert.deepEqual(leaderAskOnWrite({ state: "asking", writing: 2 }, 2, "later_story"), { next: { state: "asking", writing: 2 }, ask: null }, "the account arriving mid-writing does not ask twice");
  assert.deepEqual(leaderAskOnWrite({ state: "no", writing: 1 }, 2, "later_story"), { next: { state: "no", writing: 1 }, ask: null }, "a rule no stays for the page");
  assert.deepEqual(leaderAskOnWrite({ state: "yes", writing: 1 }, 2, null), { next: { state: "unknown", writing: 2 }, ask: null }, "not due: nothing kept from before");
});

test("R2 and D: an answer counts only for its own writing, and only until that story is saved", () => {
  const asking: LeaderAsk = { state: "asking", writing: 3 };
  assert.deepEqual(leaderAskAnswered(asking, 3, "yes"), { state: "yes", writing: 3 });
  assert.deepEqual(leaderAskAnswered(asking, 3, "no"), { state: "no", writing: 3 });
  assert.deepEqual(leaderAskAnswered(asking, 3, "error"), { state: "unknown", writing: 3 }, "R3: an error goes back to not asked");
  assert.deepEqual(leaderAskAnswered(asking, 2, "yes"), asking, "an answer for an older writing is dropped");
  const saved = leaderAskAtSave(asking, 3, "later_story");
  assert.deepEqual(saved, { withStory: null, next: { state: "unknown", writing: 3 } }, "not back by the save: no card, and the ask is closed");
  assert.deepEqual(leaderAskAnswered(saved.next, 3, "yes"), saved.next, "the late yes is dropped, not kept for her next story");
  assert.deepEqual(leaderAskAtSave({ state: "yes", writing: 3 }, 3, "later_story"), { withStory: "later_story", next: { state: "unknown", writing: 3 } }, "this writing's yes brings the card");
  assert.deepEqual(leaderAskAtSave({ state: "yes", writing: 3 }, 3, null), { withStory: null, next: { state: "unknown", writing: 3 } }, "an unused yes (another prompt has the screen) goes back to not asked");
  assert.deepEqual(leaderAskAtSave({ state: "yes", writing: 2 }, 3, "later_story"), { withStory: null, next: { state: "unknown", writing: 3 } }, "a yes from another writing never brings the card");
  assert.deepEqual(leaderAskAtSave({ state: "no", writing: 1 }, 3, "later_story"), { withStory: null, next: { state: "no", writing: 1 } }, "no stays no");
});

test("R2 (LC2-2 replayed): an unused yes, then a story sent to her leader from the row button: no card paints on a later story", () => {
  // A free educator with 2 earlier stories. Writing 1 (story 1 of the month): eligible yes, the first-story prompt has the screen.
  let ask = LEADER_ASK_START;
  let step = leaderAskOnWrite(ask, 1, leaderEligibilityAsk({ totalAtLoad: 2, savedThisPage: 0, answered: false, eligibility: ask.state, pushOn: true }));
  assert.equal(step.ask, "third_story");
  ask = leaderAskAnswered(step.next, 1, "yes");
  let save = leaderAskAtSave(ask, 1, leaderCardDue(2, 1, true, true));
  assert.equal(save.withStory, null, "the upgrade prompt has the screen");
  ask = save.next;
  assert.equal(ask.state, "unknown", "the unused yes is not kept");
  // She sends story 1 from the row button. Writing 2 (one free story left): asked again; the server now says no (sentBefore).
  step = leaderAskOnWrite(ask, 2, leaderEligibilityAsk({ totalAtLoad: 2, savedThisPage: 1, answered: false, eligibility: ask.state, pushOn: true }));
  assert.equal(step.ask, "later_story", "asked again for this writing");
  assert.equal(showsLeaderCard({ ...writer, stories: 4, trigger: "later_story", pushOn: true, sentBefore: true }), false);
  ask = leaderAskAnswered(step.next, 2, "no");
  save = leaderAskAtSave(ask, 2, leaderCardDue(2, 2, true, true));
  ask = save.next;
  // Writing 3 (story 3 of the month, the screen free): the rule no stays, nothing is asked, no card paints.
  step = leaderAskOnWrite(ask, 3, leaderEligibilityAsk({ totalAtLoad: 2, savedThisPage: 2, answered: false, eligibility: ask.state, pushOn: true }));
  assert.equal(step.ask, null);
  assert.equal(leaderAskAtSave(step.next, 3, leaderCardDue(2, 3, false, true)).withStory, null, "no card on story 3: nothing to take away, nothing moves");
  // The same with the answer for story 2 arriving only after its save (slow network): it is dropped, and story 3 asks for itself.
  let late = leaderAskOnWrite(LEADER_ASK_START, 2, "later_story").next;
  late = leaderAskAtSave(late, 2, null).next;
  late = leaderAskAnswered(late, 2, "yes");
  assert.equal(late.state, "unknown", "a late yes is never kept");
  assert.equal(leaderAskAtSave(late, 3, "later_story").withStory, null, "and never used for story 3");
});

// ---- Third pass, 9 Dec 2026 (R5, V2-2): a painted card that a rule takes back is counted back out. ----
import { EVENTS } from "../lib/analytics/events";

test("R5: leader_prompt_withdrawn, through the event allow-list, with the story's id and trigger only", () => {
  const id = "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee";
  assert.equal(EVENTS.leader_prompt_withdrawn.consent, "any", "a funnel step, like leader_prompt_shown");
  assert.deepEqual(Object.keys(EVENTS.leader_prompt_withdrawn.keys).sort(), ["story_id", "trigger"]);
  assert.deepEqual(sanitizeEventMetadata("leader_prompt_withdrawn", { story_id: id, trigger: "third_story", note: "Mia at the water trough" }), { story_id: id, trigger: "third_story" }, "no typed text");
  const card = readFileSync("components/app/LeaderCard.tsx", "utf8");
  const pre = card.slice(card.indexOf('if (mode === "with_story") {'), card.indexOf("if (!canShow) return;\n    asked.current"));
  const rule = pre.indexOf('if (answer !== "no") return;');
  const event = pre.indexOf('trackEvent("leader_prompt_withdrawn", { story_id: storyId, trigger: why });');
  assert.ok(rule > 0 && event > rule && pre.slice(event).search(/if \(!mounted\.current\) return;\s*setShow\(false\);\s*declined/) > 0, "only on a rule no, after the shown event, before the card goes");
  assert.equal((card.match(/trackEvent\("leader_prompt_withdrawn"/g) ?? []).length, 1, "sent nowhere else: not for the copy card, not on an error");
});

// ---- Third pass, 9 Dec 2026 (R6, LC2-5): a check that never landed is sent once more, then given up quietly.
// No database constraint or migration: the route counts, then keeps, as before. ----
import { LEADER_CHECK_RETRY_MS } from "../lib/leader-card";

test("R6: a painted card's check that never landed is retried once, and the retry never moves the story", () => {
  assert.ok(LEADER_CHECK_RETRY_MS >= 2000 && LEADER_CHECK_RETRY_MS <= 10000, "a few seconds later");
  const card = readFileSync("components/app/LeaderCard.tsx", "utf8");
  const pre = card.slice(card.indexOf('if (mode === "with_story") {'), card.indexOf("if (!canShow) return;\n    asked.current"));
  assert.match(pre, /const check = \(\) =>\n\s*fetch\("\/api\/leader-card", \{[^\n]*keepalive: true \}\)/, "one check request, kept alive, used twice at most");
  assert.match(pre, /if \(answer === "error"\) \{[\s\S]*?window\.setTimeout\(\(\) => void check\(\), LEADER_CHECK_RETRY_MS\);\s*return;\s*\}/, "only after an error, once, and nothing is read from the retry");
  assert.equal((pre.match(/check\(\)/g) ?? []).length, 2, "the first check and one retry, no loop");
  assert.equal((card.match(/setTimeout/g) ?? []).length, 1);
  const route = readFileSync("app/api/leader-card/route.ts", "utf8");
  assert.equal((route.match(/\.insert\(/g) ?? []).length, 2, "no new write: No thanks and the offer, as before");
  assert.ok(route.indexOf("offeredBefore: offered.count ?? 0") < route.indexOf("event_type: LEADER_CARD_OFFERED_EVENT"), "a retry after a kept offer is answered by the once-ever rule, and keeps nothing");
});

// ---- Fourth pass, 9 Dec 2026 (R7, V1): one tab. She taps Copy (the copy card sends check), then Regenerate before it
// returns. The copy card leaves the page; its late yes still keeps the offer. An eligible read sent beside that check said
// yes, the new story painted with the card, its check got a rule no and the card was withdrawn, moving her story. Now no
// eligible read is sent while a copy check is out, so that writing brings no card. ----
test("R7: no eligible read while a copy card's check is out; the next writing asks as before", () => {
  const base = { totalAtLoad: 5, savedThisPage: 0, answered: false, eligibility: "unknown" as const, pushOn: true };
  assert.equal(leaderEligibilityAsk({ ...base, copyChecking: true }), null, "the check may be keeping the offer right now");
  assert.equal(leaderEligibilityAsk({ ...base, copyChecking: false }), "later_story", "once it has settled, the next writing asks");
  assert.equal(leaderEligibilityAsk(base), "later_story", "no copy check: as before");
  assert.equal(leaderEligibilityAsk({ ...base, copyChecking: false, pushOn: false }), null, "switch off: never asked (E)");
  // V1 replayed: Copy then Regenerate at once. The writing asks nothing, so its save brings no card and nothing is withdrawn.
  const writing = leaderAskOnWrite(LEADER_ASK_START, 1, leaderEligibilityAsk({ ...base, copyChecking: true }));
  assert.equal(writing.ask, null, "nothing sent");
  assert.equal(leaderAskAtSave(writing.next, 1, leaderCardDue(5, 1, false, true)).withStory, null, "the regenerated story paints with no card");
  // Its late yes kept the offer: the next writing asks and the server's rule says no, for the page.
  const next = leaderAskOnWrite(leaderAskAtSave(writing.next, 1, "later_story").next, 2, leaderEligibilityAsk({ ...base, savedThisPage: 1 }));
  assert.equal(next.ask, "later_story");
  assert.equal(showsLeaderCard({ ...writer, stories: 7, trigger: "later_story", pushOn: true, offeredBefore: 1 }), false);
  assert.equal(leaderAskAtSave(leaderAskAnswered(next.next, 2, "no"), 2, "later_story").withStory, null, "and never a card that a rule then takes back");
});

test("R7: the copy card says when its check is out and when it settles, even after it has left the page", () => {
  const card = readFileSync("components/app/LeaderCard.tsx", "utf8");
  const copy = card.slice(card.indexOf("if (!canShow) return;\n    asked.current"));
  const out = copy.indexOf("checking.current?.(true);");
  const send = copy.indexOf('fetch("/api/leader-card"');
  const settled = copy.indexOf(".finally(() => checking.current?.(false))");
  const guard = copy.indexOf("if (!mounted.current) return;");
  assert.ok(out > 0 && out < send, "out before it is sent");
  assert.ok(settled > send && settled < guard, "settled before the unmount guard, so a late answer still counts it back");
  assert.equal((card.match(/checking\.current\?\.\(/g) ?? []).length, 2, "the copy check only (the saved-story card's check keeps an offer that is already on screen)");
  const page = readFileSync("app/(app)/generate/page.tsx", "utf8");
  assert.match(page, /const leaderCopyChecks = useRef\(0\);/);
  assert.match(page, /onChecking=\{\(busy\) => \{ leaderCopyChecks\.current \+= busy \? 1 : -1; \}\}/);
});

// ---- Fourth pass, 9 Dec 2026 (R8, F3): a failed copy check is not a decline. It used to mark the page answered, which
// silenced the saved-story card for the rest of the visit. Now only a rule no declines; with the switch off, as before. ----
import { leaderCopyOutcome } from "../lib/leader-card";

test("R8: the copy card's answer: a yes shows, a rule no declines, a failure asks again later", () => {
  assert.equal(leaderCopyOutcome("yes", true), "show");
  assert.equal(leaderCopyOutcome("no", true), "declined", "a rule said no: her answer for this page");
  assert.equal(leaderCopyOutcome("error", true), "ask_again", "a 401, 500, rate limit or network error: nothing shows, nothing is marked");
  // The answers that reach the card, read with the one reader.
  assert.equal(leaderCopyOutcome(leaderServerAnswer(false, { error: "Sign in first." }), true), "ask_again", "401");
  assert.equal(leaderCopyOutcome(leaderServerAnswer(false, null), true), "ask_again", "500 with an HTML page");
  assert.equal(leaderCopyOutcome(leaderServerAnswer(true, { show: false }), true), "ask_again", "the route's failure answer (rate limit, read or insert error)");
  assert.equal(leaderCopyOutcome(leaderServerAnswer(true, { ...LEADER_RULE_NO }), true), "declined");
  // Switch off (E): exactly as before, anything but a yes declines.
  assert.equal(leaderCopyOutcome("yes", false), "show");
  assert.equal(leaderCopyOutcome("no", false), "declined");
  assert.equal(leaderCopyOutcome("error", false), "declined", "switch off: a failed check declines, as live before 2 Dec");
});

test("R8: on a failed check the copy card shows nothing, tells the page nothing, and may ask again", () => {
  const card = readFileSync("components/app/LeaderCard.tsx", "utf8");
  const copy = card.slice(card.indexOf("if (!canShow) return;\n    asked.current"));
  assert.match(copy, /const outcome = leaderCopyOutcome\(answer\);\n\s*if \(outcome === "ask_again"\) \{\n\s*asked\.current = "";\n\s*return;\n\s*\}\n\s*if \(outcome === "declined"\) \{\n\s*declined\.current\?\.\(\);\n\s*return;\n\s*\}\n\s*setShow\(true\);/);
  // The page marks itself answered only through onDeclined or onShown, so a failed check leaves the saved-story ask on.
  const page = readFileSync("app/(app)/generate/page.tsx", "utf8");
  assert.equal((page.match(/leaderAnswered\.current = true;/g) ?? []).length, 2, "only shown and declined end the asking");
  assert.equal(leaderEligibilityAsk({ totalAtLoad: 5, savedThisPage: 0, answered: false, copyChecking: false, eligibility: "unknown", pushOn: true }), "later_story", "her next saved story still asks");
});

// ---- Fourth pass, 9 Dec 2026 (R9, F2): if a painted card's check and its one retry both fail, the server never keeps the
// offer and could paint the card again on a later visit. Once a card paints, a flag in this browser, per account, stops every
// ask (eligible and the copy check) while it is set. Storage that is missing or throws never breaks the page. ----
import { LEADER_CARD_SEEN_KEY, leaderCardSeenHere, leaderCardSeenKey, markLeaderCardSeen } from "../lib/leader-card";

function memoryStore() {
  const data = new Map<string, string>();
  let touched = 0;
  return {
    store: { getItem: (k: string) => (touched++, data.get(k) ?? null), setItem: (k: string, v: string) => { touched++; data.set(k, v); } },
    data,
    touched: () => touched,
  };
}

test("R9: the flag is kept per account, read back, and only with the switch on", () => {
  assert.equal(LEADER_CARD_SEEN_KEY, "storyloop_leader_card_shown_");
  assert.equal(leaderCardSeenKey("u-1"), "storyloop_leader_card_shown_u-1");
  const mem = memoryStore();
  const at = () => mem.store;
  assert.equal(leaderCardSeenHere("u-1", true, at), false, "not painted yet");
  markLeaderCardSeen("u-1", true, at);
  assert.equal(mem.data.get("storyloop_leader_card_shown_u-1"), "1");
  assert.equal(leaderCardSeenHere("u-1", true, at), true, "a later visit on this device");
  assert.equal(leaderCardSeenHere("u-2", true, at), false, "another account on the same browser is not affected");
  assert.equal(leaderCardSeenHere(null, true, at), false, "no account yet: nothing");
  markLeaderCardSeen(undefined, true, at);
  assert.equal(mem.data.size, 1, "no account: nothing written");
  // Switch off (E): nothing new is read or written, not even touched.
  const off = memoryStore();
  markLeaderCardSeen("u-1", false, () => off.store);
  assert.equal(leaderCardSeenHere("u-1", false, () => { throw new Error("must not be read"); }), false);
  assert.equal(off.touched(), 0, "switch off: storage never touched");
});

test("R9: storage that is missing, blocked or full never breaks the page", () => {
  const boom = () => { throw new Error("SecurityError"); };
  assert.equal(leaderCardSeenHere("u-1", true, () => null), false, "no localStorage (server render, old browser)");
  assert.equal(leaderCardSeenHere("u-1", true, boom), false, "reading localStorage itself throws (blocked)");
  assert.equal(leaderCardSeenHere("u-1", true, () => ({ getItem: boom, setItem: boom })), false, "getItem throws");
  assert.doesNotThrow(() => markLeaderCardSeen("u-1", true, () => null));
  assert.doesNotThrow(() => markLeaderCardSeen("u-1", true, boom));
  assert.doesNotThrow(() => markLeaderCardSeen("u-1", true, () => ({ getItem: () => null, setItem: boom })), "quota full");
  assert.equal(leaderCardSeenHere("u-1"), false, "the default store under node (no window) reads nothing and does not throw");
});

test("R9: with the flag set the page asks nothing: no eligible read, and the copy card mounts silent", () => {
  const answers = new Map<string, LeaderAnswer>();
  assert.equal(leaderAnswerOnPage(answers, N, true, true), "declined", "every story counts as answered, so the review ask is not left waiting");
  assert.equal(leaderAnswerOnPage(answers, N, true, false), "unknown");
  assert.equal(leaderAnswerOnPage(answers, N, false, true), "unknown", "switch off: as before");
  assert.deepEqual(leaderCardMount({ storyId: N, copied: true, due: { id: "", trigger: "third_story" }, answer: leaderAnswerOnPage(answers, N, true, true), pushOn: true }), { trigger: "copy", mode: "silent" }, "no copy check");
  assert.equal(firstRender("silent"), "");
  const page = readFileSync("app/(app)/generate/page.tsx", "utf8");
  assert.match(page, /const leaderSeenHere = useMemo\(\(\) => leaderCardSeenHere\(accountAtLoad\?\.id\), \[accountAtLoad\?\.id\]\);/, "read once per account");
  assert.match(page, /answered: leaderAnswered\.current \|\| leaderSeenHere,/, "no eligible read while it is set");
  assert.equal((page.match(/leaderAnswerOnPage\(leaderAnswers\.current, storyId, LEADER_PUSH_ON, leaderSeenHere\)/g) ?? []).length, 2, "the mount and the review ask both read it");
  assert.match(page, /leaderAnswers\.current\.set\(storyId, "shown"\);\n\s*markLeaderCardSeen\(accountAtLoad\?\.id\);/, "kept when a card paints (onShown: with its story, or a copy card's yes)");
  assert.equal((page.match(/markLeaderCardSeen\(/g) ?? []).length, 1);
});

// ---- Fourth pass, 9 Dec 2026 (R10, F1): "offered once ever" is tested on the route's behaviour, not its text. The real
// POST handler runs with its outside world stubbed (sign-in, database, rate limit, centre, role); every yes to a check
// must come after the offer row was kept, a failed keep is never a yes, and eligible or a rule no writes nothing. ----
import { createRequire } from "node:module";

type RouteFacts = { stories: number; storyIsHers: boolean; role: string; inCentre: boolean; dismissed: boolean; sent: boolean; offered: number; insertFails: boolean; allowed: boolean };
const eligibleEducator: RouteFacts = { stories: 5, storyIsHers: true, role: "educator", inCentre: false, dismissed: false, sent: false, offered: 0, insertFails: false, allowed: true };
const routeStubs: Record<string, (...args: unknown[]) => unknown> = {};

function routeWorld(facts: RouteFacts) {
  const events: string[] = [...Array.from({ length: facts.offered }, () => LEADER_CARD_OFFERED_EVENT), ...(facts.dismissed ? [LEADER_CARD_DISMISSED_EVENT] : [])];
  const log: string[] = [];
  const admin = {
    from(table: string) {
      const filters: Record<string, unknown> = {};
      let head = false;
      const result = () => {
        if (table === "stories") return head ? { count: facts.stories, error: null } : { data: facts.storyIsHers ? { id: filters.id } : null, error: null };
        if (table === "profiles") return { data: { plan: "educator" }, error: null };
        if (table === "story_checks") return { data: facts.sent ? [{ id: "c1" }] : [], error: null };
        const rows = events.filter((event) => event === filters.event_type);
        return head ? { count: rows.length, error: null } : { data: rows.slice(0, 1).map(() => ({ id: "e1" })), error: null };
      };
      const query = {
        select: (_columns: string, options?: { head?: boolean }) => { head = Boolean(options?.head); return query; },
        eq: (column: string, value: unknown) => { filters[column] = value; return query; },
        order: () => query,
        limit: () => Promise.resolve(result()),
        maybeSingle: () => Promise.resolve(result()),
        then: (ok: (value: unknown) => unknown, fail?: (error: unknown) => unknown) => Promise.resolve(result()).then(ok, fail),
        insert: async (row: { event_type: string }) => {
          if (facts.insertFails) {
            log.push(`not kept: ${row.event_type}`);
            return { error: { message: "insert failed" } };
          }
          events.push(row.event_type);
          log.push(`kept: ${row.event_type}`);
          return { error: null };
        },
      };
      return query;
    },
  };
  routeStubs.createClient = async () => ({ auth: { getUser: async () => ({ data: { user: { id: "u-route-test" } } }) } });
  routeStubs.createAdminSupabase = () => admin;
  routeStubs.consumeRateLimit = async () => facts.allowed;
  routeStubs.getMembership = async () => (facts.inCentre ? { centreId: "c1", role: "educator" } : null);
  routeStubs.workRoleFacts = async () => {
    if (facts.role === "unknown") throw new Error("role read failed");
    return { role: facts.role };
  };
  return { log };
}

function loadLeaderRoute(): (request: Request) => Promise<Response> {
  const requireHere = createRequire(import.meta.url);
  const fake = (path: string, names: string[]) => {
    const filename = requireHere.resolve(path);
    const exports = Object.fromEntries(names.map((name) => [name, (...args: unknown[]) => routeStubs[name](...args)]));
    requireHere.cache[filename] = { id: filename, filename, loaded: true, exports } as unknown as NodeModule;
  };
  fake("../lib/supabase/server", ["createClient"]);
  fake("../lib/supabase/admin", ["createAdminSupabase"]);
  fake("../lib/rate-limit", ["consumeRateLimit"]);
  fake("../lib/centres", ["getMembership"]);
  fake("../lib/work-role-server", ["workRoleFacts"]);
  return (requireHere("../app/api/leader-card/route") as { POST: (request: Request) => Promise<Response> }).POST;
}

test("R10: every yes to a check comes after the offer was kept; a failed keep, eligible and a rule no never write a yes", async () => {
  const POST = loadLeaderRoute();
  const story = "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee";
  const worlds: [string, Partial<RouteFacts>][] = [
    ["eligible educator", {}],
    ["offered before", { offered: 1 }],
    ["No thanks before", { dismissed: true }],
    ["sent to a leader before", { sent: true }],
    ["a leader", { role: "leader" }],
    ["in a centre", { inCentre: true }],
    ["two stories", { stories: 2 }],
    ["one story", { stories: 1 }],
    ["not her story", { storyIsHers: false }],
    ["the offer cannot be kept", { insertFails: true }],
    ["role unknown", { role: "unknown" }],
    ["rate limited", { allowed: false }],
  ];
  const yeses: string[] = [];
  for (const [who, extra] of worlds) {
    for (const trigger of ["copy", "third_story", "later_story"] as const) {
      for (const action of trigger === "copy" ? (["check"] as const) : (["check", "eligible"] as const)) {
        const facts = { ...eligibleEducator, ...extra, stories: (extra.stories ?? eligibleEducator.stories) - (action === "eligible" ? 1 : 0) };
        const world = routeWorld(facts);
        const response = await POST(new Request("http://localhost/api/leader-card", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action, storyId: story, trigger }) }));
        const body = (await response.json()) as Record<string, unknown>;
        const answer = leaderServerAnswer(response.ok, body);
        const where = `${who}, ${action} ${trigger}`;
        if (action === "eligible") {
          assert.deepEqual(world.log, [], `${where}: eligible writes nothing`);
          if (answer === "yes") yeses.push(where);
          continue;
        }
        if (answer === "yes") {
          yeses.push(where);
          assert.deepEqual(world.log, [`kept: ${LEADER_CARD_OFFERED_EVENT}`], `${where}: a yes only after the once-ever offer was kept, exactly once`);
        } else {
          assert.ok(!world.log.includes(`kept: ${LEADER_CARD_OFFERED_EVENT}`), `${where}: no offer kept without a yes`);
        }
        if (answer === "no") assert.deepEqual(world.log, [], `${where}: a rule no writes nothing`);
        if (facts.insertFails) assert.deepEqual({ answer, body }, { answer: "error", body: { show: false } }, `${where}: an offer that could not be kept is a failure, not a yes and not a rule no`);
      }
    }
  }
  // The grid is not vacuous: these, and only these, were told yes.
  const expected = LEADER_PUSH_ON
    ? ["eligible educator, check copy", "eligible educator, check third_story", "eligible educator, eligible third_story", "eligible educator, check later_story", "eligible educator, eligible later_story", "two stories, check copy",
      // eligible looks up no story and keeps nothing, so these two worlds do not touch it.
      "not her story, eligible third_story", "not her story, eligible later_story", "the offer cannot be kept, eligible third_story", "the offer cannot be kept, eligible later_story"]
    : ["eligible educator, check copy", "two stories, check copy"];
  assert.deepEqual(yeses, expected);
});
