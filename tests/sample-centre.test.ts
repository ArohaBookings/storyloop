import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { buildSampleCentre, sampleCentreCountry, SAMPLE_ROOMS, WALKTHROUGH_FILM } from "../lib/sample-centre";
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
    assert.doesNotMatch(source, /\$\d|NZ\$|A\$|per month/, "no price on the page: the centre offer comes from CentreTrialWords");
  }
  const page = files[0];
  assert.match(page, /if \(!heldPageOn\("sample-centre"\)\) notFound\(\);/, "held: 404 when off");
  assert.match(page, /Everything here is made up/);
  assert.equal((page.match(/<SampleLabel \/>/g) ?? []).length >= 4, true, "Sample on every section and room card");
  assert.equal(HELD_PAGE_ON["sample-centre"], true);
});

test("the walkthrough film slot renders nothing until a file is named", () => {
  assert.equal(WALKTHROUGH_FILM, null);
  assert.equal(renderToStaticMarkup(React.createElement(WalkthroughFilm, { file: null, poster: null })), "");
  assert.equal(renderToStaticMarkup(React.createElement(WalkthroughFilm, { file: "../x.mp4", poster: null })), "", "only a plain file name in public/film");
  const html = renderToStaticMarkup(React.createElement(WalkthroughFilm, { file: "sample-centre-walkthrough.mp4", poster: "sample-centre-walkthrough.jpg" }));
  assert.match(html, /preload="none"/);
  assert.match(html, /src="\/film\/sample-centre-walkthrough.mp4"/);
  assert.match(html, /poster="\/film\/sample-centre-walkthrough.jpg"/);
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
