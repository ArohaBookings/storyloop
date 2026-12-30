import { person, setClock, startServer, uuid, type Row } from "./fixtures/app-server";
import assert from "node:assert/strict";
import test from "node:test";
import { GET as everybody } from "../app/api/app/library/route";
import { GET as page } from "../app/api/app/stories/[id]/route";
import { GET as passport } from "../app/api/app/children/[id]/passport/route";
import { POST as join } from "../app/api/centres/invites/accept/route";
import { POST as list } from "../app/api/children/list/route";
import { GET as bell } from "../app/api/notifications/route";
import { GET as passportFile } from "../app/api/passport/[childId]/route";
import { DELETE as unshare, GET as family, POST as share } from "../app/api/stories/[id]/family/route";
import { POST as again } from "../app/api/stories/[id]/regenerate/route";
import { PATCH as change } from "../app/api/stories/[id]/route";
import { GET as everything } from "../app/api/stories/export/route";
import { POST as makeCard } from "../app/api/wall/route";
import { boardOf } from "../lib/app/over-time";
import { nextStepsOf, withEveryQuote } from "../lib/app/story-page";
import { childWordsOf } from "../lib/check-my-story";

/**
 * Most children are only a name on a story at first (30 December 2026). In the app "Tama" and "Tama R" are two children on
 * every page, so they are two here as well: whose family reads a story, whose passport it is in, and what is counted. The
 * website asks at the same addresses and is answered as before, until somebody decides otherwise.
 */
const NOW = "2027-02-10T02:00:00Z";
setClock(NOW);
const PANIA = person(1, "Pania");
const JOSH = person(2, "Josh");
const TAMA = uuid(1, "c");
const STORY = uuid(1, "e");
const ELSEWHERE = { headers: { "x-storyloop-app": "other" } };
const LEARNED = ["Learning Story", "Tama carried the red bucket to the sandpit and filled it twice.", "", "What learning we noticed", "Tama stayed with it."].join("\n");
const story = (n: number, name: string | null, over: Row = {}): Row => ({ id: uuid(n, "e"), user_id: PANIA.id, child_id: null, child_name: name, story_text: LEARNED, observations: "Tama carried the red bucket.", location: "NZ", created_at: `2027-02-0${n}T02:00:00Z`, updated_at: `2027-02-0${n}T02:00:00Z`, metadata: {}, ...over });
const link = { id: uuid(1, "b"), user_id: PANIA.id, child_id: TAMA, label: "Mum", token_hash: "h", expires_at: "2027-06-01T00:00:00Z" };
const room = (stories: Row[], more: Record<string, Row[]> = {}) => startServer({
  people: [PANIA, JOSH],
  tables: { profiles: [{ id: PANIA.id, email: PANIA.email, full_name: "Pania", plan: "educator_pro", subscription_status: "active", story_preferences: { defaultFramework: "NZ" } }], child_profiles: [{ id: TAMA, user_id: PANIA.id, name: "Tama" }], family_links: [link], stories, ...more },
});
type Room = ReturnType<typeof room>;
const wall = async (request: Parameters<typeof makeCard>[0]) => (await makeCard(request)) as Response;
const at = { params: { id: STORY } };
const send = (server: Room, body: Row = {}, extra = {}) => server.as(PANIA).post(`/api/stories/${STORY}/family`, share, body, { ...at, ...extra });
const see = (server: Room, extra = {}) => server.as(PANIA).get(`/api/stories/${STORY}/family`, family, { ...at, ...extra });
const kept = (server: Room, n = 1) => server.tables.stories.find((row) => row.id === uuid(n, "e")) as Row;
const childNamed = (server: Room, name: string) => server.tables.child_profiles.find((row) => row.name === name)?.id;

// ---- Whose family. ----

