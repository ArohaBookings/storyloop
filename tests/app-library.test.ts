import { dbTime, loggedBy, person, setClock, startServer, uuid, type Row } from "./fixtures/app-server";
import assert from "node:assert/strict";
import test from "node:test";
import { GET as library } from "../app/api/app/library/route";
import { GET as oneStory } from "../app/api/app/stories/[id]/route";
import { GET as list } from "../app/api/app/stories/route";
import { POST as search } from "../app/api/app/stories/search/route";

/** The Stories tab: who is next, every story, one child's stories, and finding one. Made-up people only. */
setClock("2026-12-29T00:42:00Z");
const PANIA = person(1, "Pania");
const JOSH = person(2, "Josh");
const [NIKAU, ISLA, THEO, JOSHS_ISLA] = [1, 2, 3, 9].map((n) => uuid(n, "c"));
const id = (n: number) => uuid(n, "5");

const story = (n: number, child: string | null, childId: string | null, day: string, over: Row = {}): Row => ({
  id: id(n), user_id: PANIA.id, child_id: childId, child_name: child, observations: `${child} by the gate.`, location: "NZ",
  story_text: `Story ${n}\n\nLearning Story\n${child} stood by the gate and waved to the bus.`, metadata: { storyTitle: `Story ${n}` }, created_at: day.includes("T") ? day : `${day}T01:00:00Z`, ...over,
});
/** Pania's room, and Josh next door with an Isla of his own. */
const room = (over: Record<string, Row[]> = {}) => startServer({
  people: [PANIA, JOSH],
  tables: {
    child_profiles: [
      { id: NIKAU, user_id: PANIA.id, name: "Nīkau", age_group: "3-4 years", created_at: "2026-11-01T00:00:00Z" },
      { id: ISLA, user_id: PANIA.id, name: "Isla", created_at: "2026-11-01T00:00:00Z" },
      { id: THEO, user_id: PANIA.id, name: "Theo", created_at: "2026-11-01T00:00:00Z" },
      { id: JOSHS_ISLA, user_id: JOSH.id, name: "Isla", created_at: "2026-11-01T00:00:00Z" },
    ],
    stories: [
      story(1, "Nīkau", NIKAU, "2026-11-20"), story(2, "Nikau", null, "2026-12-01"), story(3, "Isla", ISLA, "2026-12-20"), story(4, "Hēmi", null, "2026-12-27"),
      story(90, "Isla", JOSHS_ISLA, "2026-12-28", { user_id: JOSH.id }), story(91, "Hēmi", null, "2026-12-28", { user_id: JOSH.id }),
    ],
    ...over,
  },
});
const failsAs500 = async (tables: string[], ask: (server: ReturnType<typeof room>) => Promise<{ status: number; body: any }>) => {
  for (const table of tables) {
    const server = room();
    server.fail(table);
    const { result } = await loggedBy(() => ask(server));
    assert.deepEqual([table, result.status, result.body.code], [table, 500, "failed"]);
  }
};

// ---- The tab. ----

const tab = (server: ReturnType<typeof room>) => server.as(PANIA).get("/api/app/library", library);

test("every child with their stories, the newest first and the unwritten last", async () => {
  const { status, body } = await tab(room());
  assert.equal(status, 200);
  assert.equal(body.storyCount, 4);
  assert.equal(body.partial, false);
  assert.deepEqual(body.children.map((child: Row) => [child.name, child.id, child.storyCount, child.lastStoryAt]), [
    ["Hēmi", null, 1, dbTime("2026-12-27T01:00:00Z")],
    ["Isla", ISLA, 1, dbTime("2026-12-20T01:00:00Z")],
    ["Nīkau", NIKAU, 2, dbTime("2026-12-01T01:00:00Z")],
    ["Theo", THEO, 0, null],
  ], "an older story that only says \"Nikau\" is Nīkau's, and next door's stories are nobody's here");
});

test("a new account has an empty tab, not an error", async () => {
  const { body } = await tab(room({ child_profiles: [], stories: [] }));
  assert.deepEqual(body, { storyCount: 0, whosNext: null, children: [], noName: 0, partial: false });
});

