import { dbTime, loggedBy, person, setClock, startServer, uuid, type Ask, type Row } from "./fixtures/app-server";
import assert from "node:assert/strict";
import test from "node:test";
import { GET as oneChild } from "../app/api/app/children/[id]/route";
import { GET as passport } from "../app/api/app/children/[id]/passport/route";
import { POST as same } from "../app/api/app/children/same/route";
import { GET as library } from "../app/api/app/library/route";
import { PATCH as move } from "../app/api/app/stories/[id]/child/route";
import { GET as oneStory } from "../app/api/app/stories/[id]/route";
import { PATCH as edit } from "../app/api/stories/[id]/route";

/** Whose a story is, put right: one story to another child, and two names that are one child. Made-up people only. */
setClock("2026-12-29T00:42:00Z");
const PANIA = person(1, "Pania");
const JOSH = person(2, "Josh");
const [TAMA, MIA, JOSHS] = [1, 2, 9].map((n) => uuid(n, "c"));
const id = (n: number) => uuid(n, "5");
const NOTE = "Tama tipped the red bucket over the wall and said more sand.";

const story = (n: number, childId: string | null, name: string | null, over: Row = {}): Row => ({
  id: id(n), user_id: PANIA.id, child_id: childId, child_name: name, age_group: "4-5 years", observations: NOTE, story_text: `More sand ${n}\n\nLearning Story\nThe red bucket went over the wall.`,
  location: "NZ", metadata: { storyTitle: `More sand ${n}`, learningSummary: "Filled it again and again." }, created_at: `2026-12-${String(10 + (n % 15)).padStart(2, "0")}T01:00:00Z`, updated_at: "2026-12-20T01:00:00Z", ...over,
});
const room = (over: Record<string, Row[]> = {}) => startServer({
  people: [PANIA, JOSH],
  tables: {
    profiles: [{ id: PANIA.id, email: PANIA.email, full_name: "Pania", plan: "educator", subscription_status: "active" }],
    child_profiles: [{ id: TAMA, user_id: PANIA.id, name: "Tama", age_group: "4-5 years" }, { id: MIA, user_id: PANIA.id, name: "Mia", age_group: "2-3 years" }, { id: JOSHS, user_id: JOSH.id, name: "Wren" }],
    stories: [story(1, TAMA, "Tama"), story(2, TAMA, "Tama"), story(90, JOSHS, "Wren", { user_id: JOSH.id })],
    ...over,
  },
});
type Room = ReturnType<typeof room>;
const put = (server: Room, body: unknown, n = 1) => server.as(PANIA).patch(`/api/app/stories/${id(n)}/child`, move, body, { params: { id: id(n) } });
const saved = (server: Room, n = 1) => server.tables.stories.find((one) => one.id === id(n)) as Row;
const more = (server: Room, n = 1) => saved(server, n).metadata as Row;
const whose = (server: Room, n = 1) => [saved(server, n).child_id, saved(server, n).child_name];
const childPage = async (server: Room, child: string) => (await server.as(PANIA).get(`/api/app/children/${child}`, oneChild, { params: { id: child } })).body;
/** The first request that fits waits until `letGo`, so another can get in between. */
function hold(server: Room, which: (ask: Ask) => boolean) {
  let letGo = () => {}; let reached = () => {}; let once = true;
  const gate = new Promise<void>((done) => { letGo = done; });
  const there = new Promise<void>((done) => { reached = done; });
  server.waits.push(async (ask) => { if ("table" in ask && once && which(ask)) { once = false; reached(); await gate; } });
  return { letGo: () => letGo(), there };
}

// ---- One story, to another child. ----

test("a story goes to another child, with that child's name and age, and every page agrees", async () => {
  const server = room();
  const { status, body } = await put(server, { childId: MIA });
  assert.deepEqual([status, body], [200, { childId: MIA, childName: "Mia" }]);
  assert.deepEqual([...whose(server), saved(server).age_group, saved(server).story_text], [MIA, "Mia", "2-3 years", "More sand 1\n\nLearning Story\nThe red bucket went over the wall."], "its words are left as they are");
  assert.deepEqual((await server.as(PANIA).get("/api/app/library", library)).body.children.map((one: Row) => [one.name, one.storyCount]).sort(), [["Mia", 1], ["Tama", 1]]);
  const page = (await server.as(PANIA).get(`/api/app/stories/${id(1)}`, oneStory, { params: { id: id(1) } })).body.story;
  assert.deepEqual([page.childId, page.childName, page.ageGroup, page.editedAt], [MIA, "Mia", "2-3 years", null], "nobody changed a word of it");
  assert.deepEqual([whose(server, 2), whose(server, 90)], [[TAMA, "Tama"], [JOSHS, "Wren"]]);
});

