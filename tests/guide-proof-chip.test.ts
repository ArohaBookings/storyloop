import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { guideProofRegion, showsGuideProofChip } from "../lib/guide-proof-chip";

const story = { statementDrafter: false, productHero: false, checklist: false, centre: false, noProof: false, international: false };

test("a story guide shows the proof beside its intro; pages with their own first screen do not", () => {
  assert.equal(showsGuideProofChip(story), true);
  for (const key of Object.keys(story) as Array<keyof typeof story>) {
    assert.equal(showsGuideProofChip({ ...story, [key]: true }), false, key);
  }
});

test("the chip follows the page's country, or the visitor's on a page for both", () => {
  const au = new Set(["eylf-observation-examples"]);
  const nz = new Set(["learning-story-examples-nz"]);
  assert.equal(guideProofRegion("eylf-observation-examples", au, nz), "AU");
  assert.equal(guideProofRegion("learning-story-examples-nz", au, nz), "NZ");
  assert.equal(guideProofRegion("observation-methods-early-childhood", au, nz), "visitor");
});

test("the chip is computer-only and the guide page derives it from its own flags", () => {
  const aside = readFileSync(new URL("../components/marketing/GuideProofAside.tsx", import.meta.url), "utf8");
  assert.match(aside, /className="hidden lg:block/);
  assert.match(aside, /trackEvent\("guide_proof_seen"/);
  const page = readFileSync(new URL("../app/[slug]/page.tsx", import.meta.url), "utf8");
  assert.match(page, /showsGuideProofChip\(\{\s*statementDrafter: Boolean\(TRANSITION_DEMOS\[page\.slug\]\)/);
});