test("a story about Tama R never goes to Tama's family: the app asks, and a child of his own is an answer", async () => {
  const server = room([story(1, "Tama R")]);
  const asked = await send(server);
  assert.deepEqual([asked.status, asked.body.needsChild, server.tables.family_shares.length, server.tables.child_profiles.length], [400, true, 0, 1], "they may be one child, and nobody guesses");
  const { status, body } = await send(server, { own: true });
  assert.deepEqual([status, body.shared, body.child.name, body.family.links.length], [200, true, "Tama R", 0]);
  assert.deepEqual(server.tables.family_shares.map((row) => row.child_id), [childNamed(server, "Tama R")]);
  assert.notEqual(childNamed(server, "Tama R"), TAMA);
  assert.equal(kept(server).child_id, childNamed(server, "Tama R"), "and the story hangs on him from now on");
});

test("two children called Tama: an old story that only says Tama could be either, so a look moves nothing and a share asks", async () => {
  const FIRST = uuid(2, "c");
  const world = () => room([story(1, "Tama")], { child_profiles: [{ id: FIRST, user_id: PANIA.id, name: "Tama R" }, { id: TAMA, user_id: PANIA.id, name: "Tama" }] });
  const looked = world();
  assert.deepEqual([(await see(looked)).body.child, kept(looked).child_id], [null, null]);
  const asked = await send(looked);
  assert.deepEqual([asked.status, asked.body.needsChild, looked.tables.family_shares.length], [400, true, 0]);
  assert.equal((await send(looked, { childId: FIRST })).body.child.id, FIRST);
  const full = room([story(1, "Tama R")], { child_profiles: [{ id: FIRST, user_id: PANIA.id, name: "Tama R" }, { id: TAMA, user_id: PANIA.id, name: "Tama" }] });
  assert.equal((await send(full)).body.child.id, FIRST, "with the letter on it there is no doubt");
});

test("Mia, when only Mia T is saved: asked, and no second Mia is made without a word", async () => {
  const server = room([story(1, "Mia")], { child_profiles: [{ id: TAMA, user_id: PANIA.id, name: "Mia T" }] });
  assert.deepEqual([(await send(server)).status, server.tables.child_profiles.length], [400, 1]);
  assert.equal((await send(server, { childId: TAMA })).body.child.id, TAMA);
});

test("putting the child on a story is not an edit: the website would say so with the day", async () => {
  const server = room([story(1, "Tama")]);
  const before = kept(server).updated_at;
  await see(server);
  assert.deepEqual([kept(server).child_id, new Date(String(kept(server).updated_at)).toISOString()], [TAMA, new Date(String(before)).toISOString()]);
});

test("Te Ao is not Te Aroha", async () => {
  const server = room([story(1, "Te Ao")], { child_profiles: [{ id: TAMA, user_id: PANIA.id, name: "Te Aroha" }] });
  assert.equal((await send(server)).body.child.name, "Te Ao");
});

test("a story from before Tama was saved is his: his mum's link is there, and one press shares it", async () => {
  const server = room([story(1, "tāma")]);
  const { body } = await see(server);
  assert.deepEqual([body.shared, body.child?.id, body.family.links.map((one: Row) => one.label)], [false, TAMA, ["Mum"]]);
  assert.deepEqual([kept(server).child_id, kept(server).child_name], [TAMA, "Tama"]);
  assert.equal((await send(server)).body.child.id, TAMA);
  assert.equal(server.tables.child_profiles.length, 1, "nobody is saved twice");
});

test("looking saves nobody", async () => {
  const server = room([story(1, "Mia")]);
  assert.deepEqual([(await see(server)).body.child, server.tables.child_profiles.length, kept(server).child_id], [null, 1, null]);
});

test("when nobody can tell, the app asks which child it is, and the one they choose is the one", async () => {
  const MIA = [uuid(3, "c"), uuid(4, "c")];
  for (const name of [null, "Mia"]) {
    const server = room([story(1, name)], { child_profiles: MIA.map((id) => ({ id, user_id: PANIA.id, name: "Mia" })) });
    const asked = await send(server);
    assert.deepEqual([asked.status, asked.body.needsChild, server.tables.family_shares.length], [400, true, 0]);
    assert.equal((await send(server, { childId: MIA[1] })).body.child.id, MIA[1]);
    assert.equal(kept(server).child_id, MIA[1]);
    // It was changed, and is shared again without saying who: still the same child.
    assert.equal((await send(server)).body.child.id, MIA[1]);
  }
});

