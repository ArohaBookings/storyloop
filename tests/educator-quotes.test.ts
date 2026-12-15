import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { EDUCATOR_QUOTES, QUOTE_ROLE_DEFAULT } from "../lib/educator-quotes";
import { rivalNames } from "../lib/blog-topics";

// Leo, 16 Dec 2026: show educators' own words with no name ("don't dox them").
test("every quote has words, a role and an audit date, and nothing that names a person", () => {
  assert.ok(EDUCATOR_QUOTES.length >= 1);
  for (const q of EDUCATOR_QUOTES) {
    assert.ok(q.words.trim().length > 0, q.id);
    assert.match(q.received, /^\d{4}-\d{2}-\d{2}$/);
    assert.ok(q.source.trim().length > 0, "where it came from is kept for our audit");
    assert.equal(rivalNames(q.words).length, 0, "public copy never names another product");
    assert.doesNotMatch(q.role, /[A-Z][a-z]+ [A-Z][a-z]+/, "the role is a role, not a name");
    assert.equal(Object.prototype.hasOwnProperty.call(q, "rating"), false, "no star rating nobody gave");
  }
});

test("the quote component shows the words and the role, never the audit fields", () => {
  const src = readFileSync("components/landing/EducatorQuotes.tsx", "utf8");
  assert.match(src, /quote\.words/);
  assert.match(src, /quote\.role/);
  assert.doesNotMatch(src, /quote\.(source|received)/);
  assert.doesNotMatch(src, /Star/, "no stars on words that came without a rating");
});

test("published reviews show the role, never the reviewer's name", () => {
  const src = readFileSync("components/landing/ReviewProof.tsx", "utf8");
  assert.doesNotMatch(src, /displayName/);
  assert.match(src, /QUOTE_ROLE_DEFAULT/);
  assert.equal(QUOTE_ROLE_DEFAULT, "Early childhood educator");
});

test("the quote sits under the signup form and before the educator page's last call to action", () => {
  const signup = readFileSync("app/(auth)/signup/page.tsx", "utf8");
  assert.ok(signup.indexOf("<SignupForm") < signup.indexOf("<EducatorQuotes"), "under the form, never above it");
  const page = readFileSync("app/for-educators/page.tsx", "utf8");
  assert.ok(page.indexOf("<EducatorQuotes") < page.indexOf("<GuideCta"));
});