test("a bead for each story: the day it happened where the service is, newest first, two on a day when there were two", async () => {
  const happened = (observedAt: string): Row => ({ metadata: { observedAt } });
  const { body } = await tab(room({
    profiles: [{ id: PANIA.id, story_preferences: { defaultFramework: "NZ" } }],
    stories: [
      story(1, "Isla", ISLA, "2026-12-20"), story(2, "isla", null, "2026-12-20T05:00:00Z"),
      story(3, "Isla", ISLA, "2026-12-26", happened("2026-12-03T21:15:00.000Z")),
      story(4, "Hēmi", null, "2026-12-27T10:59:00Z"), story(5, "Hēmi", null, "2026-12-27T11:00:00Z"),
      story(90, "Isla", JOSHS_ISLA, "2026-12-28", { user_id: JOSH.id }),
    ],
  }));
  assert.deepEqual(Object.fromEntries(body.children.map((child: Row) => [child.name, child.days])), {
    Isla: ["2026-12-20", "2026-12-20", "2026-12-04"],
    "Hēmi": ["2026-12-28", "2026-12-27"],
    "Nīkau": [], Theo: [],
  }, "written up on the 26th, it happened on the 4th; a minute to midnight in New Zealand is still the 27th");
});

test("the beads are the stories that were counted, however a name was typed, and whoever was renamed since", async () => {
  const { body } = await tab(room({
    child_profiles: [{ id: ISLA, user_id: PANIA.id, name: "Te  Ao Mārama" }, { id: THEO, user_id: PANIA.id, name: "Mia" }, { id: NIKAU, user_id: PANIA.id, name: "Mia" }],
    stories: [
      story(1, "te ao  marama", null, "2026-12-01"), story(2, "Te Ao", ISLA, "2026-12-02"), story(3, "Mia", null, "2026-12-03"), story(4, "Mia", THEO, "2026-12-04"), story(5, "MIA", NIKAU, "2026-12-05"),
      story(6, "Fa’afetai", null, "2026-12-06"), story(7, "Fa'afetai", null, "2026-12-07"), story(8, "Room 3", null, "2026-12-08"),
    ],
  }));
  assert.deepEqual(body.children.map((child: Row) => [child.id ?? child.name, child.storyCount, child.days]).sort(), [
    ["Fa'afetai", 2, ["2026-12-07", "2026-12-06"]], [ISLA, 2, ["2026-12-02", "2026-12-01"]], [NIKAU, 1, ["2026-12-05"]], [THEO, 1, ["2026-12-04"]],
  ].sort());
});

test("the beads go back a year and a day, and there are never more than two hundred", async () => {
  const { body } = await tab(room({ stories: [story(1, "Isla", ISLA, "2025-12-29T01:00:00Z"), story(2, "Isla", ISLA, "2025-12-28T01:00:00Z")] }));
  const isla = body.children.find((child: Row) => child.name === "Isla");
  assert.deepEqual([isla.days, isla.storyCount], [["2025-12-29"], 2], "the older one is still counted");
  const many = await tab(room({ stories: Array.from({ length: 203 }, (_, n) => story(1000 + n, "Isla", ISLA, dbTime(Date.parse("2026-12-01T00:00:00Z") + n * 60_000))) }));
  assert.equal(many.body.children.find((child: Row) => child.name === "Isla").days.length, 200);
});

test("stories with no name on them are counted beside the children, and only those", async () => {
  const nobody = (n: number, name: string | null, over: Row = {}) => story(n, name, null, "2026-12-10", over);
  const { body } = await tab(room({ stories: [nobody(1, null), nobody(2, ""), nobody(3, "  "), nobody(4, "Hēmi"), nobody(5, "Mia and Tama"), story(6, null, ISLA, "2026-12-11"), nobody(90, null, { user_id: JOSH.id })] }));
  assert.equal(body.noName, 3);
});

test("who is next: the child who has waited longest, three weeks or more", async () => {
  const { body } = await tab(room());
  assert.deepEqual(body.whosNext, { name: "Nīkau", childId: NIKAU, ageGroup: "3-4 years", lastStoryAt: dbTime("2026-12-01T01:00:00Z"), weeks: 3 });
});

