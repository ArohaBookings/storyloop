import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { rivalNames } from "../lib/blog-topics";
import { EVENTS, sanitizeEventMetadata } from "../lib/analytics/events";
import { guideProductHasDemo } from "../lib/guide-product";
import { HELD_PAGE_ON } from "../lib/held-pages";
import { TE_WHARIKI_STRANDS } from "../lib/te-whariki-strands";

// 9 Dec 2026 (BUILD-PLAN-2 A2): /te-whariki-learning-outcomes-guide hands its readers the note box where they stop.

const page = readFileSync("app/te-whariki-learning-outcomes-guide/page.tsx", "utf8");
const jump = readFileSync("components/marketing/NoteJumpLink.tsx", "utf8");

test("the title, canonical and heading are unchanged", () => {
  assert.match(page, /const TITLE = "Te Whāriki Learning Outcomes: All 20, Free Printable List";/);
  assert.match(page, /const PAGE_URL = "https:\/\/storyloop\.space\/te-whariki-learning-outcomes-guide";/);
  assert.match(page, /alternates: \{ canonical: PAGE_URL \}/);
  assert.match(page, /title=\{<>Te Whāriki learning outcomes, <span className="italic text-clay-700">all \{TOTAL_OUTCOMES\} by strand<\/span><\/>\}/);
});

test("one note box, one jump on the first screen, one under every strand, one in the linking section", () => {
  // The one box is GuideProof's #try; the product block here is a sentence, not a second box.
  assert.equal(guideProductHasDemo("te-whariki-learning-outcomes-guide"), false);
  assert.equal(page.match(/<GuideProof /g)?.length, 1);
  assert.doesNotMatch(page, /withTry=\{false\}|StoryDemo/);
  // The hero: GuideHero's own tryNote button is its single #try link.
  const hero = page.slice(page.indexOf("<GuideHero"), page.indexOf("/>", page.indexOf("answer={")) );
  assert.match(hero, /<GuideHero\s+tryNote/);
  assert.doesNotMatch(hero, /#try|NoteJumpLink/);
  // Each strand: rendered once per strand inside the strand map.
  const strands = page.slice(page.indexOf("{TE_WHARIKI_STRANDS.map((strand, index) =>"), page.indexOf('<GuideSection id="linking"'));
  assert.equal(strands.match(/<NoteJumpLink page=\{PATH\} from="strand"/g)?.length, 1);
  assert.equal(TE_WHARIKI_STRANDS.length, 5);
  const linking = page.slice(page.indexOf('<GuideSection id="linking"'), page.indexOf('<GuideSection id="faq"'));
  assert.equal(linking.match(/<NoteJumpLink page=\{PATH\} from="linking"/g)?.length, 1);
  assert.match(jump, /<a href="#try"/);
});

test("the made-up example is labelled, its outcome words come from the repo's data, and it reads clean", () => {
  assert.match(page, /A made-up example: a three-line note and the two links it earns/);
  assert.match(page, /Ana and her note are made up/);
  assert.match(page, /EXPLORATION\.outcomes\.find\(\(outcome\) => \/reasoning and problem solving\/\.test\(outcome\.en\)\)!/);
  assert.match(page, /EXPLORATION\.outcomes\.find\(\(outcome\) => \/challenging themselves physically\/\.test\(outcome\.en\)\)!/);
  const exploration = TE_WHARIKI_STRANDS.find((strand) => strand.slug === "mana-aoturoa-exploration")!;
  assert.ok(exploration.outcomes.some((outcome) => /reasoning and problem solving/.test(outcome.en)));
  assert.ok(exploration.outcomes.some((outcome) => /challenging themselves physically/.test(outcome.en)));
  assert.ok(!page.includes("—"));
  assert.deepEqual(rivalNames(page), []);
});

test("the Professional Growth Cycle link follows that page's switch, with no evidence-filing words", () => {
  assert.equal(HELD_PAGE_ON["professional-growth-cycle-evidence"], true);
  assert.match(page, /\{heldPageOn\("professional-growth-cycle-evidence"\) && \([\s\S]*href="\/professional-growth-cycle-evidence"/);
  assert.match(page, /liveLinks\(\[RELATED\.teWhPrinciples, RELATED\.pgcEvidence,[^\]]*RELATED\.template\]\)\.slice\(0, 6\)/);
  assert.doesNotMatch(page, /use it as evidence|filing a story|evidence (file|folder)|portfolio/i);
});

test("the jump is counted with listed keys only", () => {
  assert.deepEqual(Object.keys(EVENTS.guide_note_jump.keys), ["page", "from"]);
  assert.equal(EVENTS.guide_note_jump.consent, "any");
  assert.deepEqual(sanitizeEventMetadata("guide_note_jump", { page: "/te-whariki-learning-outcomes-guide", from: "strand" }), { page: "/te-whariki-learning-outcomes-guide", from: "strand" });
  assert.equal(sanitizeEventMetadata("guide_note_jump", { page: "/te-whariki-learning-outcomes-guide", from: "anything" as never })?.from, undefined);
  assert.match(jump, /trackEvent\("guide_note_jump", \{ page, from \}\)/);
});
