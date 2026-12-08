import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import SampleCentreLine, { SAMPLE_CENTRE_LINE_WORDS } from "../components/centre/SampleCentreLine";
import { HELD_PAGE_ON } from "../lib/held-pages";
import { PLAN_DEFINITIONS } from "../lib/plans";
import { sampleCentreQuestions } from "../lib/sample-centre";
import { rivalNames } from "../lib/blog-topics";

(globalThis as unknown as { React: typeof React }).React = React;

// 8 Dec 2026: the sample centre gets a breadcrumb, a leader's questions, and one plain line from every leader page.

test("the line to the sample centre follows its held switch", () => {
  const html = renderToStaticMarkup(React.createElement(SampleCentreLine, { surface: "test" }));
  if (HELD_PAGE_ON["sample-centre"]) {
    assert.match(html, /href="\/sample-centre"/);
    assert.ok(html.includes(SAMPLE_CENTRE_LINE_WORDS));
    assert.match(html, /data-track="sample_centre_line_test"/);
  } else {
    assert.equal(html, "");
  }
  assert.equal(SAMPLE_CENTRE_LINE_WORDS, "See a sample centre, no account");
  assert.match(readFileSync("components/centre/SampleCentreLine.tsx", "utf8"), /if \(!heldPageOn\("sample-centre"\)\) return null;/);
});

test("every leader page that lacked it now carries the line", () => {
  const guide = readFileSync("app/[slug]/page.tsx", "utf8");
  // The leader guides (/ero-*, /nqs-*, /assessment-and-rating-evidence, /choosing-documentation-software) are CENTRE_SLUGS.
  assert.match(guide, /\{CENTRE_SLUGS\.has\(page\.slug\) && page\.slug !== "for-centres" && <SampleCentreLine surface="guide"/);
  const start = guide.indexOf("const CENTRE_SLUGS");
  const list = guide.slice(start, guide.indexOf("]);", start));
  for (const slug of ["ero-early-childhood-regulation-2026", "nqs-standards", "nqs-standard-1-3-assessment-and-planning", "assessment-and-rating-evidence", "ero-internal-evaluation", "choosing-documentation-software"]) {
    assert.ok(list.includes(`"${slug}"`), slug);
  }
  assert.match(readFileSync("app/ai-policy/page.tsx", "utf8"), /<SampleCentreLine surface="ai_policy"/);
  assert.match(readFileSync("app/data-sheet/page.tsx", "utf8"), /<SampleCentreLine surface="data_sheet"/);
  // /pricing carries it from the route, never from components/landing (the home page must not change, Leo 9 Dec).
  assert.match(guide, /\{page\.slug === "pricing" && \(\s*<div className="mx-auto max-w-2xl px-4">\s*<SampleCentreLine surface="pricing"/);
  assert.ok(!readFileSync("components/landing/Pricing.tsx", "utf8").includes("SampleCentreLine"));
});

test("the sample centre has a visible breadcrumb under /for-centres and a BreadcrumbList", () => {
  const page = readFileSync("app/sample-centre/page.tsx", "utf8");
  assert.match(page, /<nav aria-label="Breadcrumb"[\s\S]*href="\/for-centres"[\s\S]*aria-current="page">A sample centre</);
  assert.match(page, /"@type": "BreadcrumbList"/);
  assert.match(page, /name: "For centres", item: `\$\{SITE_URL\}\/for-centres`/);
});

test("the leader's questions: about 300 words, prices from lib/plans.ts, the free period as the token, nothing new promised", () => {
  const items = sampleCentreQuestions();
  const text = items.map((item) => `${item.question} ${item.answer}`).join(" ");
  const words = text.split(/\s+/).length;
  assert.ok(words >= 250 && words <= 380, `${words} words`);
  for (const key of ["centre_starter", "centre_growth"] as const) {
    const plan = PLAN_DEFINITIONS.find((p) => p.key === key)!;
    assert.ok(text.includes(`NZ$${plan.price.NZD}`) && text.includes(`A$${plan.price.AUD}`), key);
  }
  assert.ok(text.includes("{centre_trial}"));
  assert.ok(!/31 January|refund|money back|set ?up for you|we set|guarantee/i.test(text), "no new promise and no fixed date");
  assert.ok(!text.includes("—"), "no em dash");
  assert.deepEqual(rivalNames(text), []);
  assert.ok(/ERO/.test(text) && /Quality Area 1/.test(text), "evidence for ERO and for assessment and rating");
  assert.ok(/made up/.test(text));
});

test("RRM-1: rooms belong to the made-up example; nothing promises rooms in a real centre", () => {
  const page = readFileSync("app/sample-centre/page.tsx", "utf8");
  assert.match(page, /Everything here is made up: the centre, its rooms,/);
  assert.ok(!page.includes("It is what your team view shows"), "the old line carried the rooms into the real view");
  // app/(app)/centre/page.tsx: "{n} stories in 30 days · last wrote"; components/app/TeamReviewQueue.tsx: "{author}'s note".
  // RP2-1 (9 Dec, tester): the most a leader sees; a ticked-then-invited educator's counts are hidden (lib/centre-roster-privacy.ts).
  assert.match(page, /In your own centre you read the stories an educator shares, with the note each came from\. Beyond those, the most you see is how many stories she writes, and when\./);
  assert.ok(!page.includes("each educator you invite"));
  assert.match(page, /Rooms are part of this made-up example\. Your own centre page counts stories by educator\./);
  assert.ok(sampleCentreQuestions()[0].answer.startsWith("Stories counted each month show that assessment and planning keep happening. "));
  for (const file of ["app/sample-centre/page.tsx", "lib/resources-hub.ts", "app/show-your-leader/page.tsx", "public/llms.txt", "lib/sample-centre.ts"]) {
    const text = readFileSync(file, "utf8").split("\n").filter((line) => !/^\s*(\*|\/\/)/.test(line)).join("\n");
    assert.ok(!/stories by room|every room/i.test(text), `${file} still says "stories by room"`);
  }
});