test("who is next: then a saved child nobody has written about, and nobody at all when everyone is recent", async () => {
  const recent = [story(1, "Nīkau", NIKAU, "2026-12-20"), story(3, "Isla", ISLA, "2026-12-20")];
  assert.deepEqual((await tab(room({ stories: recent }))).body.whosNext, { name: "Theo", childId: THEO, ageGroup: null, lastStoryAt: null, weeks: null });
  assert.equal((await tab(room({ stories: [...recent, story(5, "Theo", THEO, "2026-12-26")] }))).body.whosNext, null);
});

test("a reply to read opens the story it is about, and one whose story is gone is not counted", async () => {
  const reply = (n: number, storyId: string | null, over: Row = {}): Row => ({ id: uuid(n, "e"), link_id: uuid(1, "f"), story_id: storyId, child_id: ISLA, user_id: PANIA.id, body: "Isla says this at home.", created_at: `2026-12-2${n}T00:00:00Z`, ...over });
  const { body } = await tab(room({ family_replies: [reply(1, id(3)), reply(2, id(3)), reply(3, null), reply(4, id(3), { seen_at: "2026-12-25T00:00:00Z" }), reply(5, id(90), { user_id: JOSH.id, child_id: JOSHS_ISLA })] }));
  const isla = body.children.find((child: Row) => child.name === "Isla");
  assert.deepEqual([isla.unseenReplies, isla.replyStoryId], [2, id(3)]);
});

test("notes waiting: by the child, or by the name when there is no profile, and never guessed between two", async () => {
  const note = (child_id: string | null, child_name: string | null, over: Row = {}): Row => ({ user_id: PANIA.id, child_id, child_name, note: "Waved to the bus driver.", ...over });
  const { body } = await tab(room({ daily_captures: [note(ISLA, "Isla"), note(null, "hemi"), note(null, "Hēmi", { status: "planned" }), note(null, "Hēmi", { status: "story_ready" }), note(null, "Hēmi", { user_id: JOSH.id })] }));
  assert.deepEqual(body.children.map((child: Row) => [child.name, child.notesWaiting]), [["Hēmi", 2], ["Isla", 1], ["Nīkau", 0], ["Theo", 0]]);
  const twins = await tab(room({ child_profiles: [{ id: ISLA, user_id: PANIA.id, name: "Isla T" }, { id: THEO, user_id: PANIA.id, name: "Isla M" }], stories: [], daily_captures: [note(null, "Isla")] }));
  assert.deepEqual(twins.body.children.map((child: Row) => child.notesWaiting), [0, 0]);
});

test("the tab is an error when any part of it cannot be read", () => failsAs500(["child_profiles", "stories", "family_replies", "daily_captures"], tab));

test("past a thousand stories the count is still true, and the tab says it only counted the newest", async () => {
  const many = Array.from({ length: 1003 }, (_, n) => story(1000 + n, "Isla", ISLA, dbTime(Date.parse("2026-12-01T00:00:00Z") + n * 1000)));
  const { body } = await tab(room({ stories: many }));
  assert.deepEqual([body.storyCount, body.partial, body.children[0].storyCount], [1003, true, 1000]);
});

// ---- Every story, a page at a time. ----

const all = (server: ReturnType<typeof room>, query = "") => server.as(PANIA).get(`/api/app/stories${query}`, list);
const ids = (body: any) => body.stories.map((one: Row) => one.id);

test("every story, newest first, each ready to show in a row", async () => {
  const { status, body } = await all(room());
  assert.equal(status, 200);
  assert.deepEqual(ids(body), [id(4), id(3), id(2), id(1)]);
  assert.deepEqual(body.stories[1], {
    id: id(3), title: "Story 3", preview: "Isla stood by the gate and waved to the bus.", childId: ISLA, childName: "Isla", createdAt: dbTime("2026-12-20T01:00:00Z"), happenedAt: dbTime("2026-12-20T01:00:00Z"),
    editedAt: null, unseenReplies: 0, leader: null, toCheck: 0, shared: false, match: null,
  });
  assert.deepEqual([body.nextCursor, body.total, body.children, body.searchedAll], [null, 4, [], true]);
});

test("a story written while they scroll never repeats a row or skips one", async () => {
  const server = room();
  const first = await all(server, "?limit=2");
  assert.deepEqual(ids(first.body), [id(4), id(3)]);
  server.add("stories", story(6, "Isla", ISLA, "2026-12-29T00:41:00Z"));
  const second = await all(server, `?limit=2&cursor=${encodeURIComponent(first.body.nextCursor)}`);
  assert.deepEqual(ids(second.body), [id(2), id(1)]);
  assert.deepEqual([second.body.nextCursor, second.body.total], [null, 5]);
});