const share = (n: number, child: string): Row => ({ story_id: id(n), child_id: child, user_id: PANIA.id, translations: { sm: { title: "Oneone", text: "Oneone", notice: "n", source: "s" } } });
const reply = (n: number, on: number, child: string): Row => ({ id: uuid(n, "e"), link_id: uuid(1, "f"), story_id: id(on), child_id: child, user_id: PANIA.id, body: "He does this at home." });

test("it leaves the first child's family at once, and what they wrote back stays with their own child", async () => {
  const server = room({ family_links: [{ id: uuid(1, "f"), user_id: PANIA.id, child_id: TAMA, label: "Nana", token_hash: "h", expires_at: "2027-12-01T00:00:00Z" }], family_shares: [share(1, TAMA), share(2, TAMA)], family_replies: [reply(1, 1, TAMA), reply(2, 2, TAMA)] });
  await put(server, { childId: MIA });
  assert.deepEqual(server.tables.family_shares.map((one) => one.story_id), [id(2)], "the share is gone, and the translations in it");
  assert.deepEqual(server.tables.family_replies.map((one) => [one.child_id, one.story_id]), [[TAMA, null], [TAMA, id(2)]]);
  assert.deepEqual((await childPage(server, TAMA)).family.replies.map((one: Row) => [one.id, one.storyId, one.from]).sort(), [[uuid(1, "e"), null, "Nana"], [uuid(2, "e"), id(2), "Nana"]]);
  assert.deepEqual((await childPage(server, MIA)).family, { links: [], replies: [] });
});

const MADE = { familyConnectionPack: { familyMessage: "Tama tipped the bucket." }, familyConnectionPackGeneratedAt: "x", familyTranslationPack: { language: "Samoan" }, familyTranslationGeneratedAt: "x", parentFriendlyVersion: "Tama had a good day.", parentFriendlyGeneratedAt: "x" };
const OWN = { educatorReflection: "I stood back.", whanauVoice: "They dig at home.", nextStepProgress: [{ text: "Bring the big spade", status: "tried" }], reviewedAt: "2026-12-12T00:00:00.000Z", firstText: "As it was." };

test("what was written for the first child's family goes, and what a person wrote themselves stays", async () => {
  const server = room({ stories: [story(1, TAMA, "Tama", { metadata: { storyTitle: "More sand", ...MADE, ...OWN } })] });
  await put(server, { childId: MIA });
  assert.deepEqual(more(server), { storyTitle: "More sand", ...OWN });
});

test("a name that turns out to be the saved child is no move: the family keeps the story, and nothing made from it goes", async () => {
  const server = room({ stories: [story(1, null, "tama", { age_group: "3-4 years", metadata: MADE })], family_shares: [share(1, TAMA)], family_replies: [reply(1, 1, TAMA)] });
  assert.deepEqual((await put(server, { childId: TAMA })).body, { childId: TAMA, childName: "Tama" });
  assert.deepEqual([...whose(server), saved(server).age_group, more(server)], [TAMA, "Tama", "3-4 years", MADE], "and they are still as old as they were that day");
  assert.deepEqual([server.tables.family_shares.length, server.tables.family_replies[0].story_id], [1, id(1)]);
});

test("a wall card stays up, because nobody's name is on it, and the passport follows the story", async () => {
  const card = { id: uuid(1, "7"), user_id: PANIA.id, code: "ABCDEFGHJ2", card: { heading: "More sand" }, source_story_id: id(1), status: "published", expires_at: "2027-03-20T00:00:00Z" };
  const server = room({ wall_cards: [card] });
  const count = async (child: string) => (await server.as(PANIA).get(`/api/app/children/${child}/passport`, passport, { params: { id: child } })).body.record.period.storyCount;
  assert.deepEqual([await count(TAMA), await count(MIA)], [2, 0]);
  await put(server, { childId: MIA });
  assert.deepEqual([await count(TAMA), await count(MIA)], [1, 1]);
  assert.deepEqual([server.tables.wall_cards[0].status, server.tables.wall_cards[0].source_story_id], ["published", id(1)]);
});

