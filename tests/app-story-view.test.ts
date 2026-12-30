import assert from "node:assert/strict";
import test from "node:test";
import { DEMO_EXAMPLES } from "../lib/demo-examples";
import { REAL_EXAMPLES } from "../lib/real-examples";
import { previewOf, storyBlocks, titleOf } from "../lib/app/story-view";

/** Every draft the site has published: the real output of the writer, with and without a line between a heading and its paragraph. */
const DRAFTS = [...REAL_EXAMPLES.map((one) => ({ from: one.slug, story: one.story })), ...Object.values(DEMO_EXAMPLES).map((one) => ({ from: one.source, story: one.story }))];

test("every published draft has its title first and its five headings found", () => {
  for (const { from, story } of DRAFTS) {
    const blocks = storyBlocks(story);
    assert.equal(blocks[0].kind, "title", from);
    assert.equal(blocks[0].text, story.split("\n")[0], from);
    const headings = blocks.filter((block) => block.kind === "heading").map((block) => block.text);
    assert.equal(headings.length, 5, `${from}: ${headings.join(", ")}`);
    assert.deepEqual(headings.slice(0, 4), ["Learning Story", "What learning we noticed", "Curriculum links", "Where to next / Responding"], from);
    assert.match(headings[4], /^(Family|Whānau) link$/, from);
  }
});

test("no word of a story is lost or moved when it is cut into blocks", () => {
  for (const { from, story } of DRAFTS) {
    assert.equal(storyBlocks(story).map((block) => block.text).join(" ").replace(/\s+/g, " "), story.replace(/\s+/g, " ").trim(), from);
  }
});

test("a heading is found with or without an empty line under it, and with any line ending", () => {
  const want = [{ kind: "title", text: "Rain on the roof" }, { kind: "heading", text: "Learning Story" }, { kind: "paragraph", text: "Isla put her hand out." }, { kind: "heading", text: "Whānau link" }, { kind: "paragraph", text: "Listen for it at home." }];
  assert.deepEqual(storyBlocks("Rain on the roof\n\nLearning Story\nIsla put her hand out.\nWhānau link\nListen for it at home."), want);
  assert.deepEqual(storyBlocks("Rain on the roof\r\n\r\nLearning Story\r\n\r\nIsla put her hand out.\r\n\r\nWhānau link\r\n\r\nListen for it at home.\r\n"), want);
});

test("a story whose title was taken out does not draw its first paragraph as a title", () => {
  const long = "Isla put her hand out of the door and held it there until it was wet. She turned it over, looked at it, and then she went back to do the other one as well.";
  assert.deepEqual(storyBlocks(`${long}\n\nShe laughed.`).map((block) => block.kind), ["paragraph", "paragraph"]);
  assert.deepEqual(storyBlocks("Learning Story\nIsla put her hand out.").map((block) => block.kind), ["heading", "paragraph"]);
});

test("the title is the first line they can see, so an edited title wins over the stored one", () => {
  assert.equal(titleOf({ text: "Wet hands\n\nLearning Story\nIsla put her hand out.", storedTitle: "Rain on the roof", childName: "Isla" }), "Wet hands");
  assert.equal(titleOf({ text: "Learning Story\nIsla put her hand out.", storedTitle: "Rain on the roof", childName: "Isla" }), "Rain on the roof");
  assert.equal(titleOf({ text: "Learning Story\nIsla put her hand out.", storedTitle: undefined, childName: "Isla" }), "Isla's learning story");
  assert.equal(titleOf({ text: "", storedTitle: "  ", childName: null }), "A learning story");
});

test("the preview is what happened: never the title, never a heading, on one line", () => {
  assert.equal(previewOf("Rain on the roof\n\nLearning Story\nIsla put her\nhand out."), "Isla put her hand out.");
  assert.equal(previewOf("Rain on the roof"), "");
  const sand = previewOf(DEMO_EXAMPLES.NZ.story);
  assert.ok(sand.startsWith("Tama worked at the sandpit with the red bucket and scoop."));
  assert.equal(sand.length, 141, "140 letters and the mark that says it goes on");
  assert.ok(sand.endsWith("…"));
});