test("shared on the website with a family of another name: it stays as it is, nobody is moved and nobody is saved", async () => {
  const server = room([story(1, "Tama R")], { family_shares: [{ story_id: STORY, child_id: TAMA, user_id: PANIA.id }] });
  const { body } = await see(server);
  assert.deepEqual([body.shared, body.child.name, kept(server).child_id, kept(server).child_name], [true, "Tama", null, "Tama R"], "what is true, so that it can be stopped");
  assert.deepEqual([(await send(server)).status, server.tables.child_profiles.length, server.tables.family_shares.map((row) => row.child_id), kept(server).child_id], [200, 1, [TAMA], null], "shared again after a change: the same family, and nobody is moved");
  await server.as(PANIA).delete(`/api/stories/${STORY}/family`, unshare, at);
  assert.equal((await send(server)).status, 400, "stopped, and shared again: now it is asked");
  assert.equal((await send(server, { own: true })).body.child.name, "Tama R");
  assert.deepEqual(server.tables.family_shares.map((row) => row.child_id), [childNamed(server, "Tama R")]);
});

test("a story about two children, or a group, saves nobody called that", async () => {
  for (const name of ["Mia and Tama", "The group", "Room 3"]) {
    const server = room([story(1, name)]);
    const asked = await send(server);
    assert.deepEqual([asked.status, asked.body.needsChild, server.tables.child_profiles.length, server.tables.family_shares.length], [400, true, 1, 0], name);
    assert.equal((await send(server, { childId: TAMA })).body.child.id, TAMA, "and the one they choose is the one");
  }
});

test("Lola, Syed and Winifred are children: our own lists took them for a grandmother and two verbs", async () => {
  for (const name of ["Lola", "Lola R", "Syed", "Syed Ali", "Muhammed", "Waleed", "Winifred", "Xing"]) {
    const server = room([story(1, name)]);
    assert.deepEqual([(await send(server)).body.child?.name, server.tables.child_profiles.length], [name, 2], name);
  }
  // Another word asks first. When somebody says it is a child, it is one: a pair, a group and a number never are.
  for (const [name, is] of [["Rain", true], ["Papa", true], ["Sterling", true], ["Mia and Tama", false], ["The group", false], ["Kōwhai room", false], ["Room 3", false]] as const) {
    const server = room([story(1, name)]);
    assert.equal((await send(server)).status, 400, name);
    const told = await send(server, { own: true });
    assert.deepEqual([told.status, server.tables.child_profiles.length], is ? [200, 2] : [400, 1], name);
  }
});

test("and they are in the list of children, and in the year, when they are only a name on a story", async () => {
  const server = room([story(1, "Syed"), story(2, "Syed"), story(3, "Lola"), story(4, "The group"), story(5, "Extending"), story(6, "Smelling"), story(7, "Painted")], { child_profiles: [] });
  const { body } = await server.as(PANIA).get("/api/app/library", everybody);
  assert.deepEqual((body.children as Row[]).map((child) => child.name).sort(), ["Lola", "Syed"], "and not what they were doing: that stands on real stories in the place of a name");
  const board = boardOf([], [{ child_id: null, child_name: "Syed", created_at: "2026-03-10T00:00:00Z", outcomes: [], next_steps: [] }], new Date("2026-07-01T00:00:00Z"));
  assert.deepEqual(board.rows.map((row) => row.name), ["Syed"]);
});