test("the caught note it was written from goes with it, or the pickup page would say it of the wrong child", async () => {
  const caught = (n: number, over: Row = {}): Row => ({ id: uuid(n, "8"), user_id: PANIA.id, child_id: TAMA, child_name: "Tama", note: NOTE, status: "story_ready", ...over });
  const server = room({ stories: [story(1, TAMA, "Tama", { metadata: { momentId: uuid(1, "8") } })], daily_captures: [caught(1, { note: "Another few words." }), caught(2), caught(3, { status: "captured" }), caught(4, { note: "Something else he did." }), caught(5, { user_id: JOSH.id })] });
  await put(server, { childId: MIA });
  assert.deepEqual(server.tables.daily_captures.map((one) => one.child_name), ["Mia", "Mia", "Tama", "Tama", "Tama"], "by its number or by its very words, and never one that is still waiting");
  assert.deepEqual(server.tables.daily_captures.map((one) => one.child_id), [MIA, MIA, TAMA, TAMA, TAMA]);
});

test("\"following on\" never joins two children: the thread is cut on both sides, and kept where it is still one child's", async () => {
  const after = (n: number, childId: string, name: string, from: number) => story(n, childId, name, { metadata: { sourceStoryId: id(from), educatorReflection: "Kept." } });
  const server = room({ stories: [story(1, TAMA, "Tama"), after(2, TAMA, "Tama", 1), after(3, TAMA, "Tama", 2), after(4, MIA, "Mia", 2)] });
  await put(server, { childId: MIA }, 2);
  assert.deepEqual([2, 3, 4].map((n) => more(server, n)), [{ educatorReflection: "Kept." }, { educatorReflection: "Kept." }, { sourceStoryId: id(2), educatorReflection: "Kept." }]);
  // Put back where it belongs, it follows on again from a story about the same child.
  const back = room({ stories: [story(1, MIA, "Mia"), after(2, TAMA, "Tama", 1)] });
  await put(back, { childId: MIA }, 2);
  assert.equal(more(back, 2).sourceStoryId, id(1));
});

test("by name: somebody nobody has saved, the one saved child who has it, and never a guess between two", async () => {
  const server = room();
  assert.deepEqual((await put(server, { name: "  Ari   R " })).body, { childId: null, childName: "Ari R" });
  assert.deepEqual([...whose(server), saved(server).age_group], [null, "Ari R", null], "how old Tama is says nothing about Ari");
  assert.deepEqual((await put(server, { name: "mīa" })).body, { childId: MIA, childName: "Mia" });
  const two = room({ child_profiles: [{ id: TAMA, user_id: PANIA.id, name: "Tama" }, { id: MIA, user_id: PANIA.id, name: "Mia" }, { id: uuid(3, "c"), user_id: PANIA.id, name: "Mia" }] });
  const { status, body } = await put(two, { name: "Mia" });
  assert.deepEqual([status, body.code, whose(two)], [409, "which_child", [TAMA, "Tama"]]);
});

test("a story with no name on it is given one, and keeps its own age and whatever was made from it", async () => {
  const server = room({ stories: [story(1, null, null, { metadata: MADE })] });
  await put(server, { name: "Ari" });
  assert.deepEqual([...whose(server), saved(server).age_group, more(server)], [null, "Ari", "4-5 years", MADE]);
});

test("nobody else's story can be moved, and none of ours to somebody else's child", async () => {
  const server = room();
  const before = JSON.stringify(server.tables);
  for (const [n, body, what] of [[90, { childId: MIA }, "story"], [77, { childId: MIA }, "story"], [1, { childId: JOSHS }, "child"], [1, { childId: "Mia" }, "child"]] as const) {
    const said = await put(server, body, n);
    assert.deepEqual([said.status, said.body], [404, { error: `We could not find that ${what}.`, code: "not_found" }]);
  }
  const odd = await server.as(PANIA).patch("/api/app/stories/x/child", move, { childId: MIA }, { params: { id: "x" } });
  assert.deepEqual([odd.status, odd.body.code], [404, "not_found"]);
  for (const body of [{}, { name: " " }, { name: 7 }, null, { childId: null }]) assert.deepEqual(await put(server, body).then((said) => [said.status, said.body]), [400, { error: "Which child?", code: "invalid" }]);
  assert.equal((await server.signedOut.patch(`/api/app/stories/${id(1)}/child`, move, { childId: MIA }, { params: { id: id(1) } })).status, 401);
  assert.equal(JSON.stringify(server.tables), before);
});

