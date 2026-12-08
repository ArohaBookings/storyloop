import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import EroEvaluationExample from "../components/marketing/EroEvaluationExample";
import { eroInternalEvaluationExample } from "../lib/ero-example";
import { buildSampleCentre } from "../lib/sample-centre";
import { DEC_2026_PAGES } from "../lib/seo-pages-2026-12";
import { rivalNames } from "../lib/blog-topics";

(globalThis as unknown as { React: typeof React }).React = React;

// 8 Dec 2026: /ero-internal-evaluation opens on a finished, made-up evaluation that agrees with /sample-centre.

for (const day of ["2026-12-10T09:00:00+13:00", "2027-01-20T09:00:00+13:00", "2027-06-01T09:00:00+12:00"]) {
  test(`the example agrees with the sample centre on ${day.slice(0, 10)}`, () => {
    const now = new Date(day);
    const centre = buildSampleCentre(now, "NZ");
    const example = eroInternalEvaluationExample(now);
    assert.ok(example.evidence.startsWith(`${centre.storiesThisMonth} stories in the last 30 days`), example.evidence);
    for (const room of centre.rooms) assert.ok(example.evidence.includes(`${room.name} ${room.stories}`), room.name);
    const withStory = centre.rooms.reduce((sum, room) => sum + room.withStory, 0);
    assert.ok(example.evidence.includes(`${withStory} of ${centre.children} children`));
    for (const child of centre.withoutStory.slice(0, 1)) {
      assert.ok(example.noticed.includes(child.name) && example.noticed.includes(child.room), example.noticed);
      assert.ok(example.nextStep.includes(child.name));
    }
    const text = Object.values(example).join(" ");
    assert.ok(!text.includes("—"), "no em dash");
    assert.deepEqual(rivalNames(text), []);
  });
}

test("the example renders as made up, with all four parts", () => {
  const html = renderToStaticMarkup(React.createElement(EroEvaluationExample));
  for (const label of ["Our question", "The evidence", "What we noticed", "Next step", "Made-up example"]) assert.ok(html.includes(label), label);
  assert.match(html, /no real centre, child or kaiako/);
});

test("the ERO page's heading carries ERO and the example sits on its first screen", () => {
  assert.equal(DEC_2026_PAGES["ero-internal-evaluation"].heading, "ERO internal evaluation, using the stories your team already writes.");
  const page = readFileSync("app/[slug]/page.tsx", "utf8");
  assert.match(page, /\{productHero && <ProductHero region=\{productHero\} \/>\}\s*\{eroExample && <EroEvaluationExample \/>\}/, "right under the heading");
  // Every source is ERO's own page.
  for (const source of DEC_2026_PAGES["ero-internal-evaluation"].sources ?? []) assert.match(source.url, /^https:\/\/(www\.|evidence\.)?ero\.govt\.nz\//);
});