test("a child of somebody else's is nobody", async () => {
  const theirs = uuid(8, "c");
  const server = room([story(1, null)], { child_profiles: [{ id: TAMA, user_id: PANIA.id, name: "Tama" }, { id: theirs, user_id: JOSH.id, name: "Wren" }] });
  assert.equal((await send(server, { childId: theirs })).status, 400);
  assert.deepEqual([server.tables.family_shares.length, kept(server).child_id], [0, null]);
  assert.equal((await server.as(JOSH).post(`/api/stories/${STORY}/family`, share, {}, at)).status, 404);
});

test("taken back, and the website as it was", async () => {
  const server = room([story(1, "Tama")]);
  await send(server);
  assert.equal((await server.as(PANIA).delete(`/api/stories/${STORY}/family`, unshare, at)).body.shared, false);
  const before = room([story(1, "Tama")]);
  assert.deepEqual([(await see(before, ELSEWHERE)).body.child, kept(before).child_id], [null, null]);
  assert.equal((await send(before, {}, ELSEWHERE)).body.child.id, TAMA);
  assert.equal(kept(before).child_id, null, "nothing on the story is touched there");
});

// ---- What a family said. ----

test("what the family said is kept with the child, or it would never go along with the next story", async () => {
  const keep = (server: Room, extra = {}) => server.as(PANIA).patch(`/api/stories/${STORY}`, change, { whanauVoice: "Mum: he digs at home too." }, { ...at, ...extra });
  const known = room([story(1, "Tama")]);
  assert.equal((await keep(known)).status, 200);
  assert.deepEqual([kept(known).child_id, (kept(known).metadata as Row).whanauVoice], [TAMA, "Mum: he digs at home too."]);
  const unknown = room([story(1, "Mia")]);
  await keep(unknown);
  assert.equal(kept(unknown).child_id, childNamed(unknown, "Mia"));
  const website = room([story(1, "Tama")]);
  await keep(website, ELSEWHERE);
  assert.equal(kept(website).child_id, null);
});

// ---- Everything that is theirs. ----

test("the passport has the stories from before the child was saved, on the page and in the file", async () => {
  const server = room([story(1, "Tama"), story(2, "Tama", { child_id: TAMA }), story(3, "Tama R"), story(4, "Tama", { user_id: JOSH.id })]);
  const { body } = await server.as(PANIA).get(`/api/app/children/${TAMA}/passport`, passport, { params: { id: TAMA } });
  assert.equal(body.record.period.storyCount, 2);
  const file = async (extra = {}) => JSON.parse(/id="learning-record">\n([\s\S]*?)\n<\/script>/.exec((await server.as(PANIA).get(`/api/passport/${TAMA}`, passportFile, { params: { childId: TAMA }, ...extra })).text)?.[1] ?? "null");
  assert.deepEqual(await file(), body.record);
  assert.equal((await file(ELSEWHERE)).period.storyCount, 1, "the website's file is what it was");
  // The first Tama is Tama R now, and one of his stories still says Tama: then the ones with only the name could be his.
  const renamed = room([story(1, "Tama"), story(2, "Tama", { child_id: uuid(2, "c") }), story(3, "Tama", { child_id: TAMA })], { child_profiles: [{ id: uuid(2, "c"), user_id: PANIA.id, name: "Tama R" }, { id: TAMA, user_id: PANIA.id, name: "Tama" }] });
  assert.equal((await renamed.as(PANIA).get(`/api/app/children/${TAMA}/passport`, passport, { params: { id: TAMA } })).body.record.period.storyCount, 1);
  // Nothing hangs on Tama R yet, so nothing says that he was called Tama once. The file goes to a family: only what is surely his.
  const unsure = room([story(1, "Tama"), story(3, "Tama", { child_id: TAMA })], { child_profiles: [{ id: uuid(2, "c"), user_id: PANIA.id, name: "Tama R" }, { id: TAMA, user_id: PANIA.id, name: "Tama" }] });
  assert.equal((await unsure.as(PANIA).get(`/api/app/children/${TAMA}/passport`, passport, { params: { id: TAMA } })).body.record.period.storyCount, 1);
});