test("when a part of it cannot be done the story is still the first child's, and trying again finishes it", async () => {
  for (const table of ["family_shares", "family_replies", "daily_captures", "stories"]) {
    const server = room({ family_shares: [share(1, TAMA)], family_replies: [reply(1, 1, TAMA)], daily_captures: [{ id: uuid(1, "8"), user_id: PANIA.id, child_id: TAMA, child_name: "Tama", note: NOTE, status: "story_ready" }] });
    server.fail(table, (ask) => ask.method !== "GET");
    const { result, log } = await loggedBy(() => put(server, { childId: MIA }));
    assert.deepEqual([table, result.status, result.body.code, ...whose(server)], [table, 500, "failed", TAMA, "Tama"]);
    server.mend();
    assert.equal((await put(server, { childId: MIA })).status, 200);
    assert.deepEqual([whose(server), server.tables.family_shares.length, server.tables.family_replies[0].story_id, server.tables.daily_captures[0].child_id], [[MIA, "Mia"], 0, null, MIA], table);
    assert.doesNotMatch(log + JSON.stringify(server.asked.map((ask) => [ask.table, ask.select, ask.where])), /Tama|Mia/, "no child's name in an address or our log");
  }
});

test("something saved while it is being moved is not lost", async () => {
  const server = room();
  const held = hold(server, (ask) => ask.table === "stories" && ask.method === "PATCH");
  const moving = put(server, { childId: MIA });
  await held.there;
  const wrote = await server.as(PANIA).patch(`/api/stories/${id(1)}`, edit, { educatorReflection: "I stood back and watched." }, { params: { id: id(1) } });
  assert.equal(wrote.status, 200);
  held.letGo();
  assert.equal((await moving).status, 200);
  assert.deepEqual([...whose(server), more(server).educatorReflection], [MIA, "Mia", "I stood back and watched."]);
});

test("moved twice at once it ends with one child, whole", async () => {
  const caught = { id: uuid(1, "8"), user_id: PANIA.id, child_id: TAMA, child_name: "Tama", note: NOTE, status: "story_ready" };
  const server = room({ family_shares: [share(1, TAMA)], daily_captures: [caught] });
  const held = hold(server, (ask) => ask.table === "stories" && ask.method === "PATCH");
  const first = put(server, { childId: MIA });
  await held.there;
  const second = await put(server, { name: "Ari" });
  held.letGo();
  assert.deepEqual([(await first).body, second.body], [{ childId: MIA, childName: "Mia" }, { childId: null, childName: "Ari" }]);
  assert.deepEqual([...whose(server), saved(server).age_group, server.tables.daily_captures[0].child_name, server.tables.family_shares.length], [MIA, "Mia", "2-3 years", "Mia", 0]);
});

// ---- Two names, one child. ----

const join = (server: Room, body: unknown) => server.as(PANIA).post("/api/app/children/same", same, body);
const waiting = (n: number, name: string | null, childId: string | null = null, over: Row = {}): Row => ({ id: uuid(n, "8"), user_id: PANIA.id, child_id: childId, child_name: name, note: "Dug a hole by the fence.", ...over });