test("stories saved in the same instant are each shown once across two pages", async () => {
  const same = [7, 8, 9].map((n) => story(n, "Isla", ISLA, "2026-12-20T01:00:00Z"));
  const server = room({ stories: same });
  const first = await all(server, "?limit=2");
  const second = await all(server, `?limit=2&cursor=${encodeURIComponent(first.body.nextCursor)}`);
  assert.deepEqual([...ids(first.body), ...ids(second.body)], [id(9), id(8), id(7)]);
});

test("one child: their own, and the older ones that only carry the name", async () => {
  const { body } = await all(room(), `?childId=${NIKAU}`);
  assert.deepEqual([ids(body), body.total], [[id(2), id(1)], 2]);
  const paged = await all(room(), `?childId=${NIKAU}&limit=1`);
  assert.deepEqual(ids((await all(room(), `?childId=${NIKAU}&limit=1&cursor=${encodeURIComponent(paged.body.nextCursor)}`)).body), [id(1)]);
});

test("a row says the day it happened, and the list still goes by when it was written", async () => {
  const { body } = await all(room({ stories: [story(1, "Isla", ISLA, "2026-12-20"), story(2, "Isla", ISLA, "2026-12-21", { metadata: { storyTitle: "Story 2", observedAt: "2026-12-17T02:00:00.000Z" } })] }));
  assert.deepEqual(body.stories.map((one: Row) => [one.id, one.happenedAt, one.createdAt]), [
    [id(2), "2026-12-17T02:00:00.000Z", dbTime("2026-12-21T01:00:00Z")], [id(1), dbTime("2026-12-20T01:00:00Z"), dbTime("2026-12-20T01:00:00Z")],
  ]);
});

test("two saved children with one name: each has only what is plainly theirs, and an older story is given to neither", async () => {
  const two = () => room({
    child_profiles: [{ id: ISLA, user_id: PANIA.id, name: "Mia", created_at: "2026-11-01T00:00:00Z" }, { id: THEO, user_id: PANIA.id, name: "Mia", created_at: "2026-11-02T00:00:00Z" }],
    stories: [story(1, "Mia", null, "2026-12-01"), story(2, "Mia", THEO, "2026-12-02")],
  });
  assert.deepEqual([ids((await all(two(), `?childId=${ISLA}`)).body), ids((await all(two(), `?childId=${THEO}`)).body)], [[], [id(2)]]);
  const { body } = await tab(two());
  assert.deepEqual(body.children.map((one: Row) => [one.id, one.storyCount]).sort(), [[ISLA, 0], [THEO, 1]].sort());
  assert.deepEqual((await find(two(), { q: "mia" })).body.children.map((one: Row) => [one.id, one.storyCount]).sort(), [[ISLA, 0], [THEO, 1]].sort());
  assert.deepEqual(ids((await find(two(), { q: "mia" })).body).sort(), [id(1), id(2)], "and it is still found, and still in the list of every story");
  assert.deepEqual((await find(two(), { name: "Mia" })).body.stories, []);
  // Neither of them has a story of their own yet: the same.
  const neither = room({ child_profiles: [{ id: ISLA, user_id: PANIA.id, name: "Mia" }, { id: THEO, user_id: PANIA.id, name: "Mia" }], stories: [story(1, "Mia", null, "2026-12-01")] });
  assert.deepEqual(ids((await all(neither, `?childId=${THEO}`)).body), []);
});

test("a child who is not theirs is not found", async () => {
  for (const child of [JOSHS_ISLA, "Isla"]) {
    const { status, body } = await all(room(), `?childId=${child}`);
    assert.deepEqual([status, body], [404, { error: "We could not find that child.", code: "not_found" }]);
  }
});

