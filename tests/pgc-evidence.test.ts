import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import PgcSheet from "../components/marketing/PgcSheet";
import { relatedFor } from "../components/marketing/guide-links";
import { rivalNames } from "../lib/blog-topics";
import { HELD_ROUTE_SLUGS, isHeldPath, liveLinks } from "../lib/buyer-pages";
import { EVENTS, sanitizeEventMetadata } from "../lib/analytics/events";
import { guideProductFor, guideProductHasDemo } from "../lib/guide-product";
import { HELD_PAGE_ON, heldPageOn } from "../lib/held-pages";
import {
  COUNCIL_QUOTES,
  PGC_DESCRIPTION,
  PGC_EXAMPLE,
  PGC_EXAMPLE_OUTCOME,
  PGC_FAQS,
  PGC_H1_LEAD,
  PGC_H1_REST,
  PGC_LLMS_LINE,
  PGC_PATH,
  PGC_SHEET_FOOTER,
  PGC_SHEET_NAME_RULE,
  PGC_SLUG,
  PGC_SOURCES,
  PGC_TITLE,
} from "../lib/pgc-evidence";
import { SEO_PAGES } from "../lib/seo-pages";
import { TE_WHARIKI_STRANDS } from "../lib/te-whariki-strands";

(globalThis as unknown as { React: typeof React }).React = React;

// 9 Dec 2026 (BUILD-PLAN-2 A1, PGC-FACTS.md): /professional-growth-cycle-evidence.

const page = readFileSync("app/professional-growth-cycle-evidence/page.tsx", "utf8");
const lib = readFileSync("lib/pgc-evidence.ts", "utf8");
const sheetSource = readFileSync("components/marketing/PgcSheet.tsx", "utf8");
const printSource = readFileSync("components/marketing/PgcPrintButton.tsx", "utf8");
const on = HELD_PAGE_ON[PGC_SLUG];

/** Every public word the page carries: the data, the page's own copy and the two components. */
const words = [page, lib, sheetSource, printSource, JSON.stringify(PGC_FAQS), JSON.stringify(PGC_EXAMPLE)].join("\n");

/** The sentences the fact checker allows (PGC-FACTS.md section 4), exactly, with their pages. */
const ALLOWED: Array<[string, string]> = [
  ["no requirement to create evidential documents", "Element-E"],
  ["the evidence of the Standards that comes from everyday teaching practice", "Element-A"],
  ["a focus on 'improving rather than proving' the Standards", "Element-A"],
  ["may play a useful role in supporting professional conversations", "Endorser_Guidelines.pdf"],
  ["There will be documentation in each setting that provides visibility of the process for participation in the professional growth cycle for teachers.", "Element-E"],
  ["Feedback might come from an observation. It might come from learners, caregivers or whānau, other teachers, leaders, or Principals", "Element-D"],
  ["Principals and professional leaders will confirm annually that each teacher has participated in the annual cycle", "Element-E"],
  ["The 2026 Standards will take effect from 1 January 2027.", "preparing-for-the-2026-standards"],
  ["the Professional Growth Cycle, which will form the basis for re-certification from 2027", "move-to-the-2026-standards"],
  ["For a time, this will mean using annual summary statements that reflect both the 2017 and 2026 Standards when making endorsements.", "preparing-for-the-2026-standards"],
  ["Endorsement decisions for the renewal of practising certificates are made every three years.", "move-to-the-2026-standards"],
];

