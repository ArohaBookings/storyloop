import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import { CENTRE_TRIAL_DAYS, centreFreeClause, centreTrialEnd } from "../lib/centre-offer";

/**
 * 15 Dec 2026: two lines inside the app told an educator "centres are free on
 * StoryLoop until 31 January 2027" as plain text. From 1 January 2027 (New
 * Zealand time) a new centre gets 30 days from the day it starts, so the fixed
 * date would be wrong for the whole of January and stale after it. The clause
 * now comes from the same rule checkout uses (centreTrialEnd).
 */

test("before 1 January 2027 (NZ) the clause is the sentence the app showed, word for word", () => {
  for (const at of ["2026-12-15T12:00:00+13:00", "2026-12-31T23:59:59+13:00"]) {
    assert.ok(centreTrialEnd(new Date(at)), at);
    assert.equal(centreFreeClause(new Date(at)), "centres are free on StoryLoop until 31 January 2027", at);
  }
});

test("from 1 January 2027 (NZ) the clause names the 30 days checkout gives, and no date", () => {
  for (const at of ["2027-01-01T00:00:00+13:00", "2027-01-20T09:00:00+13:00", "2027-02-01T00:00:00+13:00", "2027-06-30T12:00:00+12:00"]) {
    assert.equal(centreTrialEnd(new Date(at)), null, at);
    const clause = centreFreeClause(new Date(at));
    assert.equal(clause, `a centre's first ${CENTRE_TRIAL_DAYS} days on StoryLoop are free`, at);
    assert.doesNotMatch(clause, /January|2027/, at);
  }
});

test("capital: the same clause opens a sentence", () => {
  assert.equal(centreFreeClause(new Date("2026-12-15T12:00:00+13:00"), true), "Centres are free on StoryLoop until 31 January 2027");
  assert.equal(centreFreeClause(new Date("2027-01-05T12:00:00+13:00"), true), `A centre's first ${CENTRE_TRIAL_DAYS} days on StoryLoop are free`);
});

test("no screen inside the app writes the fixed date as plain text any more", () => {
  // Read from the repository root, as the other source checks do (tests/buyer-pages.test.ts).
  const walk = (dir: string): string[] =>
    readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
      entry.isDirectory() ? walk(join(dir, entry.name)) : /\.tsx?$/.test(entry.name) ? [join(dir, entry.name)] : [],
    );
  const offenders = [...walk("components/app"), ...walk("app/(app)")].filter((file) => /31 January 2027/.test(readFileSync(file, "utf8")));
  assert.deepEqual(offenders, []);
});
