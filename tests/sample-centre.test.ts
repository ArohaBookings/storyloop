import assert from "node:assert/strict";
import fs, { readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { buildSampleCentre, sampleCentreCountry, SAMPLE_ROOMS, WALKTHROUGH_FILM, walkthroughFiles } from "../lib/sample-centre";
import { SAMPLE_CHILDREN } from "../lib/sample-team";
import { referrerPath, WalkthroughFilm } from "../components/sample-centre/SampleCentreParts";
import { HELD_PAGE_ON } from "../lib/held-pages";
import { matchSources } from "../lib/source-lines";

(globalThis as unknown as { React: typeof React }).React = React;

// F9 (3 Dec 2026): a made-up centre a leader explores with no account.
const NOW = new Date("2026-12-02T09:00:00+13:00");

test("every sample child is in exactly one room, in both countries", () => {
  for (const country of ["NZ", "AU"] as const) {
    const ids = SAMPLE_ROOMS[country].flatMap((room) => room.childIds);
    assert.deepEqual([...ids].sort(), SAMPLE_CHILDREN.map((child) => child.id).sort(), country);
    assert.equal(new Set(ids).size, ids.length);
  }
  assert.deepEqual(SAMPLE_ROOMS.AU.map((room) => room.name), ["Wattle room", "Banksia room"]);
  assert.equal(sampleCentreCountry("au"), "AU");
  assert.equal(sampleCentreCountry("AU"), "AU");
  assert.equal(sampleCentreCountry(undefined), "NZ");
  assert.equal(sampleCentreCountry("<script>"), "NZ");
});

test("the three answers: stories by room, who has no story this month, one story with its sources", () => {
  const centre = buildSampleCentre(NOW, "NZ");
  assert.equal(centre.rooms.reduce((sum, room) => sum + room.stories, 0), centre.storiesThisMonth, "every story this month is in a room");
  assert.ok(centre.storiesThisMonth > 0);
  // No story this month = every child minus the children with a sample story in the last 30 days.
  assert.deepEqual(centre.withoutStory.map((child) => child.name), ["Sione"]);
  assert.equal(centre.withoutStory[0].room, "Pīwakawaka room");
  assert.ok(centre.story, "a story to check");
  const sources = matchSources({ note: centre.story!.note, text: centre.story!.text, kind: "story", childName: centre.story!.childName });
  const sentences = sources.blocks.flatMap((block) => (block.type === "para" ? block.sentences : []));
  assert.ok(sentences.some((sentence) => sentence.sources.length > 0), "at least one line traced to the note");
  const au = buildSampleCentre(NOW, "AU");
  assert.equal(au.rooms[0].name, "Wattle room");
  assert.deepEqual(au.withoutStory.map((child) => child.name), ["Sione"]);
});

test("made up and constants only: no database, no request, no account", () => {
  const ids = [...SAMPLE_CHILDREN.map((child) => child.id), buildSampleCentre(NOW).story!.id];
  for (const id of ids) assert.ok(id.startsWith("sample-"), id);
  const files = ["app/sample-centre/page.tsx", "lib/sample-centre.ts", "components/sample-centre/SampleCentreParts.tsx"].map((file) => readFileSync(file, "utf8"));
  for (const source of files) {
    assert.doesNotMatch(source, /supabase|fetch\(|cookies\(|auth\.getUser|\/api\/(?!track)/, "no database, no request but /api/track (via trackEvent)");
    // 8 Dec 2026: the leader's "what does it cost" answer gives the price, read from lib/plans.ts only (NZ$${...}).
    assert.doesNotMatch(source, /\$\d|NZ\$(?!\$\{)|A\$(?!\$\{)|per month/, "no written-in price: prices only from lib/plans.ts, the free period from CentreTrialWords");
  }
  const page = files[0];
  assert.match(page, /if \(!heldPageOn\("sample-centre"\)\) notFound\(\);/, "held: 404 when off");
  assert.match(page, /Everything here is made up/);
  assert.equal((page.match(/<SampleLabel \/>/g) ?? []).length >= 4, true, "Sample on every section and room card");
  assert.equal(HELD_PAGE_ON["sample-centre"], true);
});

test("the walkthrough film is named, exists for both countries, and the slot renders nothing without one", () => {
  assert.equal(WALKTHROUGH_FILM, "storyloop-walkthrough-nz.mp4");
  const nz = walkthroughFiles("NZ");
  const au = walkthroughFiles("AU");
  assert.deepEqual(nz, { film: "storyloop-walkthrough-nz.mp4", poster: "storyloop-walkthrough-nz-poster.jpg" });
  assert.deepEqual(au, { film: "storyloop-walkthrough-au.mp4", poster: "storyloop-walkthrough-au-poster.jpg" });
  for (const name of [nz!.film, nz!.poster!, au!.film, au!.poster!]) {
    assert.ok(fs.existsSync(path.join(__dirname, "..", "public", "film", name)), `${name} is in public/film`);
  }
  assert.equal(walkthroughFiles("NZ", null), null, "no film named: no slot");
  assert.equal(walkthroughFiles("NZ", "../x.mp4"), null, "only a plain file name in public/film");
  assert.equal(renderToStaticMarkup(React.createElement(WalkthroughFilm, { file: null, country: "nz" })), "");
});

test("the opened event's from is a same-site path or nothing", () => {
  assert.equal(referrerPath("https://storyloop.space/for-centres?x=1", "https://storyloop.space"), "/for-centres");
  assert.equal(referrerPath("https://elsewhere.example/page", "https://storyloop.space"), undefined);
  assert.equal(referrerPath("", "https://storyloop.space"), undefined);
});

test("the links in follow the held switch: /for-centres button, the leader buyer pages, the sitemap and llms.txt", () => {
  const on = HELD_PAGE_ON["sample-centre"];
  const guide = readFileSync("app/[slug]/page.tsx", "utf8");
  assert.match(guide, /\{heldPageOn\("sample-centre"\) && \(\s*<Link href="\/sample-centre"[^>]*>\s*See a sample centre, no account/);
  const buyer = readFileSync("components/buyer/BuyerPage.tsx", "utf8");
  assert.match(buyer, /\{page\.sampleCentre && heldPageOn\("sample-centre"\) && \(/);
  assert.match(readFileSync("app/sitemap.ts", "utf8"), /\.\.\.\(heldPageOn\("sample-centre"\) \? \["sample-centre"\] : \[\]\)/);
  // llms.txt is a static file: it names the page exactly when the switch is on.
  assert.equal(readFileSync("public/llms.txt", "utf8").includes("https://storyloop.space/sample-centre"), on);
});

test("RP2-4: the llms.txt line describes the made-up page, not what a real leader sees", () => {
  // A real centre's no-story list covers nine working days, and line sources show only when the educator
  // ticks them (components/app/SendToLeader.tsx), so engines must not quote these as a real leader's view.
  const llms = readFileSync("public/llms.txt", "utf8");
  if (HELD_PAGE_ON["sample-centre"]) {
    assert.ok(llms.includes("\n- A sample centre, no account: a made-up centre to look around as its leader (this month's stories counted, children with no story this month, where each line of a story came from): https://storyloop.space/sample-centre\n"));
  }
  assert.ok(!llms.includes("what a centre leader sees"));
});

test("the page has its own share card, held with the page", () => {
  const card = readFileSync(path.join(__dirname, "..", "app", "sample-centre", "opengraph-image.tsx"), "utf8");
  assert.match(card, /if \(!heldPageOn\("sample-centre"\)\) notFound\(\);/);
  assert.match(card, /title: "A sample centre\. Look around as its leader\."/);
  assert.doesNotMatch(card, /\$\d|NZ\$|A\$/, "no price on the card");
});
