import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { TRANSITION_OUTCOMES } from "../lib/ai/transition-draft";
import { TRANSITION_EXAMPLES, TRANSITION_EXAMPLE_NOTES } from "../lib/transition-examples";
import { sampleBanner, sampleDraft, SAMPLE_CHILD } from "../lib/transition-samples";
import { STATEMENT_GUIDE_FORMS, BRIDGE_LINK_WORDS, DEFAULT_BRIDGE } from "../lib/statement-guide-forms";

const FRAMEWORKS = ["EYLF", "VEYLDF", "QKLG", "TW"] as const;

test("every curriculum's sample is the unedited example, five outcomes in order", () => {
  for (const framework of FRAMEWORKS) {
    const draft = sampleDraft(framework, "transition");
    assert.ok(draft, framework);
    assert.deepEqual(draft!.outcomes.map((o) => o.outcome), [...TRANSITION_OUTCOMES[framework]]);
    assert.deepEqual(draft!.outcomes, TRANSITION_EXAMPLES[framework].outcomes);
    assert.equal(draft!.childName, SAMPLE_CHILD);
    assert.equal(draft!.aiUnavailable, undefined);
  }
});

test("summary pages get the same transition draft, labelled for what it is (no hand-written summary)", () => {
  for (const framework of FRAMEWORKS) {
    const draft = sampleDraft(framework, "summary");
    assert.equal(draft!.mode, "transition");
    assert.deepEqual(draft!.outcomes, TRANSITION_EXAMPLES[framework].outcomes);
  }
  assert.match(sampleBanner("summary"), /made up/);
  assert.match(sampleBanner("summary"), /drafted as a transition statement/);
  assert.match(sampleBanner("transition"), /child we made up/);
});

test("the sample quotes the child only in words from the sample notes", () => {
  for (const framework of FRAMEWORKS) {
    for (const o of sampleDraft(framework, "transition")!.outcomes) {
      for (const quote of `${o.seen} ${o.strategy}`.match(/"[^"]{3,}"/g) ?? []) {
        assert.ok(TRANSITION_EXAMPLE_NOTES.includes(quote.slice(1, -1).replace(/[.,]$/, "")), quote);
      }
    }
  }
});

test("a copy of the sample cannot change the example it came from", () => {
  const draft = sampleDraft("EYLF", "transition")!;
  draft.outcomes[0].seen = "changed";
  assert.notEqual(TRANSITION_EXAMPLES.EYLF.outcomes[0].seen, "changed");
});

test("the drafter loads the sample only on tap and never keeps it or counts it as a run", () => {
  const demo = readFileSync(new URL("../components/marketing/TransitionDemo.tsx", import.meta.url), "utf8");
  assert.ok(!/^import .*transition-samples/m.test(demo), "no static import of the example drafts");
  assert.match(demo, /await import\("@\/lib\/transition-samples"\)/);
  const showSample = demo.slice(demo.indexOf("const showSample"), demo.indexOf("const tryOwn"));
  assert.ok(!showSample.includes("guide_drafter_started") && !showSample.includes("fetch("), "the sample is not a run");
  assert.match(demo, /const keepDraft = \(\) => \{\s*\/\/[^\n]*\n\s*if \(sampleShown\) return;/);
});

test("every statement guide that opens on the drafter has a drafter, a form entry and a bridge", () => {
  const page = readFileSync(new URL("../app/[slug]/page.tsx", import.meta.url), "utf8");
  const heroBlock = page.slice(page.indexOf("const HERO_DRAFTER_SLUGS"), page.indexOf("]);", page.indexOf("const HERO_DRAFTER_SLUGS")));
  const slugs = [...heroBlock.matchAll(/"([a-z0-9-]+)"/g)].map((m) => m[1]);
  assert.ok(slugs.includes("summative-assessment-examples"));
  const demos = page.slice(page.indexOf("const TRANSITION_DEMOS"), page.indexOf("const HERO_DRAFTER_SLUGS"));
  for (const slug of slugs) {
    assert.ok(demos.includes(`"${slug}": {`), `${slug} has a drafter`);
    assert.ok(STATEMENT_GUIDE_FORMS[slug], `${slug} has a form entry`);
    assert.match(STATEMENT_GUIDE_FORMS[slug].bridge, /^then paste it into .+\.$/);
  }
  assert.equal(`${BRIDGE_LINK_WORDS}, ${DEFAULT_BRIDGE}`, "Draft each section here, then paste it into the form.");
});