test("a place in the list that we did not give is refused, and a page is never more than fifty", async () => {
  for (const cursor of ["abc", Buffer.from("[\"2026\",\"x\"]").toString("base64url"), Buffer.from(`["2026-12-20T01:00:00Z,id.gt.0","${id(3)}"]`).toString("base64url")]) {
    const { status, body } = await all(room(), `?cursor=${cursor}`);
    assert.deepEqual([status, body.code], [400, "invalid"]);
  }
  const many = room({ stories: Array.from({ length: 60 }, (_, n) => story(100 + n, "Isla", ISLA, dbTime(Date.parse("2026-12-01T00:00:00Z") + n * 60_000))) });
  assert.equal((await all(many, "?limit=5000")).body.stories.length, 50);
  assert.equal((await all(many)).body.stories.length, 30);
});

test("edited means they edited it, and an edited title is the one shown", async () => {
  const { body } = await all(room({ stories: [
    story(3, "Isla", ISLA, "2026-12-20", { story_text: "The number nine bus\n\nLearning Story\nIsla waved.", metadata: { storyTitle: "Story 3", editedAt: "2026-12-21T03:00:00.000Z" } }),
    story(1, "Isla", ISLA, "2026-12-10", { updated_at: "2026-12-22T00:00:00Z" }),
  ] }));
  assert.deepEqual(body.stories.map((one: Row) => [one.title, one.editedAt]), [["The number nine bus", "2026-12-21T03:00:00.000Z"], ["Story 1", null]]);
});

test("what a leader said, by whichever way they said it last", async () => {
  const check = (story_id: string, over: Row = {}): Row => ({ story_id, user_id: PANIA.id, token_hash: `t${story_id}${over.status ?? ""}`, expires_at: "2026-12-30T00:00:00Z", created_at: "2026-12-20T00:00:00Z", ...over });
  const review = (story_id: string, status: string, updated_at: string): Row => ({ centre_id: uuid(1, "9"), story_id, author_id: PANIA.id, status, updated_at });
  const { body } = await all(room({
    story_checks: [check(id(4)), check(id(3), { status: "approved", decided_at: "2026-12-21T00:00:00Z" }), check(id(2), { status: "approved", decided_at: "2026-12-21T00:00:00Z" }), check(id(1), { revoked_at: "2026-12-21T00:00:00Z" })],
    centre_story_reviews: [review(id(2), "note", "2026-12-22T00:00:00Z"), review(id(3), "note", "2026-12-20T00:00:00Z")],
  }));
  assert.deepEqual(body.stories.map((one: Row) => one.leader), ["waiting", "looks_good", "change", null]);
});

test("the list is an error when any part of it cannot be read", () => failsAs500(["stories", "family_replies", "family_shares", "story_checks", "centre_story_reviews"], all));

// ---- The four lists: to check, with my leader, with a family, and nobody's name on it. ----

const unchecked = (metadata: Row = {}): Row => ({ metadata: { educatorChecks: ["Check the words.", "Check who was near."], privacyGuardian: { issues: [{ severity: "high", label: "Family detail", detail: "Take it out first." }, { severity: "review", detail: " " }] }, ...metadata } });
/** Six stories: 6 to check, 5 checked, 4 with a leader, 3 with a family and to check, 2 with nobody's name, 1 nothing. */
const sorted = (over: Record<string, Row[]> = {}) => room({
  stories: [
    story(6, "Isla", ISLA, "2026-12-26", unchecked()), story(5, "Isla", ISLA, "2026-12-25", unchecked({ reviewedAt: "2026-12-26T00:00:00.000Z" })), story(4, "Hēmi", null, "2026-12-24"),
    story(3, "Nīkau", NIKAU, "2026-12-23", { metadata: { educatorChecks: ["Check the words."] } }), story(2, " ", null, "2026-12-22"), story(1, "Isla", ISLA, "2026-12-21"),
    story(90, null, null, "2026-12-28", { user_id: JOSH.id, ...unchecked() }),
  ],
  family_shares: [{ story_id: id(3), child_id: NIKAU, user_id: PANIA.id }, { story_id: id(90), child_id: JOSHS_ISLA, user_id: JOSH.id }],
  story_checks: [{ story_id: id(4), user_id: PANIA.id, token_hash: "a", expires_at: "2027-01-10T00:00:00Z" }, { story_id: id(1), user_id: PANIA.id, token_hash: "b", expires_at: "2027-01-10T00:00:00Z", revoked_at: "2026-12-27T00:00:00Z" }],
  centre_story_reviews: [{ centre_id: uuid(1, "9"), story_id: id(5), author_id: PANIA.id, status: "note" }],
  ...over,
});

