import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { inSummarySeason, nextReadyChild, seasonCard, seasonCardLine, seasonZoneFor, SEASON_MIN_CHILDREN } from "../lib/season";
import { buildYearBoard, type YearChild, type YearStory } from "../lib/year-board";
import { SEASON_PUSH_ON } from "../lib/build-switches";
import SeasonCard from "../components/app/SeasonCard";

(globalThis as unknown as { React: typeof React }).React = React;

// F7 (3 Dec 2026): the end-of-year summary push. Made-up children only.

test("the season runs 1 November to 20 December in her own zone", () => {
  assert.equal(inSummarySeason(new Date("2026-12-02T09:00:00+13:00")), true);
  assert.equal(inSummarySeason(new Date("2026-11-01T00:30:00+13:00")), true, "just after midnight on 1 Nov in Auckland");
  assert.equal(inSummarySeason(new Date("2026-10-31T23:30:00+13:00")), false);
  assert.equal(inSummarySeason(new Date("2026-12-20T23:00:00+13:00")), true);
  assert.equal(inSummarySeason(new Date("2026-12-21T00:30:00+13:00")), false, "21 Dec in Auckland");
  // 21 Dec 00:30 in Auckland is still 20 Dec 22:30 in Sydney.
  assert.equal(inSummarySeason(new Date("2026-12-21T00:30:00+13:00"), "Australia/Sydney"), true);
  assert.equal(inSummarySeason(new Date("2026-07-01T12:00:00Z")), false);
  assert.equal(inSummarySeason(new Date("2026-12-02T00:00:00Z"), "Not/AZone"), true, "a bad zone falls back to Auckland");
  assert.equal(seasonZoneFor("EYLF"), "Australia/Sydney");
  assert.equal(seasonZoneFor("NZ"), "Pacific/Auckland");
  assert.equal(seasonZoneFor(null), "Pacific/Auckland");
});

const DEC = new Date("2026-12-02T09:00:00+13:00");

test("the card shows from three children, in season, with the ready count", () => {
  assert.equal(SEASON_MIN_CHILDREN, 3);
  assert.deepEqual(seasonCard({ ready: 2, children: 5 }, DEC, "Pacific/Auckland", true), { ready: 2, children: 5 });
  assert.equal(seasonCard({ ready: 2, children: 2 }, DEC, "Pacific/Auckland", true), null, "fewer than three children");
  assert.equal(seasonCard({ ready: 2, children: 5 }, new Date("2026-09-01T00:00:00Z"), "Pacific/Auckland", true), null, "out of season");
  assert.equal(seasonCardLine({ ready: 4, children: 12 }), "End-of-year summaries: 4 of your 12 children are ready.");
  assert.equal(seasonCardLine({ ready: 1, children: 3 }), "End-of-year summaries: 1 of your 3 children is ready.");
  assert.match(seasonCardLine({ ready: 0, children: 3 }), /none of your 3 children/);
});

const children: YearChild[] = ["Ana", "Mia", "Theo", "Zoe"].map((name, index) => ({ id: `c${index}`, name: `${name} Sample`, age_group: null, interests: null, home_languages: null }));
const stories = (childId: string, n: number): YearStory[] => Array.from({ length: n }, (_, i) => ({ child_id: childId, child_name: null, created_at: `2026-0${(i % 9) + 1}-10T00:00:00Z`, outcomes: null, next_steps: null }));

test("next child ready for a summary goes round the ready children only", () => {
  const board = buildYearBoard(children, [...stories("c0", 3), ...stories("c1", 5), ...stories("c2", 1), ...stories("c3", 4)], DEC);
  const ready = board.rows.filter((row) => !row.thin).map((row) => row.id);
  assert.deepEqual(ready.sort(), ["c0", "c1", "c3"]);
  const first = nextReadyChild(board, ready[0]!);
  assert.ok(first && first.id !== ready[0], "never the same child");
  assert.notEqual(first!.id, "c2", "a thin child is never next");
  assert.equal(first!.readyLeft, 2);
  assert.equal(first!.name.includes(" "), false, "first name only");
  // Round the list: from the last ready child back to the first.
  const order = board.rows.filter((row) => !row.thin).map((row) => row.id!);
  assert.equal(nextReadyChild(board, order[order.length - 1])!.id, order[0]);
  // From a thin child (her page is open anyway), the first ready one.
  assert.equal(nextReadyChild(board, "c2")!.id, order[0]);
  const lonely = buildYearBoard(children, stories("c0", 3), DEC);
  assert.equal(nextReadyChild(lonely, "c0"), null, "the only ready child: no link");
});

test("SEASON_PUSH_ON off: no season card, no next child, no notes link", () => {
  assert.equal(typeof SEASON_PUSH_ON, "boolean");
  assert.equal(seasonCard({ ready: 2, children: 5 }, DEC, "Pacific/Auckland", false), null);
  if (!SEASON_PUSH_ON) assert.equal(renderToStaticMarkup(React.createElement(SeasonCard, { facts: { ready: 2, children: 5 } })), "");
  else assert.match(renderToStaticMarkup(React.createElement(SeasonCard, { facts: { ready: 2, children: 5 } })), /2 of your 5 children are ready.[\s\S]*href="\/year"/);
  assert.match(readFileSync("app/(app)/dashboard/page.tsx", "utf8"), /if \(SEASON_PUSH_ON && !centreCardUp && !showQuietNudge && insights\.childrenTotal >= 3 && inSummarySeason\(\)\) \{/);
  assert.match(readFileSync("app/(app)/children/[id]/transition/page.tsx", "utf8"), /if \(SEASON_PUSH_ON && statementFramework\) \{/);
  assert.match(readFileSync("app/(app)/year/page.tsx", "utf8"), /\{SEASON_PUSH_ON && row\.thin && \(/);
  // The drafter is untouched: the link sits beside it on the page, not inside it.
  assert.doesNotMatch(readFileSync("components/app/ChildStatementDrafter.tsx", "utf8"), /NextChildLink|SEASON_PUSH_ON/);
});
