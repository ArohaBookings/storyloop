import assert from "node:assert/strict";
import test from "node:test";
import { asAge } from "../lib/app/reading";

/**
 * What really stands where a story's age should be (counted on the live site, 30 December 2026). When no age is given the writer
 * hands back the words of its own question: "Not provided" was on 131 of 492 stories, by 7 of the 9 people who pay. In the app
 * a child's page would have said "Not provided, 3 stories", and nobody would have been asked for the age.
 */
test("words that say there is no age are no age", () => {
  for (const none of ["Not provided", "not provided", "Age not provided", "Not stated", "Age group: not stated", "not specified", "Not given", "Not known", "Unknown", "extracted or inferred age range", "", "  ", null, undefined, 3]) assert.equal(asAge(none), null, String(none));
});

test("an age is kept as they gave it", () => {
  for (const age of ["3-4 years", "2 - 3", "4-5", "0-12 months", "2.5 years", "3 years old", "3", "Mixed group", "Mixed", "preschool age", "3 years, 4 months", "about 2 years, exact age not provided"]) assert.equal(asAge(age), age);
  assert.equal(asAge("4 years, based on Marley's comment"), "4 years", "how the writer worked it out is not part of it, and names another child");
});