test("each row says how many things are left to check, as many as on the story itself and none once it is checked, and whether a family has it", async () => {
  const server = sorted();
  const { body } = await all(server);
  assert.deepEqual(body.stories.map((one: Row) => [one.id, one.toCheck, one.shared]), [[id(6), 3, false], [id(5), 0, false], [id(4), 0, false], [id(3), 1, true], [id(2), 0, false], [id(1), 0, false]]);
  const page = await server.as(PANIA).get(`/api/app/stories/${id(6)}`, oneStory, { params: { id: id(6) } });
  assert.equal(page.body.checks.length, 3);
  assert.deepEqual((await find(server, { q: "gate" })).body.stories.map((one: Row) => one.toCheck), [3, 0, 0, 1, 0, 0], "found by a word, the same");
});

test("each of the four lists has only its own, says how many there are, and the first page counts them all", async () => {
  const counts = { check: 2, leader: 2, family: 1 };
  assert.deepEqual((await all(sorted())).body.counts, counts);
  for (const [show, want] of [["check", [6, 3]], ["leader", [5, 4]], ["family", [3]], ["noname", [2]]] as const) {
    const { status, body } = await all(sorted(), `?show=${show}`);
    assert.deepEqual([status, ids(body), body.total, body.nextCursor, body.searchedAll, body.counts], [200, want.map(id), want.length, null, true, counts], show);
  }
  assert.deepEqual((await all(room({ stories: [] }), "?show=family")).body, { stories: [], nextCursor: null, total: 0, children: [], searchedAll: true, counts: { check: 0, leader: 0, family: 0 } });
});

test("a list goes a page at a time, and only the first page counts", async () => {
  const first = (await all(sorted(), "?show=check&limit=1")).body;
  const second = (await all(sorted(), `?show=check&limit=1&cursor=${encodeURIComponent(first.nextCursor)}`)).body;
  assert.deepEqual([ids(first), first.total, ids(second), second.total, second.nextCursor], [[id(6)], 2, [id(3)], 2, null]);
  assert.ok(!("counts" in second));
  const every = (await all(sorted(), "?limit=4")).body;
  assert.ok(!("counts" in (await all(sorted(), `?cursor=${encodeURIComponent(every.nextCursor)}`)).body));
  assert.ok(!("counts" in (await all(sorted(), `?childId=${ISLA}`)).body));
});

test("a list that is not one of the four, or of one child, is refused; and an unread part is an error, never an empty list", async () => {
  for (const query of ["?show=all", "?show=", "?show=toString", `?show=check&childId=${ISLA}`]) assert.deepEqual(await all(sorted(), query).then((said) => [said.status, said.body]), [400, { error: "That is not one of the lists.", code: "invalid" }], query);
  for (const show of ["check", "leader", "family", "noname"]) for (const table of ["stories", "family_shares", "story_checks", "centre_story_reviews"]) {
    const server = sorted();
    server.fail(table);
    assert.deepEqual([show, table, (await loggedBy(() => all(server, `?show=${show}`))).result.status], [show, table, 500]);
  }
});

test("past a thousand stories a list says it looked at the newest", async () => {
  const many = Array.from({ length: 1003 }, (_, n) => story(1000 + n, "Isla", ISLA, dbTime(Date.parse("2026-12-01T00:00:00Z") + n * 1000), unchecked()));
  const { body } = await all(room({ stories: many }), "?show=check&limit=2");
  assert.deepEqual([body.total, body.searchedAll, ids(body)], [1000, false, [id(2002), id(2001)]]);
});

// ---- Finding one. ----

const find = (server: ReturnType<typeof room>, body: unknown) => server.as(PANIA).post("/api/app/stories/search", search, body);

test("a word is found with or without its macrons, in capitals or not", async () => {
  const server = room({ stories: [story(1, "Māia", null, "2026-12-20", { story_text: "Story 1\n\nLearning Story\nMāia held the rope.\n\nWhānau link\nTry it at home." }), story(2, "Isla", ISLA, "2026-12-10")] });
  for (const q of ["Maia", "MĀIA", "māia"]) assert.deepEqual(ids((await find(server, { q })).body), [id(1)], q);
  for (const q of ["whanau", "Whānau"]) assert.deepEqual(ids((await find(server, { q })).body), [id(1)], q);
});