test("the year: whole names, everybody counted, and nobody put with somebody else", () => {
  const child = (id: string, name: string) => ({ id, name, age_group: null, interests: [], home_languages: [] });
  const wrote = (name: string | null, n: number, id: string | null = null) => Array.from({ length: n }, (_, i) => ({ child_id: id, child_name: name, created_at: `2026-0${i + 2}-10T00:00:00Z`, outcomes: [], next_steps: [] }));
  const when = new Date("2026-07-01T00:00:00Z");
  const seen = (board: ReturnType<typeof boardOf>) => board.rows.map((row) => [row.name, row.id, row.stories]);

  const names = boardOf([], [...wrote("Te Ao", 3), ...wrote("Te Aroha", 4), ...wrote("te  ao", 1)], when);
  assert.deepEqual(seen(names), [["te ao", null, 4], ["Te Aroha", null, 4]]);
  assert.deepEqual([names.children, names.ready, names.thin, names.unlinkedStories], [2, 2, 0, 0], "not 0 of 0");

  const apart = boardOf([child("t", "Mia T")], [...wrote("Mia R", 3), ...wrote("Mia T", 1), ...wrote("Mia T", 1, "t"), ...wrote(null, 2)], when);
  assert.deepEqual(seen(apart), [["Mia T", "t", 2], ["Mia R", null, 3]]);
  assert.deepEqual([apart.ready, apart.children], [1, 2]);

  const pair = boardOf([], [...wrote("Mia and Tama", 2), ...wrote("Mia", 1), ...wrote("The group", 1)], when);
  assert.deepEqual([seen(pair), pair.stories], [[["Mia", null, 1]], 4], "a pair and a group are no child, and their stories are still in the year");

  const twins = boardOf([child("a", "Ruby"), child("b", "Ruby")], [...wrote("Ruby", 2), ...wrote("Ruby", 1, "a")], when);
  assert.deepEqual(seen(twins), [["Ruby", "b", 0], ["Ruby", "a", 1], ["Ruby", null, 2]], "two Rubys: it stays apart, and nobody guesses");
});

test("the bell does not call a child quiet who has stories from before they were saved", async () => {
  const lately = Array.from({ length: 6 }, (_, n) => story(n + 1, "Tama"));
  const quiet = async (extra = {}) => ((await room(lately).as(PANIA).get("/api/notifications", bell, extra)).body.items as Row[]).filter((item) => item.kind === "quiet").length;
  assert.equal(await quiet(), 0);
  assert.equal(await quiet(ELSEWHERE), 1, "the website counts only the ones that hang on a saved child");
});

// ---- A list of names. ----

test("a name off their own stories is saved as it stands there, and Mia is not Mia T", async () => {
  const world = () => room([], { child_profiles: [{ id: TAMA, user_id: PANIA.id, name: "Mia T" }] });
  const save = async (server: Room, body: Row) => (await server.as(PANIA).post("/api/children/list", list, body)).body;
  const server = world();
  assert.deepEqual(await save(server, { names: ["Mia", " Tama  Rangi ", "mia t", "7"], whole: true }), { saved: 2, already: 1, noRoom: 0 });
  assert.deepEqual(server.tables.child_profiles.map((row) => row.name), ["Mia T", "Mia", "Tama Rangi"]);
  const pasted = world();
  assert.deepEqual(await save(pasted, { names: ["Mia", "Tama Rangi"] }), { saved: 1, already: 1, noRoom: 0 });
  assert.deepEqual(pasted.tables.child_profiles.map((row) => row.name), ["Mia T", "Tama"], "a pasted class list is what it was: first names, and nobody twice");
});

// ---- Nothing with a name on it goes on a wall. ----