test("\"Tama R\" is Tama: every story and every waiting note with that name goes to him, and nobody else's", async () => {
  const server = room({
    stories: [story(1, TAMA, "Tama"), story(2, null, "Tama R"), story(3, null, "tāma  r", { metadata: MADE }), story(4, null, "Tama"), story(5, null, "Tama W"), story(6, MIA, "Tama R"), story(91, null, "Tama R", { user_id: JOSH.id })],
    daily_captures: [waiting(1, "Tama R"), waiting(2, "Mia"), waiting(3, "Tama R", null, { user_id: JOSH.id })],
  });
  const { status, body } = await join(server, { keepId: TAMA, otherName: "Tama R" });
  assert.deepEqual([status, body], [200, { child: { id: TAMA, name: "Tama" }, moved: 2 }]);
  assert.deepEqual([1, 2, 3, 4, 5, 6, 91].map((n) => whose(server, n)), [[TAMA, "Tama"], [TAMA, "Tama"], [TAMA, "Tama"], [null, "Tama"], [null, "Tama W"], [MIA, "Tama R"], [null, "Tama R"]], "one that is already a saved child's stays theirs, whatever name is on it");
  assert.deepEqual(more(server, 3), MADE, "it is the same child, so what was made for the family is still right");
  assert.deepEqual(server.tables.daily_captures.map((one) => [one.child_id, one.child_name]), [[TAMA, "Tama"], [null, "Mia"], [null, "Tama R"]]);
  assert.deepEqual(Object.fromEntries((await server.as(PANIA).get("/api/app/library", library)).body.children.map((one: Row) => [one.name, [one.storyCount, one.notesWaiting]])), { Mia: [1, 1], Tama: [4, 1], "Tama W": [1, 0] });
});

test("two names nobody has saved: the one they keep is saved in the same go, with the age on the newest story", async () => {
  const server = room({ stories: [story(1, null, "Ari", { age_group: "Not stated" }), story(2, null, "Ari R", { age_group: "3-4 years" }), story(3, null, "ari", { age_group: "2-3 years" })], daily_captures: [waiting(1, "Ari"), waiting(2, "Ari R")] });
  const { status, body } = await join(server, { keepName: "Ari", otherName: "Ari R" });
  const ari = server.tables.child_profiles.find((one) => one.name === "Ari") as Row;
  assert.deepEqual([status, body, ari.user_id, ari.age_group], [200, { child: { id: ari.id, name: "Ari" }, moved: 1 }, PANIA.id, "2-3 years"]);
  assert.deepEqual([1, 2, 3].map((n) => whose(server, n)), [[ari.id, "Ari"], [ari.id, "Ari"], [ari.id, "Ari"]], "their own stories are theirs now too, so the passport has them all");
  assert.deepEqual(server.tables.daily_captures.map((one) => one.child_id), [ari.id, ari.id]);
});

test("a name that is a saved child is never joined to another, so two families can never be mixed", async () => {
  const server = room({ child_profiles: [{ id: TAMA, user_id: PANIA.id, name: "Tama" }, { id: MIA, user_id: PANIA.id, name: "Tama R" }], stories: [story(1, TAMA, "Tama"), story(2, null, "Tama R")] });
  const before = JSON.stringify(server.tables);
  for (const body of [{ keepId: TAMA, otherName: "tama r" }, { keepName: "Tama", otherName: "Tama R" }, { keepName: "Ari", otherName: "Tama R" }]) {
    const said = await join(server, body);
    assert.deepEqual([said.status, said.body], [409, { error: "That name is a saved child, so the two stay apart. You can still move one story at a time.", code: "saved_child" }]);
  }
  assert.equal(JSON.stringify(server.tables), before);
});

test("what cannot be joined is refused plainly, and nothing is changed", async () => {
  const cases: Array<[Record<string, Row[]>, unknown, number, string]> = [
    [{}, { keepId: JOSHS, otherName: "Ari" }, 404, "not_found"], [{}, { keepId: "Tama", otherName: "Ari" }, 404, "not_found"], [{}, { keepName: "Zed", otherName: "Yan" }, 404, "not_found"],
    [{}, { keepId: TAMA }, 400, "invalid"], [{}, { otherName: "Ari" }, 400, "invalid"], [{}, null, 400, "invalid"], [{}, { keepName: "Ari", otherName: "āri" }, 400, "invalid"], [{}, { keepId: TAMA, otherName: "tama" }, 400, "invalid"],
    [{ child_profiles: [1, 2].map((n) => ({ id: uuid(n, "c"), user_id: PANIA.id, name: "Mia" })), stories: [story(1, null, "Mia R")] }, { keepName: "Mia", otherName: "Mia R" }, 409, "which_child"],
    [{ child_profiles: Array.from({ length: 100 }, (_, n) => ({ id: uuid(500 + n, "c"), user_id: PANIA.id, name: `Child ${n}` })), stories: [story(1, null, "Ari"), story(2, null, "Ari R")] }, { keepName: "Ari", otherName: "Ari R" }, 400, "child_limit"],
  ];
  for (const [tables, body, status, code] of cases) {
    const server = room(tables);
    const before = JSON.stringify(server.tables);
    const said = await join(server, body);
    assert.deepEqual([said.status, said.body.code], [status, code], JSON.stringify(body));
    assert.match(said.body.error, /^[A-Z].*[.?]$/);
    assert.equal(JSON.stringify(server.tables), before);
  }
  assert.equal((await room().signedOut.post("/api/app/children/same", same, { keepId: TAMA, otherName: "Ari" })).status, 401);
});

