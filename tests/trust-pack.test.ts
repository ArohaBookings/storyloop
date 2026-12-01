import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { NOT_A_CONTRACT, TRUST_DOCUMENTS, trustDocumentBySlug } from "../lib/trust-pack";
import { HELD_PAGE_ON } from "../lib/held-pages";
import { TRUST_DOCS } from "../lib/analytics/events";

// F8 (3 Dec 2026): the trust pack, held OFF until Leo has read the documents.
const privacy = readFileSync("app/privacy/page.tsx", "utf8");

test("held off: /trust and its documents 404 until Leo switches them on", () => {
  assert.equal(HELD_PAGE_ON.trust, false);
  assert.match(readFileSync("app/trust/page.tsx", "utf8"), /if \(!heldPageOn\("trust"\)\) notFound\(\);/);
  assert.match(readFileSync("app/trust/[doc]/page.tsx", "utf8"), /if \(!heldPageOn\("trust"\)\) notFound\(\);/);
});

test("four documents, one per tracked doc, each with its own address", () => {
  assert.deepEqual(TRUST_DOCUMENTS.map((document) => document.doc).sort(), [...TRUST_DOCS].sort());
  for (const document of TRUST_DOCUMENTS) {
    assert.equal(trustDocumentBySlug(document.slug), document);
    assert.match(document.slug, /^[a-z-]+$/);
    assert.equal(document.summary.length, 3);
  }
  assert.equal(trustDocumentBySlug("../privacy"), null);
});

test("every fact is said word for word on /privacy, so there is one source", () => {
  for (const document of TRUST_DOCUMENTS) {
    for (const section of document.sections) {
      for (const fact of section.facts) assert.ok(privacy.includes(fact), `${document.doc}: /privacy does not say "${fact}"`);
    }
  }
});

test("no claim of a signed agreement, certificate or audit; no other product; no price", () => {
  const all = JSON.stringify(TRUST_DOCUMENTS) + NOT_A_CONTRACT;
  assert.match(NOT_A_CONTRACT, /It is not a contract\./);
  assert.doesNotMatch(all, /\bwe have signed|signed (?:a |our )?(?:data processing )?agreement with|certified|ISO ?27001|SOC ?2|audited/i);
  assert.doesNotMatch(all, /\$\d|NZ\$|A\$|per month|a month/i, "no price");
  assert.doesNotMatch(all, /—/, "no em dashes");
  const letter = TRUST_DOCUMENTS.find((document) => document.doc === "parent_letter")!;
  assert.ok(letter.template?.includes("[Centre name]"));
});