test("a wall card: the name on the story goes too, and never an ordinary word", async () => {
  const card = async (over: Row, more: Record<string, Row[]> = {}, extra = {}) => (await room([story(1, "Mia", { story_text: LEARNED.replaceAll("Tama", "Mia"), metadata: { storyTitle: "Mia and the red bucket" }, ...over })], more).as(PANIA).post("/api/wall", wall, { storyId: STORY }, extra)).body.card;
  const mine = await card({});
  assert.doesNotMatch(JSON.stringify(mine.card), /Mia/);
  assert.deepEqual([mine.card.heading, mine.scrub_report.safe], ["What was happening here", true]);
  const both = await card({ child_name: "Mia and Zoe", story_text: LEARNED.replaceAll("Tama", "Tama and Zoe"), metadata: { storyTitle: "Two buckets" } });
  assert.match(both.card.body.join(" "), / and /, "a pair is not one name, and its “and” stays");
  assert.doesNotMatch(JSON.stringify(both.card), /Tama|Zoe/, "and both of them are taken out");
  const friend = await card({ child_name: "Tama", story_text: ["Learning Story", "Tama filled the bucket. Zoe held the spade for him and laughed out loud.", "", "What learning we noticed", "Tama stayed with it."].join("\n"), metadata: { storyTitle: "Twice to the sandpit" } });
  assert.doesNotMatch(JSON.stringify(friend.card), /Zoe/, "nobody has saved Zoe, and the first word of a sentence is never flagged");
  assert.equal((await card({ child_name: "Tama", story_text: LEARNED, metadata: { storyTitle: "Zoe's idea" } })).card.heading, "What was happening here", "a name nobody has saved, first in the title");
  assert.equal((await card({ child_name: "Tama", story_text: LEARNED, metadata: { storyTitle: "Twice to the sandpit" } })).card.heading, "Twice to the sandpit");
  for (const title of ["Matariki lanterns", "Kai time together", "Getting ready for Matariki", "Down by the River"]) assert.equal((await card({ child_name: "Tama", story_text: LEARNED, metadata: { storyTitle: title } })).card.heading, title, "a word that is also a name is a word here");
  for (const title of ["River's idea", "Kai builds a tower", "Digging with River", "Rachel's garden"]) assert.equal((await card({ child_name: "Tama", story_text: LEARNED, metadata: { storyTitle: title } })).card.heading, "What was happening here", title);
  const syed = await card({ child_name: "Syed", story_text: LEARNED.replaceAll("Tama", "Syed"), metadata: { storyTitle: "Syed and the red bucket" } });
  assert.doesNotMatch(JSON.stringify(syed.card), /Syed/, "the name on the story is known, whatever our lists make of it");
  const owner = await card({ child_name: "Tama", story_text: ["Learning Story", "Tama built with the blocks for a long time. Zoe's tower fell over twice. Rachel asked what would happen next.", "", "What learning we noticed", "Tama stayed with it."].join("\n"), metadata: {} });
  assert.doesNotMatch(JSON.stringify(owner.card), /Zoe|Rachel/, "one that only owns something, and one who teaches: a name first in a sentence is never flagged");
  const doing = await card({ child_name: "Filling", story_text: LEARNED.replace("filled it twice", "was filling it twice"), metadata: {} });
  assert.match(doing.card.body.join(" "), /was filling it/, "nor is what they were doing");
  const group = await card({ child_name: "The group", story_text: LEARNED.replaceAll("Tama", "Everybody"), metadata: {} });
  assert.match(group.card.body.join(" "), / the /, "a group is no name, and its words stay");
  assert.equal((await card({}, { child_profiles: [] })).scrub_report.safe, false, "with nobody saved it is held back, as it always was");
  assert.doesNotMatch(JSON.stringify((await card({}, {}, ELSEWHERE)).card), /Mia/, "the website as well: until this release its cards came out empty");
});

// ---- Written again. ----

