import assert from "node:assert/strict";
import test from "node:test";
import { recoverMangledPath } from "../lib/mangled-paths";
import { heldPageOn } from "../lib/held-pages";

test("recovers the five broken links from the 29 Sep 2026 Facebook posts", () => {
  assert.equal(recoverMangledPath("examplesIf"), "/examples");
  assert.equal(recoverMangledPath("learning-story-templateStoryLoop"), "/learning-story-template");
  assert.equal(recoverMangledPath("observation-methods-early-childhoodThere's"), "/observation-methods-early-childhood");
  assert.equal(recoverMangledPath("observation-methods-early-childhoodThere%27s"), "/observation-methods-early-childhood");
  assert.equal(recoverMangledPath("ero-early-childhood-regulation-2026Disclosure"), "/ero-early-childhood-regulation-2026");
});

test("prefers the longest page name", () => {
  assert.equal(recoverMangledPath("eylf-learning-storiesAnd"), "/eylf-learning-stories");
});

test("leaves real 404s alone", () => {
  assert.equal(recoverMangledPath("not-a-page"), null);
  assert.equal(recoverMangledPath("examples"), null);
  // A hyphen means a different page name, not stray text.
  assert.equal(recoverMangledPath("examples-of-something"), null);
  assert.equal(recoverMangledPath("examples" + "x".repeat(60)), null);
});

test("RPS-5: the held standalone pages are recovered only while their switch is on", () => {
  const on = () => true;
  const off = () => false;
  for (const slug of ["professional-growth-cycle-evidence", "show-your-leader", "sample-centre"]) {
    assert.equal(recoverMangledPath(`${slug}If`, on), `/${slug}`, `${slug} on`);
    assert.equal(recoverMangledPath(`${slug}%E2%80%A6`, on), `/${slug}`, `${slug} with an ellipsis glued on`);
    assert.equal(recoverMangledPath(`${slug}If`, off), null, `${slug} off answers 404, never a redirect to a 404`);
    assert.equal(recoverMangledPath(`${slug}-more`, on), null, "a hyphen is a different page name");
  }
  assert.equal(recoverMangledPath("show-your-leaderIf"), heldPageOn("show-your-leader") ? "/show-your-leader" : null, "the default reads the real switch");
});
