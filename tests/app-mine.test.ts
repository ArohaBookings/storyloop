import { loggedBy, person, setClock, startServer, uuid, type Row } from "./fixtures/app-server";
import assert from "node:assert/strict";
import test from "node:test";
import { GET as mine } from "../app/api/app/mine/route";

/** The top of Me: the last twelve months of writing, week by week, and what they came to. Made-up people only. */
setClock("2026-12-29T00:42:00Z");
const PANIA = person(1, "Pania");
const JOSH = person(2, "Josh");
const [NIKAU, ISLA] = [1, 2].map((n) => uuid(n, "c"));
const id = (n: number) => uuid(n, "5");
const story = (n: number, child: string | null, childId: string | null, at: string, over: Row = {}): Row => ({
  id: id(n), user_id: PANIA.id, child_id: childId, child_name: child, observations: "Six words were in my note.", location: "NZ",
  story_text: "A story of ten words was made from my note.", metadata: {}, created_at: at, ...over,
});
const room = (over: Record<string, Row[]> = {}) => startServer({
  people: [PANIA, JOSH],
  tables: {
    child_profiles: [{ id: NIKAU, user_id: PANIA.id, name: "Nīkau" }, { id: ISLA, user_id: PANIA.id, name: "Isla" }],
    stories: [
      story(1, "Nīkau", NIKAU, "2025-11-20T01:00:00Z"),
      story(2, "Nikau", null, "2026-01-04T10:59:00Z"),
      story(3, "Isla", ISLA, "2026-12-01T01:00:00Z"),
      story(4, "Hēmi", null, "2026-12-28T20:00:00Z", { observations: null }),
      story(5, "Hēmi", null, "2026-12-28T21:00:00Z", { observations: "This note is much longer than the few words it became, and that is all right.", story_text: "Short." }),
      story(90, "Isla", null, "2026-12-28T01:00:00Z", { user_id: JOSH.id }),
    ],
    family_replies: [
      { link_id: uuid(1, "f"), story_id: id(3), child_id: ISLA, user_id: PANIA.id, body: "Lovely.", created_at: "2026-12-02T01:00:00Z", seen_at: "2026-12-02T02:00:00Z" },
      { link_id: uuid(1, "f"), story_id: id(1), child_id: NIKAU, user_id: PANIA.id, body: "Last year.", created_at: "2025-12-02T01:00:00Z" },
      { link_id: uuid(9, "f"), story_id: id(90), child_id: ISLA, user_id: JOSH.id, body: "Josh's.", created_at: "2026-12-29T01:00:00Z" },
    ],
    family_shares: [{ story_id: id(3), child_id: ISLA, user_id: PANIA.id, shared_at: "2026-12-01T02:00:00Z" }, { story_id: id(90), child_id: ISLA, user_id: JOSH.id, shared_at: "2026-12-28T02:00:00Z" }],
    story_checks: [{ story_id: id(3), user_id: PANIA.id, token_hash: "a", status: "approved", decided_at: "2026-12-03T01:00:00Z", created_at: "2026-12-02T01:00:00Z", expires_at: "2027-01-02T01:00:00Z" }],
    centre_story_reviews: [
      { centre_id: uuid(1, "9"), story_id: id(3), author_id: PANIA.id, status: "ok", updated_at: "2026-12-04T01:00:00Z" },
      { centre_id: uuid(1, "9"), story_id: id(4), author_id: PANIA.id, status: "ok", updated_at: "2026-12-29T00:10:00Z" },
      { centre_id: uuid(1, "9"), story_id: id(5), author_id: PANIA.id, status: "note", updated_at: "2026-12-29T00:11:00Z" },
    ],
    ...over,
  },
});
const ask = (server: ReturnType<typeof room>, query = "") => server.as(PANIA).get(`/api/app/mine${query}`, mine);

