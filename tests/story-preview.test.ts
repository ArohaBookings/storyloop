import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { storyPreview } from "../lib/story-preview";

// Regression: QA 15 Dec 2026 (polish 3). History and the dashboard always put "..." after a story's
// first 200 (180) characters, so a short story read "...made sunset...." with four dots and looked cut off.

test("a short story is shown whole, with no dots added", () => {
  assert.equal(storyPreview("Mia mixed red and yellow paint and told her friend it made sunset.", 200), "Mia mixed red and yellow paint and told her friend it made sunset.");
  assert.equal(storyPreview("", 200), "");
  assert.equal(storyPreview(null, 200), "");
});

test("a long story is cut at the limit and gets one ellipsis", () => {
  const long = "a".repeat(150) + " word " + "b".repeat(100);
  const out = storyPreview(long, 200);
  assert.ok(out.endsWith("…"));
  assert.equal(out.length, 201 - (long.slice(0, 200).length - long.slice(0, 200).trimEnd().length));
  assert.ok(!out.includes("...."));
});

test("History and the dashboard use it, never a bare slice with dots", () => {
  for (const file of ["components/app/StoryHistoryItem.tsx", "app/(app)/dashboard/page.tsx"]) {
    const source = readFileSync(new URL(`../${file}`, import.meta.url), "utf8");
    assert.ok(source.includes("storyPreview("), `${file} uses storyPreview`);
    assert.ok(!/slice\(0, \d+\)\}\.\.\./.test(source), `${file} no longer adds dots to every story`);
  }
});