test("it says where the word was found: the child, then the title, then the note, then the story", async () => {
  const words = "Sat with the big bucket for a long time before anything else happened at all that morning, then stood up. ";
  const server = room({ stories: [
    story(5, "Bucket", null, "2026-12-25", { story_text: "A bucket day\n\nLearning Story\nA bucket." }),
    story(4, "Isla", ISLA, "2026-12-24", { story_text: "The red bucket\n\nLearning Story\nIsla filled it.", observations: "bucket" }),
    story(3, "Isla", ISLA, "2026-12-23", { observations: `${words}${"Then it rained on the roof. ".repeat(4)}The blue BUCKET tipped over by the tap and ran all the way down the path to the gate where everybody was standing.`.replace("big bucket", "big jug") }),
    story(2, "Isla", ISLA, "2026-12-22", { story_text: "Water play\n\nLearning Story\nIsla carried the\nbucket slowly." }),
  ] });
  const { body } = await find(server, { q: "bucket" });
  assert.deepEqual(body.stories.map((one: Row) => (one.match as Row).in), ["child", "title", "note", "story"]);
  const [child, title, note, inStory] = body.stories.map((one: Row) => (one.match as Row).text);
  assert.deepEqual([child, title], ["Bucket", "The red bucket"]);
  assert.match(note, /^….*The blue BUCKET tipped over by the tap.*…$/);
  assert.ok(note.length <= 130, note);
  assert.match(inStory, /Isla carried the bucket slowly\.$/, "on one line, as it is read");
  assert.equal(body.total, 4);
});

test("children whose name starts with it come first, for the row above the stories", async () => {
  const { body } = await find(room(), { q: "nik" });
  assert.deepEqual(body.children, [{ id: NIKAU, name: "Nīkau", storyCount: 2, lastStoryAt: dbTime("2026-12-01T01:00:00Z") }]);
});

test("a child who is only a name has their stories too, but only when it is plain who is meant", async () => {
  assert.deepEqual(ids((await find(room(), { name: "Hemi" })).body), [id(4)]);
  const two = room({ stories: [story(1, "Isla", ISLA, "2026-12-20"), story(2, "Isla", THEO, "2026-12-21")] });
  assert.deepEqual((await find(two, { name: "Isla" })).body.stories, []);
});

test("nothing found is an empty answer with every part there", async () => {
  assert.deepEqual((await find(room(), { q: "submarine" })).body, { stories: [], nextCursor: null, total: 0, children: [], searchedAll: true });
});

test("one letter, or nothing to look for, is not a search", async () => {
  for (const body of [{ q: "b" }, { q: "  b " }, {}, { q: 7 }, { name: " " }, null]) {
    const { status, body: said } = await find(room(), body);
    assert.deepEqual([status, said], [400, { error: "Type two letters or more.", code: "invalid" }]);
  }
});

test("a search goes a page at a time", async () => {
  const first = await find(room(), { q: "gate", limit: 3 });
  assert.deepEqual([ids(first.body), first.body.total], [[id(4), id(3), id(2)], 4]);
  assert.deepEqual(ids((await find(room(), { q: "gate", limit: 3, cursor: first.body.nextCursor })).body), [id(1)]);
});

test("a search word and a child's name never reach an address or our log", async () => {
  const server = room();
  await find(server, { q: "Hēmi" });
  await find(server, { name: "Hēmi" });
  server.fail("stories");
  const { log } = await loggedBy(() => find(server, { q: "Hēmi" }));
  assert.doesNotMatch(JSON.stringify(server.asked.map((ask) => [ask.table, ask.select, ask.where])) + log, /H[ēe]mi/i);
});

test("a search is an error when the stories cannot be read, never \"nothing found\"", () => failsAs500(["stories", "child_profiles"], (server) => find(server, { q: "gate" })));

test("every one of these needs a sign-in", async () => {
  const { signedOut } = room();
  for (const one of [await signedOut.get("/api/app/library", library), await signedOut.get("/api/app/stories", list), await signedOut.post("/api/app/stories/search", search, { q: "gate" })]) assert.deepEqual([one.status, one.body.code], [401, "signed_out"]);
});