test("written again, the next steps are the new ones, unless one was tried", async () => {
  process.env.STORYLOOP_OFFLINE_WRITER = "1";
  try {
    const old = [{ text: "The old step", status: "planned" }];
    const run = async (steps: Row[], extra = {}) => {
      const server = room([story(1, "Tama", { next_steps: ["The old step"], observations: "Tama carried the red bucket to the sandpit, filled it twice and tipped it out by the fence.", metadata: { nextStepProgress: steps } })]);
      const { status, text } = await server.as(PANIA).post(`/api/stories/${STORY}/regenerate`, again, {}, { ...at, ...extra });
      assert.equal(status, 200, text);
      return { row: kept(server), steps: ((kept(server).metadata as Row).nextStepProgress as Row[]).map((one) => one.text), page: (await server.as(PANIA).get(`/api/app/stories/${STORY}`, page, at)).body.story.nextSteps.map((one: Row) => one.text) };
    };
    const fresh = await run(old);
    assert.deepEqual([fresh.steps, fresh.page], [fresh.row.next_steps, fresh.row.next_steps]); assert.ok(!fresh.steps.includes("The old step"));
    const tried = await run([{ text: "The old step", status: "tried", note: "Went straight to it." }]);
    assert.deepEqual([tried.steps, tried.page], [["The old step"], ["The old step"]], "what they did with it is theirs");
    assert.deepEqual((await run(old, ELSEWHERE)).steps, ["The old step"], "the website saves what it saved");
  } finally { delete process.env.STORYLOOP_OFFLINE_WRITER; }
  assert.deepEqual(nextStepsOf({ next_steps: null }, { nextStepProgress: [{ text: "Only here", status: "planned" }] }).map((one) => one.text), ["Only here"]);
});

// ---- The file with everything. ----

test("the file says the day it happened, and puts the stories in that order", async () => {
  const server = room([story(1, "Tama"), story(5, "Mia", { metadata: { observedAt: "2027-01-20T02:00:00.000Z" } })]);
  const { text } = await server.as(PANIA).get("/api/stories/export?format=txt", everything);
  assert.ok(text.indexOf("1 February 2027. Tama") < text.indexOf("20 January 2027. Mia") && text.includes("20 January 2027. Mia"), text.slice(0, 600));
  assert.doesNotMatch(text, /5 February/);
  assert.match((await server.as(PANIA).get("/api/stories/export?format=csv", everything)).text, /"2027-01-20","Mia"/);
});

// ---- Words in quote marks. ----

test("words in quote marks that are not in the note are named, also when the note has no quote at all", async () => {
  const text = ["Learning Story", "Tama filled the bucket. \"My tower\", he said.", "", "What learning we noticed", "Tama stayed with it."].join("\n");
  const { body } = await room([story(1, "Tama", { story_text: text, observations: "Tama filled the bucket twice." })]).as(PANIA).get(`/api/app/stories/${STORY}`, page, at);
  assert.deepEqual(body.wordsKept, { kept: 0, total: 0, leftOut: [], notInNote: ["My tower"] });
  assert.equal(body.ownCheck.items.find((item: Row) => item.id === "invented").status, "look");
  assert.ok(body.ownCheck.looks >= 1 && /worth a look/.test(body.ownCheck.summary));
  const plain = await room([story(1, "Tama")]).as(PANIA).get(`/api/app/stories/${STORY}`, page, at);
  assert.equal(plain.body.wordsKept, null, "nothing in quote marks anywhere: nothing to say");
});

test("what they answered to the writer's question is their own words", async () => {
  const text = ["Learning Story", "Tama dug a big hole. \"It's my volcano\", he said.", "", "What learning we noticed", "Tama stayed with it."].join("\n");
  const one = (metadata: Row) => room([story(1, "Tama", { story_text: text, observations: "Tama played in the sandpit.", metadata })]).as(PANIA).get(`/api/app/stories/${STORY}`, page, at);
  const answered = (await one({ clarificationAnswers: ["He made a big hole and said it's my volcano."] })).body;
  assert.equal(answered.wordsKept, null);
  assert.equal(answered.ownCheck.items.find((item: Row) => item.id === "invented").status, "look", "a leader has only the note, and will ask");
  assert.deepEqual((await one({})).body.wordsKept.notInNote, ["It's my volcano"]);
});