test("the last twelve months: 53 weeks that end with this one, each story on the day it was where they are", async () => {
  const { status, body } = await ask(room());
  assert.equal(status, 200, JSON.stringify(body));
  assert.deepEqual([body.year, body.from, body.today, body.weeks.length], [null, "2025-12-29", "2026-12-29", 53]);
  assert.deepEqual([body.weeks[0].from, body.weeks.at(-1).from], ["2025-12-29", "2026-12-28"]);
  assert.deepEqual(body.weeks.filter((week: Row) => week.stories), [
    { from: "2025-12-29", stories: 1 }, // 9.59pm on Sunday the 4th in Sydney
    { from: "2026-11-30", stories: 1 },
    { from: "2026-12-28", stories: 2 },
  ]);
});

test("what they came to: only that time, only theirs, and never less than nothing", async () => {
  const { body } = await ask(room());
  assert.deepEqual(body.stories, { month: 3, year: 4, ever: 5 });
  assert.equal(body.children, 3, "Nīkau with and without a macron is one child");
  assert.deepEqual(body.families, { shared: 1, replies: 1 });
  assert.deepEqual(body.leader, { yes: 2 }, "one story is one yes, whichever way it was said");
  assert.deepEqual(body.words, { notes: 28, stories: 31, saved: 18 }, "10 less 6 twice, 10 with no note kept, and nothing taken off for the long note");
  assert.equal(body.partial, false);
});

test("in January nothing they wrote has gone: the ring runs back a year from today, whatever the date", async () => {
  setClock("2027-01-19T00:00:00Z");
  try {
    const { body } = await ask(room());
    assert.deepEqual([body.year, body.from, body.weeks.length, body.weeks.at(-1)], [null, "2026-01-19", 53, { from: "2027-01-18", stories: 0 }]);
    assert.deepEqual(body.stories, { month: 0, year: 3, ever: 5 }, "January's first week a year ago has dropped off the end");
  } finally {
    setClock("2026-12-29T00:42:00Z");
  }
});

test("one whole year by itself, from its first Monday to its last week, for looking back", async () => {
  const { body } = await ask(room(), "?year=2025");
  assert.deepEqual([body.year, body.from, body.weeks.length, body.weeks.at(-1).from], [2025, "2025-01-01", 53, "2025-12-29"]);
  assert.deepEqual([body.stories, body.children, body.families, body.leader], [{ month: 3, year: 1, ever: 5 }, 1, { shared: 0, replies: 1 }, { yes: 0 }]);
  assert.deepEqual((await ask(room(), "?year=2026")).body.stories.year, 4);
  setClock("2026-12-31T13:30:00Z"); // half past midnight on 1 January in Sydney
  try {
    assert.deepEqual((await ask(room(), "?year=2027")).body.weeks.length, 53, "a year that has begun has all its weeks");
    assert.equal((await ask(room(), "?year=2028")).status, 400);
  } finally {
    setClock("2026-12-29T00:42:00Z");
  }
  for (const bad of ["2027", "2019", "last", "20 26", "2026.5"]) assert.deepEqual([bad, (await ask(room(), `?year=${encodeURIComponent(bad)}`)).body.code], [bad, "invalid"]);
});

test("nobody who has written nothing is given anything but noughts, and every week is there", async () => {
  const { status, body } = await ask(room({ stories: [], family_replies: [], family_shares: [], story_checks: [], centre_story_reviews: [] }));
  assert.equal(status, 200);
  assert.deepEqual([body.stories, body.children, body.words.saved, body.weeks.every((week: Row) => week.stories === 0)], [{ month: 0, year: 0, ever: 0 }, 0, 0, true]);
});

test("something that cannot be read is said, never shown as none", async () => {
  for (const table of ["stories", "family_replies", "family_shares", "story_checks", "centre_story_reviews"]) {
    const server = room();
    server.fail(table);
    const { result } = await loggedBy(() => ask(server));
    assert.deepEqual([table, result.status, result.body.code], [table, 500, "failed"]);
  }
});

test("signed out", async () => {
  assert.equal((await room().signedOut.get("/api/app/mine", mine)).status, 401);
});
