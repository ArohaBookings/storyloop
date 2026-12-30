import assert from "node:assert/strict";
import test from "node:test";
import { getTeam } from "../lib/app/team";
import { CENTRE, MOANA, REWA, TUI, signedInAs, told, user } from "./fixtures/app-person";
import { MemorySupabase, type Row } from "./fixtures/memory-supabase";

/** GET /api/app/team (29 Dec 2026): the stories a leader's educators chose to share, for the Team tab. */
const NOW = new Date("2026-12-29T00:42:00.000Z");
const story = (n: number, more: Row = {}): Row => ({ id: `7d3b1c52-aaaa-4000-8000-00000000000${n}`, user_id: MOANA, child_name: "Ari", story_text: "Ari built a tower with the long blocks and counted every one of them out loud, from one all the way to eight, before it wobbled and fell down. Everybody at the mat cheered.", observations: "Ari built a tower. counted to 8", outcomes: ["a", "b", "c", "d", "e"], metadata: {}, created_at: `2026-12-2${n}T00:00:00+00:00`, ...more });
const member = (id: string, role: string, shares: boolean) => ({ centre_id: CENTRE, user_id: id, role, status: "active", shares_stories: shares, joined_at: "2026-10-01T00:00:00Z", shares_stories_since: shares ? "2026-10-02T00:00:00Z" : null });

function world({ plan = "centre_starter", role = "owner", members = [member(MOANA, "educator", true), member(TUI, "educator", false)], stories = [] as Row[], tables = {} as Record<string, Row[]>, framework = "NZ" } = {}) {
  const leads = role === "owner";
  return new MemorySupabase({
    users: [user(REWA, "rewa@example.nz")],
    tables: {
      profiles: [
        { id: REWA, email: "rewa@example.nz", full_name: "Rewa Tane", plan: leads ? plan : "free", subscription_status: "active", story_preferences: { defaultFramework: framework } },
        { id: MOANA, full_name: "Moana Kingi", plan: leads ? "free" : plan, subscription_status: "active" },
        { id: TUI, full_name: "Tui", plan: "free" },
      ],
      centres: [{ id: CENTRE, name: "Tūī Kindergarten", created_by: leads ? REWA : MOANA }],
      centre_members: [member(REWA, role, false), ...members],
      stories,
      ...tables,
    },
  });
}
const team = async (db: MemorySupabase, id: string | null = REWA) => told(await getTeam({ person: signedInAs(db, id), now: () => NOW }));
const NOTHING = { isSample: false, waiting: 0, stories: [], private: { people: 0, storiesLast30Days: 0 }, others: 0, sharing: 0, invitesWaiting: 0 };

test("the stories shared with a leader, newest first, each with a title, the note, the answer and the check", async () => {
  const db = world({
    stories: [
      story(1, { story_text: "The long tower\n\nAri built a tower.", metadata: { storyTitle: "An older title" } }),
      story(3),
      story(2, { metadata: { storyTitle: "Eight blocks", observedAt: "2026-12-18T01:00:00.000Z" }, child_name: null }),
      story(4, { user_id: TUI, story_text: "PRIVATE" }),
      story(5, { user_id: TUI, story_text: "PRIVATE" }),
    ],
    tables: {
      centre_story_reviews: [{ centre_id: CENTRE, story_id: story(1).id, author_id: MOANA, reviewer_id: REWA, status: "note", note: "Lovely. What next?", updated_at: "2026-12-22T00:00:00+00:00" }],
      centre_invites: [{ id: "i1", centre_id: CENTRE, email: "new@example.nz", expires_at: "2099-01-01T00:00:00Z" }],
    },
  });
  const { status, body } = await team(db);
  assert.equal(status, 200);
  assert.deepEqual({ ...body, stories: body.stories.length }, { access: "team", centre: { id: CENTRE, name: "Tūī Kindergarten" }, isSample: false, waiting: 2, stories: 3, private: { people: 1, storiesLast30Days: 2 }, others: 2, sharing: 1, invitesWaiting: 1 });
  assert.deepEqual(body.stories.map((one: Row) => one.title), ["Ari's learning story", "Eight blocks", "The long tower"], "the first line they can see, then the saved title, then the child");
  const { check, ...last } = body.stories[2];
  assert.deepEqual(last, {
    id: story(1).id, title: "The long tower", author: "Moana", childName: "Ari", createdAt: "2026-12-21T00:00:00+00:00", happenedAt: "2026-12-21T00:00:00+00:00", storyText: "The long tower\n\nAri built a tower.", note: "Ari built a tower. counted to 8", outcomes: ["a", "b", "c", "d"],
    review: { status: "note", note: "Lovely. What next?", reviewer: "You", at: "2026-12-22T00:00:00+00:00" },
  });
  assert.deepEqual([typeof check.looks, check.items.length], ["number", 4]);
  assert.equal(body.stories[1].happenedAt, "2026-12-18T01:00:00.000Z", "the day it happened, not the day it was written up");
  assert.doesNotMatch(JSON.stringify(body), /PRIVATE|Kingi|example\.nz/, "a private educator is a number, and nobody's surname or address is here");
});

test("an educator, a plan that has stopped, and somebody in no team: always an answer, never a story", async () => {
  const shared = [story(1)];
  assert.deepEqual((await team(world({ role: "educator", stories: shared }))).body, { access: "not_leader", centre: { id: CENTRE, name: "Tūī Kindergarten" }, ...NOTHING });
  assert.deepEqual((await team(world({ plan: "free", stories: shared }))).body, { access: "lapsed", centre: { id: CENTRE, name: "Tūī Kindergarten" }, ...NOTHING, others: 2 });
  assert.deepEqual((await team(world({ tables: { centres: [], centre_members: [] } }))).body, { access: "none", centre: null, ...NOTHING });
});

test("nothing shared yet, and nobody there yet", async () => {
  assert.deepEqual((await team(world({ members: [member(TUI, "educator", false)] }))).body, { access: "team", centre: { id: CENTRE, name: "Tūī Kindergarten" }, ...NOTHING, private: { people: 1, storiesLast30Days: 0 }, others: 1 });
  assert.deepEqual((await team(world({ members: [] }))).body.stories, []);
});

test("the made-up team, in the leader's own curriculum, says that it is one", async () => {
  const sample = async (framework: string) => {
    const db = world({ members: [], framework });
    db.rows("centres")[0].sample_team_at = "2026-12-28T00:00:00Z";
    return (await team(db)).body;
  };
  const nz = await sample("NZ");
  assert.deepEqual([nz.isSample, nz.stories.length, nz.private, nz.stories[0].createdAt], [true, 6, { people: 1, storiesLast30Days: 4 }, "2026-12-28T00:42:00.000Z"]);
  assert.ok(nz.waiting > 0 && nz.stories.every((one: Row) => String(one.id).startsWith("sample-") && one.title && one.check));
  assert.match(JSON.stringify(nz.stories[0].outcomes), /Mana/);
  assert.match(JSON.stringify((await sample("AU")).stories[0].outcomes), /Outcome \d/);
});

test("a leader is never told they are up to date because something broke", async () => {
  for (const table of ["stories", "centre_members"]) {
    const db = world({ stories: [story(1)] });
    db.broken.add(table);
    assert.deepEqual(await team(db), { status: 500, body: { error: "Could not load your team's stories. Try again.", code: "failed" } }, table);
  }
});

test("it needs a sign in", async () => {
  assert.equal((await team(world(), null)).status, 401);
});