test("held: the switch decides 404, noindex, the sitemap, llms.txt and every link", () => {
  assert.equal(on, true);
  assert.ok((HELD_ROUTE_SLUGS as readonly string[]).includes(PGC_SLUG));
  assert.equal(isHeldPath(PGC_PATH), !heldPageOn(PGC_SLUG));
  assert.equal(liveLinks([{ href: PGC_PATH }]).length, on ? 1 : 0);
  assert.match(page, /if \(!heldPageOn\(PGC_SLUG\)\) notFound\(\);/);
  assert.match(page, /if \(!heldPageOn\(PGC_SLUG\)\) return \{ robots: \{ index: false, follow: false \} \};/);
  assert.match(page, /robots: \{ index: true, follow: true \}/);
  assert.match(readFileSync("app/sitemap.ts", "utf8"), /\.\.\.\(heldPageOn\("professional-growth-cycle-evidence"\) \? \["professional-growth-cycle-evidence"\] : \[\]\)/);
  const llms = readFileSync("public/llms.txt", "utf8");
  assert.equal(llms.includes("https://storyloop.space/professional-growth-cycle-evidence"), on);
  if (on) assert.ok(llms.includes(PGC_LLMS_LINE), "the llms.txt line, word for word");
  assert.doesNotMatch(llms, /files a learning story as evidence/);
  // Its one link to another held page goes through that page's switch.
  assert.match(page, /const showLeader = heldPageOn\("show-your-leader"\);[\s\S]*\{showLeader && \([\s\S]*href="\/show-your-leader"/);
});

test("the pages the plan names link to it while it is on, and only through liveLinks", () => {
  const sectionLinks = (slug: string) => SEO_PAGES[slug].sections.flatMap((section) => liveLinks(section.links ?? []).map((link) => link.href));
  for (const slug of ["learning-story-examples-nz", "nz-learning-stories", "te-whariki-learning-stories", "how-to-check-a-learning-story", "ero-internal-evaluation"]) {
    assert.equal(sectionLinks(slug).includes(PGC_PATH), on, `${slug} section link`);
    assert.equal(relatedFor(slug).some((link) => link.href === PGC_PATH), on, `${slug} related card`);
    assert.equal(relatedFor(slug).length, 6, `${slug} still shows six related cards`);
  }
});

test("the first answer, title, heading and description are the fact checker's, and fit a search result", () => {
  assert.equal(PGC_TITLE, "Professional Growth Cycle Evidence: What Kaiako Already Have");
  assert.equal(`${PGC_H1_LEAD} ${PGC_H1_REST}`, "Professional Growth Cycle evidence: the practice you already have");
  assert.ok(PGC_TITLE.length <= 60, `title is ${PGC_TITLE.length}`);
  assert.ok(PGC_DESCRIPTION.length <= 155, `description is ${PGC_DESCRIPTION.length}`);
  assert.match(page, /title: \{ absolute: PGC_TITLE \}/);
  // Leo's audience rule: the title, heading and description never sell free material.
  for (const text of [PGC_TITLE, PGC_H1_LEAD, PGC_H1_REST, PGC_DESCRIPTION]) assert.doesNotMatch(text, /free|template|printable|download/i);
  const answer = page.slice(page.indexOf('data-testid="pgc-first-answer"'), page.indexOf("</p>", page.indexOf('data-testid="pgc-first-answer"')));
  const plain = answer.replace(/<Council quote="noDocuments" \/>/, '"no requirement to create evidential documents"').replace(/<Council quote="everyday" \/>/, '"the evidence of the Standards that comes from everyday teaching practice"').replace(/&apos;/g, "'").replace(/\s+/g, " ");
  for (const sentence of [
    "The Teaching Council's guidance for the Professional Growth Cycle says there is \"no requirement to create evidential documents\"; it speaks of naturally occurring evidence, \"the evidence of the Standards that comes from everyday teaching practice\".",
    "A learning story you wrote this term already shows what you noticed, what you made of it and what you did next for a child.",
    "You can choose to bring one to a professional conversation with your leader; it is your choice, not something the Council asks for.",
  ]) assert.ok(plain.includes(sentence), sentence);
});

test("only the fact checker's sentences are attributed to the Council, word for word, each linked to its page", () => {
  const quotes = Object.values(COUNCIL_QUOTES);
  assert.equal(quotes.length, ALLOWED.length);
  for (const [text, address] of ALLOWED) {
    const quote = quotes.find((q) => q.text === text);
    assert.ok(quote, `allowed: ${text}`);
    assert.ok(quote!.url.includes(address), `${text} links ${address}`);
    assert.match(quote!.url, /^https:\/\/(teachingcouncil\.nz\/en\/|res\.cloudinary\.com\/dwavcpl93\/)/);
  }
  // The page quotes through <Council quote=...>, which renders the text inside its link.
  assert.match(page, /<a href=\{url\}[^>]*>\s*\{text\}\s*<\/a>/);
  for (const source of PGC_SOURCES) assert.match(source.url, /^https:\/\/(teachingcouncil\.nz\/en\/|res\.cloudinary\.com\/dwavcpl93\/)/);
  // A quoted Council line in the questions is one of the allowed sentences (or part of one).
  for (const faq of PGC_FAQS) {
    for (const match of faq.a.matchAll(/"([^"]+)"/g)) assert.ok(ALLOWED.some(([text]) => text.includes(match[1].replace(/^refers to /, ""))), `FAQ quote: ${match[1]}`);
  }
});

test("it never says what the fact checker ruled out", () => {
  const lower = words.replace(/\/\*\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "").toLowerCase();
  for (const banned of [
    /council (requires|endorses|recommends|mentions) learning stor/,
    /learning stor(y|ies) (counts?|count) as/,
    /evidence (file|folder)/,
    /portfolio/,
    /file (it|this|your story) as evidence/,
    /no paperwork/,
    /from 1 january 2027[^.]*re-?certification/,
    /re-?certification[^.]*from 1 january 2027/,
    /prove your practice|show your practice for re-?certification/,
    /official (council |teaching council )?form(?! of)/,
    /signature/,
    /webinar/,
    /—/,
  ]) assert.doesNotMatch(lower, banned, String(banned));
  assert.deepEqual(rivalNames(words), []);
  assert.ok(!/refund|money back|guarantee|certificate of|accredit/i.test(words), "no new promise");
  // NZ spelling.
  assert.doesNotMatch(words.replace(/className=("[^"]*"|\{`[^`]*`\})/g, ""), /\b(practicing|organize|recognize|color|center)\b/);
});

test("the sheet is printed and written on by hand: no input, no form, nothing sent", () => {
  for (const source of [sheetSource, page]) assert.doesNotMatch(source, /<input|<textarea|<form|<select|contentEditable|fetch\(/);
  assert.doesNotMatch(printSource, /fetch\(/);
  const blank = renderToStaticMarkup(React.createElement(PgcSheet, { printId: "pgc-sheet" }));
  assert.match(blank, /id="pgc-sheet"/);
  assert.ok(blank.includes(PGC_SHEET_NAME_RULE.replace("'", "&#x27;")) && PGC_SHEET_NAME_RULE === "No child's name: use initials or none.");
  for (const label of ["Date", "What this story shows about my practice", "What I would try next", "My leader&#x27;s comment, or notes from our conversation (optional)"]) assert.ok(blank.includes(label), label);
  assert.ok(blank.includes(PGC_SHEET_FOOTER));
  assert.doesNotMatch(blank, /<input|<textarea|<form/);
  // Only the blank copy prints; the print button counts the tap with the page path only.
  assert.match(page, /<PgcSheet printId="pgc-sheet" \/>/);
  assert.match(page, /body \*:not\(:has\(#pgc-sheet\)\):not\(#pgc-sheet\):not\(#pgc-sheet \*\) \{ display: none !important; \}/);
  assert.match(printSource, /trackEvent\("pgc_record_print", \{ page: PGC_PATH \}\);\s*window\.print\(\);/);
  assert.deepEqual(Object.keys(EVENTS.pgc_record_print.keys), ["page"]);
  assert.equal(EVENTS.pgc_record_print.consent, "any");
  assert.deepEqual(sanitizeEventMetadata("pgc_record_print", { page: PGC_PATH }), { page: PGC_PATH });
});

test("the example is made up, written by hand, first names and initials only, with outcome words from the repo's data", () => {
  const filled = renderToStaticMarkup(React.createElement(PgcSheet, { filled: PGC_EXAMPLE.sheet }));
  assert.doesNotMatch(filled, /Tama/, "the sheet uses initials");
  assert.match(filled, /T\./);
  assert.match(page, /A made-up example/);
  assert.match(page, /Hana, Tama and Mere are made up/);
  assert.match(page, /\(made up\)/);
  const exploration = TE_WHARIKI_STRANDS.find((strand) => strand.slug === "mana-aoturoa-exploration")!;
  assert.ok(exploration.outcomes.includes(PGC_EXAMPLE_OUTCOME));
  assert.match(lib, /EXPLORATION\.outcomes\.find/);
});

test("the note box is the existing demo, once, straight after the example, with a jump on the first screen", () => {
  assert.deepEqual(guideProductFor(PGC_SLUG), { kind: "note", demo: "NZ", label: "Got a note from this week? Put it here." });
  assert.ok(guideProductHasDemo(PGC_SLUG));
  assert.equal(page.match(/<ProductBlockFor /g)?.length, 1);
  assert.doesNotMatch(page, /GuideProof|StoryDemo/);
  assert.match(page, /<GuideHero\s+tryNote/);
  const order = ["<GuideHero", 'id="example"', "<ProductBlockFor", 'id="sheet"', 'id="naturally-occurring-evidence"', 'id="faq"', "<GuideSources"].map((marker) => page.indexOf(marker));
  assert.ok(order.every((at, index) => at > 0 && (index === 0 || at > order[index - 1])), `order ${order}`);
});

test("every question is answered in one standalone paragraph, and the FAQ schema carries them", () => {
  assert.ok(PGC_FAQS.length >= 5);
  for (const faq of PGC_FAQS) {
    assert.ok(faq.q.endsWith("?"), faq.q);
    const count = faq.a.split(/\s+/).length;
    assert.ok(count >= 20 && count <= 80, `${faq.q}: ${count} words`);
  }
  assert.match(page, /"@type": "FAQPage"/);
  assert.match(page, /<GuideFaq items=\{PGC_FAQS\} \/>/);
});

test("RPS-1: the page has its own share card, held with the page, and twitter words", () => {
  const card = readFileSync("app/professional-growth-cycle-evidence/opengraph-image.tsx", "utf8");
  assert.match(card, /if \(!heldPageOn\(PGC_SLUG\)\) notFound\(\);/);
  assert.match(card, /title: `\$\{PGC_H1_LEAD\} \$\{PGC_H1_REST\}`/);
  assert.doesNotMatch(card, /\$\d|NZ\$|A\$/, "no price on the card");
  assert.match(readFileSync("app/professional-growth-cycle-evidence/page.tsx", "utf8"), /twitter: \{ card: "summary_large_image", title: PGC_TITLE, description: PGC_DESCRIPTION \}/);
});
