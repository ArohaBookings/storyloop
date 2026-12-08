import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import CentreProofLine, { accuracyDate, centreProofSentence } from "../components/centre/CentreProofLine";
import { ACCURACY_REPORT } from "../lib/accuracy-report";
import { EVENTS } from "../lib/analytics/events";
import { centreTrialWords } from "../lib/centre-offer";
import { HELD_PAGE_ON } from "../lib/held-pages";
import { rivalNames } from "../lib/blog-topics";

(globalThis as unknown as { React: typeof React }).React = React;

// B2 (9 Dec 2026): proof and "what happens next" under "Start your centre free", and a leader line under /pricing's table.

const SOURCE = "components/centre/CentreProofLine.tsx";
const text = (html: string) => html.replace(/<!--.*?-->/g, "").replace(/<[^>]+>/g, "").replace(/&#x27;|&apos;/g, "'").replace(/\s+/g, " ").trim();

test("the proof reads the report's numbers and date, and says what /accuracy says", () => {
  const html = renderToStaticMarkup(React.createElement(CentreProofLine, { trialWords: centreTrialWords(new Date()) }));
  const words = text(html);
  const R = ACCURACY_REPORT;
  assert.ok(words.includes(`${R.drafts - R.wordsInChildMouth} of ${R.drafts} drafts`), words);
  assert.ok(words.includes(`from ${R.notes} notes`));
  assert.ok(words.includes(accuracyDate(R.date)));
  assert.equal(accuracyDate("2026-09-23"), "23 September 2026");
  // /accuracy's own headline label, word for word.
  assert.match(readFileSync("app/accuracy/page.tsx", "utf8"), /label: "drafts kept every child's quote word for word"/);
  assert.ok(words.includes("drafts from") && words.includes("kept every child's quote word for word"));
  assert.match(html, /href="\/accuracy"/);
  assert.match(html, /href="\/data-sheet"/);
  // A worse report changes the sentence; it never keeps saying all.
  assert.equal(
    centreProofSentence({ date: "2027-01-05", notes: 24, drafts: 48, wordsInChildMouth: 2 }),
    "In our latest accuracy test (5 January 2027), 46 of 48 drafts from 24 notes kept every child's quote word for word.",
  );
});

test("no number is typed into the component", () => {
  const source = readFileSync(SOURCE, "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/\{\/\*[\s\S]*?\*\/\}/g, "");
  for (const literal of [/\b48\b/, /\b24\b/, /\b23\b/, /September/, /\b0 of\b/]) assert.ok(!literal.test(source), String(literal));
});

test("three next steps, the free period only from the shared wording, and nothing new promised", () => {
  const html = renderToStaticMarkup(React.createElement(CentreProofLine, { trialWords: centreTrialWords(new Date()) }));
  const steps = html.slice(html.indexOf('data-testid="centre-next-steps"'));
  assert.equal((steps.match(/<li>/g) ?? []).length, 3);
  assert.ok(text(steps).includes(`It is ${centreTrialWords(new Date())}, no card.`));
  const source = readFileSync(SOURCE, "utf8");
  assert.match(source, /It is <CentreTrialWords initial=\{trialWords\} \/>, no card\./);
  // The server works the words out, so a page built in December hydrates cleanly in January.
  for (const page of ["app/[slug]/page.tsx", "app/sample-centre/page.tsx"]) {
    assert.match(readFileSync(page, "utf8"), /<CentreProofLine trialWords=\{centreTrialWords\(new Date\(\)\)\}/, page);
  }
  assert.ok(!/31 January|30 days|free month/.test(source.replace(/\/\*[\s\S]*?\*\//g, "")), "never a typed length");
  // Line 3 gives the most she sees: a member with a ticked "add me" on a check claimed in this centre (added by the
  // tick, or invited after it) has her counts hidden until she shares (lib/centre-roster-privacy.ts tickJoinedIds).
  assert.ok(text(steps).includes("You read the stories each educator chooses to share, with the note each came from. Beyond those, the most you see is how many stories she writes and when."));
  assert.ok(!/you invite, you see|educator you invite/.test(text(steps)), "never that inviting her is enough to see her counts");
  const words = text(html);
  assert.ok(!/refund|money back|set ?up for you|we set|guarantee|certif|accredit/i.test(words), "no new promise");
  assert.ok(!words.includes("—"), "no em dash");
  assert.deepEqual(rivalNames(words), []);
});

test("/for-centres and /sample-centre render it under the start button", () => {
  const guide = readFileSync("app/[slug]/page.tsx", "utf8");
  const hero = guide.slice(guide.indexOf('page.slug === "for-centres" ? ('), guide.indexOf('page.slug === "learning-story-software-cost-for-centres" ? ('));
  assert.ok(hero.indexOf("Start your centre free") < hero.indexOf("<CentreProofLine"));
  assert.ok(hero.indexOf("<CentrePriceWords />") < hero.indexOf("<CentreProofLine"));
  assert.ok(hero.indexOf("<CentreProofLine") < hero.indexOf('href="/sample-centre"'), "before the sample-centre button");
  const sample = readFileSync("app/sample-centre/page.tsx", "utf8");
  assert.match(sample, /<SampleStartButton step=\{3\} className="w-full sm:w-auto" \/>\s*\{\/\*[^}]*\*\/\}\s*<CentreProofLine/);
});

test("the /pricing leader line sits in the route, follows its switch, and is absent from components/landing", () => {
  const guide = readFileSync("app/[slug]/page.tsx", "utf8");
  const block = guide.slice(guide.indexOf('<SampleCentreLine surface="pricing"'), guide.indexOf("{/* A finished example first"));
  assert.match(block, /\{heldPageOn\("show-your-leader"\) && \(/);
  assert.match(block, /Want your whole centre on it\?\{" "\}\s*<Link href="\/show-your-leader"/);
  assert.match(block, /min-h-\[44px\]/);
  assert.equal(typeof HELD_PAGE_ON["show-your-leader"], "boolean");
  for (const file of ["components/landing/Pricing.tsx", "components/landing/Navbar.tsx", "components/landing/Footer.tsx"]) {
    const landing = readFileSync(file, "utf8");
    assert.ok(!landing.includes("CentreProofLine") && !landing.includes("Want your whole centre on it"), file);
  }
});

test("centre_proof_seen carries the page path only, once per view", () => {
  assert.equal(EVENTS.centre_proof_seen.consent, "any");
  assert.deepEqual(Object.keys(EVENTS.centre_proof_seen.keys), ["page"]);
  assert.match(readFileSync(SOURCE, "utf8"), /useSeen\(box, \{ onSeen: \(\) => trackEvent\("centre_proof_seen", \{ page: window\.location\.pathname \}\) \}\)/);
});

test("RPC-3: on /for-centres the proof block (div, p, ol) sits in a div, never inside a span", () => {
  const route = readFileSync("app/[slug]/page.tsx", "utf8");
  const at = route.indexOf("<CentreProofLine");
  const opened = route.lastIndexOf('<div className="flex flex-col gap-1">', at);
  assert.ok(opened > 0 && opened > route.lastIndexOf('<span className="flex flex-col gap-1">', at), "the column that holds it is a div");
  assert.match(route.slice(at), /^<CentreProofLine[^\n]*\/>\s*<\/div>/);
});