test("pressed twice at once the child is saved once and each story moves once", async () => {
  const server = room({ stories: [story(1, null, "Ari"), story(2, null, "Ari R"), story(3, null, "Ari R")] });
  const [a, b] = await Promise.all([join(server, { keepName: "Ari", otherName: "Ari R" }), join(server, { keepName: "Ari", otherName: "Ari R" })]);
  assert.equal(server.tables.child_profiles.filter((one) => one.name === "Ari").length, 1);
  assert.deepEqual([a.status, b.status, a.body.moved + b.body.moved, a.body.child], [200, 200, 2, b.body.child]);
});

test("a story somebody gives to another child meanwhile is not taken back", async () => {
  const server = room({ stories: [story(1, null, "Tama R"), story(2, null, "Tama R")] });
  const held = hold(server, (ask) => ask.table === "stories" && ask.method === "PATCH");
  const joining = join(server, { keepId: TAMA, otherName: "Tama R" });
  await held.there;
  await put(server, { childId: MIA });
  held.letGo();
  assert.deepEqual([(await joining).body.moved, whose(server, 1), whose(server, 2)], [1, [MIA, "Mia"], [TAMA, "Tama"]]);
});

test("a story that was with another child's family leaves them, and one that was with his own stays", async () => {
  const server = room({ stories: [story(1, null, "Tama R"), story(2, null, "Tama R")], family_shares: [share(1, MIA), share(2, TAMA)], family_replies: [reply(1, 1, MIA), reply(2, 2, TAMA)] });
  await join(server, { keepId: TAMA, otherName: "Tama R" });
  assert.deepEqual(server.tables.family_shares.map((one) => [one.story_id, one.child_id]), [[id(2), TAMA]]);
  assert.deepEqual(server.tables.family_replies.map((one) => [one.child_id, one.story_id]), [[MIA, null], [TAMA, id(2)]]);
});

test("years of stories all move, not only the newest thousand", async () => {
  const many = Array.from({ length: 1203 }, (_, n) => story(1000 + n, null, n % 2 ? "Tama R" : "Ari", { created_at: dbTime(Date.parse("2026-01-01T00:00:00Z") + n * 60_000) }));
  const server = room({ stories: many });
  assert.equal((await join(server, { keepId: TAMA, otherName: "Tama R" })).body.moved, 601);
  assert.equal(server.tables.stories.filter((one) => one.child_name === "Tama R").length, 0);
});

test("when joining stops half way it says so, and pressing again finishes it", async () => {
  for (const [table, method] of [["child_profiles", "POST"], ["family_shares", "DELETE"], ["family_replies", "PATCH"], ["stories", "PATCH"], ["daily_captures", "PATCH"], ["child_profiles", "GET"], ["stories", "GET"]]) {
    const server = room({ stories: [story(1, null, "Ari"), story(2, null, "Ari R")], daily_captures: [waiting(1, "Ari R")] });
    server.fail(table, (ask) => ask.method === method);
    const { result, log } = await loggedBy(() => join(server, { keepName: "Ari", otherName: "Ari R" }));
    assert.deepEqual([table, result.status, result.body.code], [table, 500, "failed"]);
    server.mend();
    const { body } = await join(server, { keepName: "Ari", otherName: "Ari R" });
    const made = server.tables.child_profiles.filter((one) => one.name === "Ari");
    assert.deepEqual([made.length, body.child, whose(server, 1), whose(server, 2), server.tables.daily_captures[0].child_id], [1, { id: made[0].id, name: "Ari" }, [made[0].id, "Ari"], [made[0].id, "Ari"], made[0].id], `${table} ${method}`);
    assert.doesNotMatch(log + JSON.stringify(server.asked.map((ask) => [ask.table, ask.select, ask.where])), /\bAri\b/, "no child's name in an address or our log");
  }
});