test("one that is a look already is not said twice", () => {
  const items = [{ id: "invented" as const, status: "look" as const, title: "Nothing made up", detail: "In quote marks but not in the note." }];
  const own = { looks: 1, summary: "1 thing worth a look.", items };
  assert.deepEqual(withEveryQuote(own, ["More sand"]), own);
});

test("a word in Chinese, Hindi or Arabic that is in the note is in the note", () => {
  const said = (word: string) => `Learning Story\nTama waved. "${word}", he said.`;
  for (const [word, note] of [["妈妈", "他挥手说妈妈来了 at the gate"], ["माँ", "Tama waved and said माँ at the gate"], ["ماما", "Tama said ماما at the gate"], ["Māmā", "tama said mama at the gate"]]) {
    assert.deepEqual(childWordsOf(said(word), note, { everyQuote: true }).notInNote, [], word);
    assert.deepEqual(childWordsOf(said(word), "Tama waved at the gate", { everyQuote: true }).notInNote, [word], `${word}, and the note does not have it`);
  }
});

// ---- A leader's answer, and a team. ----

test("sent to the leader again, the old answer is not news any more", async () => {
  const check = (n: number, over: Row): Row => ({ id: uuid(n, "a"), user_id: PANIA.id, story_id: STORY, token_hash: `t${n}`, created_at: `2027-02-0${n}T02:00:00Z`, expires_at: "2027-03-01T00:00:00Z", ...over });
  const answered = check(5, { status: "changes", decided_at: "2027-02-06T02:00:00Z" });
  const news = async (checks: Row[]) => ((await room([story(1, "Tama")], { story_checks: checks }).as(PANIA).get("/api/notifications", bell)).body.items as Row[]).filter((item) => item.kind === "leader").length;
  assert.equal(await news([answered]), 1);
  assert.equal(await news([answered, check(7, { status: "sent" })]), 0);
  assert.equal(await news([answered, check(7, { status: "approved", decided_at: "2027-02-08T02:00:00Z" })]), 1);
});

test("joining a team: what they still pay, the same link twice, and a team that has stopped", async () => {
  const CENTRE = uuid(1, "d");
  const world = (profile: Row, centre: Row = {}) => room([], {
    profiles: [{ id: PANIA.id, email: PANIA.email, full_name: "Pania", plan: "free", subscription_status: "free", ...profile }, { id: JOSH.id, email: JOSH.email, full_name: "Josh", plan: "centre_starter", subscription_status: "active", stripe_subscription_id: "sub_josh", ...(centre.plan === null ? { plan: "free", subscription_status: "canceled", stripe_subscription_id: null } : {}) }],
    centres: [{ id: CENTRE, name: "Kōwhai", created_by: JOSH.id, plan: "centre_starter", seat_limit: 10, ...centre }],
    centre_members: [{ centre_id: CENTRE, user_id: JOSH.id, role: "owner", status: "active" }],
    centre_invites: [{ id: uuid(1, "9"), centre_id: CENTRE, email: PANIA.email, token: "come-in", expires_at: "2027-03-01T00:00:00Z", invited_by: JOSH.id }],
  });
  const press = (server: Room, extra = {}) => server.as(PANIA).post("/api/centres/invites/accept", join, { token: "come-in" }, extra);

  const own = world({ plan: "educator", subscription_status: "active", stripe_subscription_id: "sub_1" });
  assert.deepEqual([(await press(own)).body.paysOwn, (await press(own)).status, (await press(own)).body.centre?.name], [true, 200, "Kōwhai"], "they go on paying, and a second press is no mistake");
  assert.equal((await press(world({}))).body.paysOwn, false);

  const website = world({ plan: "educator", subscription_status: "active", stripe_subscription_id: "sub_1" });
  const first = await press(website, ELSEWHERE);
  assert.deepEqual([first.status, first.body.centre?.name], [200, "Kōwhai"]);

  const stopped = await press(world({}, { plan: null }));
  assert.deepEqual([stopped.status, stopped.body.error], [409, "This team is not open on StoryLoop right now. Ask the person who invited you."]);
});
