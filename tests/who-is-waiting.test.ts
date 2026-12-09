import assert from "node:assert/strict";
import test from "node:test";
import fs from "node:fs";
import { showWhoIsWaiting, whoIsWaiting, WAITING_AFTER_DAYS } from "../lib/who-is-waiting";

const now = new Date("2026-12-10T00:00:00Z");
const daysAgo = (d: number) => new Date(now.getTime() - d * 86_400_000).toISOString();

test("children with no story for three weeks or more are listed, longest first; recent ones are counted", () => {
  const view = whoIsWaiting([
    { child_name: "Aria", created_at: daysAgo(40) },
    { child_name: "aria ", created_at: daysAgo(30) },
    { child_name: "Mia", created_at: daysAgo(3) },
    { child_name: "Leo", created_at: daysAgo(22) },
    { child_name: "Old", created_at: daysAgo(200) },
    { child_name: "", created_at: daysAgo(50) },
    { child_name: "Tama", created_at: daysAgo(WAITING_AFTER_DAYS - 1) },
  ], now);
  assert.deepEqual(view.waiting.map((c) => [c.name, c.weeks, c.stories]), [["aria", 4, 2], ["Leo", 3, 1]]);
  assert.equal(view.seenLately, 2, "Mia and Tama");
  assert.equal(view.children, 5, "Aria, Mia, Leo, Old, Tama; an empty name is not a child");
  assert.equal(showWhoIsWaiting(view, 7), true);
});

test("the same child by id across a name change counts once, under the latest name", () => {
  const view = whoIsWaiting([
    { child_id: "c1", child_name: "Charlotte", created_at: daysAgo(60) },
    { child_id: "c1", child_name: "Charlie", created_at: daysAgo(25) },
    { child_name: "Ben", created_at: daysAgo(1) },
  ], now);
  assert.deepEqual(view.waiting.map((c) => c.name), ["Charlie"]);
});

test("not shown when it cannot help", () => {
  assert.equal(showWhoIsWaiting(whoIsWaiting([{ child_name: "A", created_at: daysAgo(30) }, { child_name: "A", created_at: daysAgo(40) }], now), 2), false, "under three stories");
  assert.equal(showWhoIsWaiting(whoIsWaiting([{ child_name: "A", created_at: daysAgo(30) }, { child_name: "A", created_at: daysAgo(40) }, { child_name: "A", created_at: daysAgo(50) }], now), 3), false, "one child only");
  assert.equal(showWhoIsWaiting(whoIsWaiting([{ child_name: "A", created_at: daysAgo(1) }, { child_name: "B", created_at: daysAgo(2) }, { child_name: "B", created_at: daysAgo(3) }], now), 3), false, "nobody waiting");
});

test("History reads only child and date for the list, and the room-partner card skips centre accounts", () => {
  const page = fs.readFileSync("app/(app)/history/page.tsx", "utf8");
  assert.match(page, /const waiting = whoIsWaiting\(stories \?\? \[\]\);/);
  assert.match(page, /storyCount >= 3 && !plan\.startsWith\("centre"\) && !\(await getMembership\(user\.id\)\)/);
  const lib = fs.readFileSync("lib/who-is-waiting.ts", "utf8");
  assert.doesNotMatch(lib, /story_text|observations/, "never reads the notes or the story");
  const card = fs.readFileSync("components/app/RoomPartnerCard.tsx", "utf8");
  assert.doesNotMatch(card, /\bAI\b|written with/i, "no AI line in what she sends");
});
