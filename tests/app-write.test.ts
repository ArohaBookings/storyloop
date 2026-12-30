import { dbTime, loggedBy, person, setClock, startServer, uuid, type Answer, type Row } from "./fixtures/app-server";
import assert from "node:assert/strict";
import test from "node:test";
import type { NextRequest } from "next/server";
import { GET as storyPage } from "../app/api/app/stories/[id]/route";
import { POST as write } from "../app/api/app/write/route";
import { POST as generate } from "../app/api/generate/route";
import { run } from "../lib/app/run";
import { writeStory } from "../lib/app/write";

/**
 * A story, once: however often it is sent. The real /api/generate runs here,
 * with the stand-in writer the local test stack uses, so no model is asked.
 * Made-up people only.
 */
process.env.STORYLOOP_OFFLINE_WRITER = "1";
// The writer says in the log that it is the stand-in, every time. What we log is read with loggedBy().
for (const name of ["error", "warn", "log", "info"] as const) console[name] = () => {};
setClock("2026-12-29T00:42:00Z");
const PANIA = person(1, "Pania");
const JOSH = person(2, "Josh");
const [HEMI, JOSHS] = [1, 9].map((n) => uuid(n, "c"));
const NOTE = "Tama at the sandpit. He filled the red bucket with the scoop, tipped it out and did it again and again. He said \"more sand\" when it was empty and carried it to the water trough.";
const WRITE_ID = uuid(1, "d");

const server = (profile: Row = {}, tables: Record<string, Row[]> = {}) => startServer({
  people: [PANIA, JOSH],
  tables: {
    profiles: [{ id: PANIA.id, email: PANIA.email, full_name: "Pania", plan: "free", subscription_status: "free", stories_this_month: 1, total_stories: 4, story_preferences: { defaultFramework: "NZ" }, ...profile }],
    child_profiles: [{ id: HEMI, user_id: PANIA.id, name: "Hēmi", age_group: "4-5 years", created_at: "2026-10-01T00:00:00Z" }, { id: JOSHS, user_id: JOSH.id, name: "Wren" }],
    ...tables,
  },
});
type Server = ReturnType<typeof server>;
const body = (more: Row = {}): Row => ({ observations: NOTE, childName: "Tama", location: "NZ", inputMethod: "voice", writeId: WRITE_ID, since: Date.now(), ...more });
const send = (on: Server, more: Row = {}): Promise<Answer> => on.as(PANIA).post("/api/app/write", write, body(more));
/** The same route with something put in front of the writer, or in its place. */
const sendWith = (on: Server, writer: (request: NextRequest) => Promise<Response>, more: Row = {}) => on.as(PANIA).post("/api/app/write", (request) => run("write", (who) => writeStory(who, request, writer)), body(more));
const mine = (on: Server) => on.tables.stories.filter((one) => one.user_id === PANIA.id);
const used = (on: Server) => on.tables.profiles.find((one) => one.id === PANIA.id)?.stories_this_month;

test("a story comes back whole, saved once and counted once, with the page the app draws", async () => {
  const on = server();
  const { status, body: said } = await send(on, { observedAt: "2026-12-28T21:42:07.318Z" });
  assert.equal(status, 200, JSON.stringify(said));
  assert.deepEqual([said.success, said.already, said.childName, said.childId, said.ageGroup, said.framework, said.storiesLeft, said.remaining], [true, false, "Tama", null, null, "NZ", 1, 1]);
  assert.deepEqual([said.createdAt, said.observedAt], [dbTime(), "2026-12-28T21:42:07.318Z"]);
  const [saved, ...others] = mine(on);
  assert.deepEqual([others.length, saved.id, used(on)], [0, said.storyId, 2]);
  const more = saved.metadata as Row;
  assert.deepEqual([more.writeId, more.app, more.observedAt, more.inputMethod], [WRITE_ID, "ios", "2026-12-28T21:42:07.318Z", "voice"]);
  assert.equal(on.uses.length, 0, "the place is given back");
  assert.equal(on.outside.length, 0, "and nothing left the building");

  const page = await on.as(PANIA).get(`/api/app/stories/${said.storyId}`, storyPage, { params: { id: said.storyId } });
  assert.deepEqual(said.page, page.body, "the same page as opening it from the list");
});

test("New Zealand and Australia each get their own curriculum, and so do England and Ireland", async () => {
  const links = async (more: Row, profile: Row = {}) => { const { body: said } = await send(server(profile), more); return [said.framework, said.page.story.frameworkName, JSON.stringify([said.outcomes, said.curriculumLinks])] as [string, string, string]; };
  const nz = await links({});
  assert.deepEqual(nz.slice(0, 2), ["NZ", "Te Whāriki"]);
  assert.match(nz[2], /Mana /);
  assert.doesNotMatch(nz[2], /EYLF|Outcome \d/);
  const au = await links({ location: "AU" });
  assert.deepEqual(au.slice(0, 2), ["AU", "EYLF"]);
  assert.match(au[2], /Outcome \d/);
  assert.doesNotMatch(au[2], /Mana /);
  assert.equal((await links({ location: undefined }))[0], "NZ", "with nothing sent it is the one they saved");
  assert.equal((await links({ location: undefined }, { story_preferences: { defaultFramework: "AU" } }))[0], "AU");
  assert.deepEqual((await links({ location: "UK" })).slice(0, 2), ["UK", "EYFS"]);
  assert.deepEqual((await links({ location: "IE" })).slice(0, 2), ["IE", "Aistear"]);
});

// ---- Once. ----

/** A writer that waits to be let go, so two requests can be in the middle at the same time. */
function heldWriter() {
  let letGo = () => {};
  let started = () => {};
  const gate = new Promise<void>((done) => { letGo = done; });
  const running = new Promise<void>((done) => { started = done; });
  let calls = 0;
  return { writer: async (request: NextRequest) => { calls += 1; started(); await gate; return generate(request); }, letGo: () => letGo(), running, calls: () => calls };
}

test("the same story sent twice at once is written once and counted once", async () => {
  const on = server();
  const held = heldWriter();
  const first = sendWith(on, held.writer);
  await held.running;
  const second = await sendWith(on, held.writer);
  assert.deepEqual([second.status, second.body], [202, { status: "writing", writeId: WRITE_ID, retryAfterSeconds: 5 }]);
  held.letGo();
  const done = await first;
  const third = await sendWith(on, held.writer);
  assert.deepEqual([third.status, third.body.already, third.body.storyId], [200, true, done.body.storyId]);
  assert.deepEqual([held.calls(), mine(on).length, used(on)], [1, 1, 2]);
});

test("both taking the place at the very same moment: still only one is written", async () => {
  const on = server();
  const answers = await Promise.all(Array.from({ length: 4 }, () => sendWith(on, generate)));
  assert.deepEqual(answers.map((one) => one.status).sort(), [200, 202, 202, 202]);
  assert.deepEqual([mine(on).length, used(on)], [1, 2]);
});

test("a story saved in the moment before the place is taken is found, and not written again", async () => {
  const on = server();
  const held = heldWriter();
  const first = sendWith(on, held.writer);
  await held.running;
  let once = true;
  on.waits.push(async (ask) => { if ("rpc" in ask && ask.rpc === "take_allowance" && once) { once = false; held.letGo(); await first; } });
  const second = await sendWith(on, held.writer);
  assert.deepEqual([second.status, second.body.already, held.calls(), mine(on).length, used(on)], [200, true, 1, 1, 2]);
});

test("the answer was lost: sent again it is the same story, with every key the first answer had", async () => {
  const on = server();
  const first = await send(on);
  const again = await send(on);
  assert.deepEqual([again.body.already, again.body.storyId, again.body.story], [true, first.body.storyId, first.body.story]);
  assert.deepEqual(Object.keys(again.body).sort(), Object.keys(first.body).sort());
  assert.deepEqual([again.body.storiesLeft, again.body.remaining, again.body.storiesUsedThisMonth, mine(on).length, used(on)], [1, 1, 2, 1, 2]);
  assert.deepEqual(again.body.page, first.body.page);
});

test("saved, but never marked as this one: found by its words, and marked now", async () => {
  const on = server();
  on.fail("stories", (ask) => ask.method === "PATCH");
  const first = await send(on);
  assert.deepEqual([first.status, typeof first.body.storyId, first.body.page.story.id], [200, "string", first.body.storyId], "the story is never lost over a mark");
  assert.equal((mine(on)[0].metadata as Row).writeId, undefined);
  on.mend();
  const again = await send(on);
  assert.deepEqual([again.body.already, again.body.storyId, mine(on).length, used(on)], [true, first.body.storyId, 1, 2]);
  assert.equal((mine(on)[0].metadata as Row).writeId, WRITE_ID);
});

test("a phone whose clock is fast still finds it", async () => {
  const on = server();
  on.fail("stories", (ask) => ask.method === "PATCH");
  await send(on, { since: Date.now() + 9 * 60_000 });
  on.mend();
  assert.equal((await send(on, { since: Date.now() + 9 * 60_000 })).body.already, true);
});

test("a new press on the same note is a new story, and so are new words under an old number", async () => {
  const on = server({ plan: "educator", subscription_status: "active" });
  await send(on);
  assert.equal((await send(on, { writeId: uuid(2, "d") })).body.already, false);
  const changed = await send(on, { observations: `Later. ${NOTE}` });
  assert.deepEqual([changed.body.already, mine(on).length], [false, 3], "they changed the note, so the old story is not the answer");
  const shorter = await send(on, { observations: NOTE.slice(0, NOTE.indexOf(" He said")) });
  assert.deepEqual([shorter.body.already, mine(on).length], [false, 4], "nor when they only took some of it out");
});

test("two children with the same words are two stories", async () => {
  const on = server({ plan: "educator", subscription_status: "active" });
  on.fail("stories", (ask) => ask.method === "PATCH"); // so only the words and the name can tell them apart
  await send(on, { observations: "Mia and Tama built a hut out of the crates and sat in it to eat their lunch.", childName: "Mia" });
  const second = await send(on, { observations: "Mia and Tama built a hut out of the crates and sat in it to eat their lunch.", childName: "Tama", writeId: uuid(2, "d") });
  assert.deepEqual([second.body.already, second.body.childName, mine(on).length], [false, "Tama", 2]);
});

test("another person's story with the same number and the same words is never the answer", async () => {
  const on = server({}, { stories: [{ id: uuid(9, "5"), user_id: JOSH.id, child_name: "Tama", observations: NOTE, story_text: "Josh's own words about somebody else.", metadata: { writeId: WRITE_ID }, created_at: dbTime() }] });
  const { body: said } = await send(on);
  assert.deepEqual([said.already, mine(on).length], [false, 1]);
  assert.doesNotMatch(JSON.stringify(said), /Josh's own words/);
});

test("the place is kept by one person, not by everyone, and a crashed one frees itself", async () => {
  const on = server();
  const held = heldWriter();
  const first = sendWith(on, held.writer);
  await held.running;
  const josh = await on.as(JOSH).post("/api/app/write", write, body());
  assert.equal(josh.status, 200);
  setClock(new Date(Date.now() + 101_000).toISOString());
  assert.equal((await sendWith(on, generate, { writeId: uuid(3, "d"), observations: `Later. ${NOTE}` })).status, 200);
  held.letGo();
  await first;
  setClock("2026-12-29T00:42:00Z");
});

test("without the place-keeper in the database a story is still written, and nobody is locked out until tomorrow", async () => {
  const on = server({ plan: "educator", subscription_status: "active" });
  on.fail("rpc/take_allowance");
  for (let n = 1; n <= 3; n += 1) assert.equal((await send(on, { writeId: uuid(n, "d"), observations: `${n}. ${NOTE}` })).status, 200);
  assert.equal(mine(on).length, 3);
});

// ---- What the writer refuses comes through as it said it, and costs nothing. ----

test("the month's limit, a stopped payment, and a child who is not theirs", async () => {
  const none = server({ stories_this_month: 3 });
  const limit = await send(none);
  assert.deepEqual([limit.status, limit.body], [403, { error: "You've used your 3 free stories this month. Upgrade for unlimited.", upgradeRequired: true }]);
  const stopped = await send(server({ plan: "educator", subscription_status: "unpaid" }));
  assert.deepEqual([stopped.status, stopped.body.billingRequired], [402, true]);
  const other = server();
  const child = await send(other, { childId: JOSHS });
  assert.deepEqual([child.status, child.body], [404, { error: "Selected child profile was not found" }]);
  for (const on of [none, other]) assert.deepEqual([mine(on).length, on.uses.length], [0, 0]);
  assert.equal(used(other), 1);
});

test("a question comes back unchanged, and is not a story", async () => {
  const on = server();
  const { status, body: said } = await send(on, { observations: "Tama played." });
  assert.deepEqual([status, said.success, said.needsClarification, said.clarificationKind], [200, false, true, "thin_observation"]);
  assert.equal(said.page, undefined);
  assert.deepEqual([mine(on).length, used(on), on.uses.length], [0, 1, 0]);
  assert.equal((await send(on, { observations: "Tama played.", clarificationAnswers: ["He filled the red bucket at the sandpit and tipped it out."] })).body.success, true);
});

test("the writer is down: nothing is saved, nothing is used, and the next try works", async () => {
  delete process.env.STORYLOOP_OFFLINE_WRITER;
  const on = server();
  try {
    const { status, body: said } = await send(on);
    assert.deepEqual([status, said.aiUnavailable], [503, true]);
    assert.match(said.error, /Nothing was used from your stories this month/);
    assert.deepEqual([mine(on).length, used(on), on.uses.length], [0, 1, 0]);
  } finally {
    process.env.STORYLOOP_OFFLINE_WRITER = "1";
  }
  assert.equal((await send(on)).status, 200);
});

test("a writer that falls over gives the place back", async () => {
  const on = server();
  const { status, body: said } = await sendWith(on, async () => { throw new Error("gone"); });
  assert.deepEqual([status, said.code, on.uses.length], [500, "failed", 0]);
});

test("the public demo cannot be reached from here: whatever is sent, it is their own story, saved and counted", async () => {
  const on = server();
  const { body: said } = await send(on, { demo: true });
  assert.deepEqual([said.success, mine(on).length, used(on)], [true, 1, 2]);
});

test("a number that is not one is refused before anything is written", async () => {
  for (const writeId of [undefined, "1", 7, ""]) {
    const on = server();
    const { status, body: said } = await send(on, { writeId });
    assert.deepEqual([status, said.code, mine(on).length], [400, "invalid", 0]);
  }
  const on = server({ is_active: false });
  assert.equal((await on.signedOut.post("/api/app/write", write, body())).body.code, "signed_out");
  assert.equal((await send(on)).body.code, "account_off");
});

// ---- A story that was counted and not saved. ----

test("a story the writer could not save is saved here, whole, and only once", async () => {
  const on = server();
  let first = true;
  on.fail("stories", (ask) => ask.method === "POST" && first && !(first = false));
  const { status, body: said } = await send(on, { childName: undefined, childId: HEMI, tone: "warm" });
  assert.equal(status, 200);
  const [saved, ...others] = mine(on);
  assert.deepEqual([others.length, saved.id, saved.child_id, saved.child_name, saved.age_group, saved.location, saved.tone], [0, said.storyId, HEMI, "Hēmi", "4-5 years", "NZ", "warm"]);
  assert.deepEqual([(saved.metadata as Row).writeId, (saved.metadata as Row).storyTitle, said.page.story.id], [WRITE_ID, said.storyTitle, said.storyId]);
  assert.deepEqual([said.childName, said.ageGroup, used(on)], ["Hēmi", "4-5 years", 2]);
  assert.equal((await send(on, { childName: undefined, childId: HEMI })).body.already, true);
});

test("a long note cut through the middle of a picture is still saved", async () => {
  const on = server();
  const first = `${NOTE} `.repeat(20).slice(0, 1999);
  // A picture where the website's save cuts, and another where ours does.
  const long = `${first}😀${`${NOTE} `.repeat(20).slice(0, 998)}`;
  const { body: said } = await sendWith(on, async (request) => {
    // The database refuses half a character, which is what the website's own save would send.
    on.fail("stories", (ask) => ask.method === "POST" && /[\ud800-\udbff]$/.test(String((ask.body as Row).observations)));
    return generate(request);
  }, { observations: `${long}😀 and then he laughed.` });
  assert.equal(long.length, 2999);
  assert.ok(said.storyId);
  assert.equal(mine(on)[0].observations, long);
});

test("a long note is kept as far as the writer read it, so the end of it is not lost and no quote from there is called made up", async () => {
  const on = server();
  const start = `${NOTE} `.repeat(14).slice(0, 2300);
  const long = `${start} Then he pointed at the trough and said "it all went under now".`;
  assert.ok(long.length > 2000 && long.length < 3000);
  const { body: said } = await send(on, { observations: long });
  assert.equal(mine(on)[0].observations, long);
  assert.equal(said.page.story.note, long);
  assert.equal((await send(on, { observations: long })).body.already, true, "and sent again it is still the same one");
  assert.deepEqual([mine(on).length, used(on)], [1, 2]);
  const beyond = `${long} ${"And he did it again. ".repeat(60)}`;
  const second = await send(on, { observations: beyond, writeId: uuid(7, "d") });
  assert.equal(second.body.page.story.note.length <= 3000, true, "the writer reads no further than this, and the app says so before");
});

test("when it cannot be saved at all they still get their story, and are told by its number being missing", async () => {
  const on = server();
  on.fail("stories", (ask) => ask.method === "POST");
  const { status, body: said } = await send(on);
  assert.deepEqual([status, said.success, said.storyId, said.childName, said.framework, said.createdAt], [200, true, undefined, "Tama", "NZ", new Date().toISOString()]);
  assert.deepEqual([said.page.story.id, said.page.story.text, said.page.story.note], [null, said.story, NOTE]);
});

// ---- Around it. ----

test("what it came from is closed: the caught moment, and the story it followed on from", async () => {
  const [moment, joshs] = [uuid(1, "9"), uuid(2, "9")];
  const [source, joshsStory] = [uuid(1, "5"), uuid(2, "5")];
  const setUp = () => server({}, {
    daily_captures: [{ id: moment, user_id: PANIA.id, note: NOTE }, { id: joshs, user_id: JOSH.id, note: NOTE }],
    stories: [source, joshsStory].map((id, index) => ({ id, user_id: index ? JOSH.id : PANIA.id, story_text: "Before.", metadata: { followUpStatus: "open", storyTitle: "Before" }, created_at: "2026-12-01T00:00:00Z" })),
  });
  const on = setUp();
  const { body: said } = await send(on, { momentId: moment, sourceStoryId: source });
  assert.equal(on.tables.daily_captures[0].status, "story_ready");
  assert.equal((on.tables.stories.find((one) => one.id === said.storyId)?.metadata as Row).momentId, moment, "and the story knows which note it came from");
  assert.deepEqual(on.tables.stories.find((one) => one.id === source)?.metadata, { followUpStatus: "revisited", storyTitle: "Before" }, "and it does not say they edited it");
  assert.equal(said.page.loopSteps, 2);
  // Somebody else's are left alone, and it is no reason to lose a story.
  const other = setUp();
  assert.equal((await send(other, { momentId: joshs, sourceStoryId: joshsStory })).status, 200);
  assert.equal(other.tables.daily_captures[1].status, "captured");
  assert.equal((other.tables.stories.find((one) => one.id === joshsStory)?.metadata as Row).followUpStatus, "open");
});

test("a story the writer could not save still knows which note it came from, and a number that is not one is not kept", async () => {
  const moment = uuid(1, "9");
  const on = server({}, { daily_captures: [{ id: moment, user_id: PANIA.id, note: NOTE }] });
  let first = true;
  on.fail("stories", (ask) => ask.method === "POST" && first && !(first = false));
  const { result } = await loggedBy(() => send(on, { momentId: moment }));
  assert.equal(((mine(on)[0].metadata as Row).momentId), moment, JSON.stringify(result.body.code));
  const odd = server();
  const { body: said } = await send(odd, { momentId: "../../etc" });
  assert.equal("momentId" in (odd.tables.stories.find((one) => one.id === said.storyId)?.metadata as Row), false);
});

test("the moment is closed on the second try when the first one could not", async () => {
  const moment = uuid(1, "9");
  const on = server({}, { daily_captures: [{ id: moment, user_id: PANIA.id, note: NOTE }] });
  on.fail("daily_captures");
  assert.equal((await send(on, { momentId: moment })).status, 200);
  on.mend();
  assert.equal((await send(on, { momentId: moment })).body.already, true);
  assert.equal(on.tables.daily_captures[0].status, "story_ready");
});

test("who is next: the others in the note, then whoever has waited, and never somebody just written about", async () => {
  const story = (name: string, at: string, childId: string | null = null): Row => ({ user_id: PANIA.id, child_id: childId, child_name: name, story_text: "Before.", created_at: at });
  const on = server({}, { stories: [story("Hēmi", "2026-12-01T00:00:00Z", HEMI), story("Zoe", dbTime(Date.now() - 10 * 60_000))] });
  const { body: said } = await send(on, { observations: "Tama, Mia and Zoe built a hut out of the crates. Tama brought the cushions. Mia was in charge of the door. Zoe laughed and said banana." });
  assert.deepEqual(said.next, [{ kind: "in_note", name: "Mia", childId: null, ageGroup: null, hint: "" }, { kind: "waiting", name: "Hēmi", childId: HEMI, ageGroup: "4-5 years", hint: "4 weeks ago" }]);
});

test("a story is never lost over what stands around it", async () => {
  for (const [table, key, empty] of [["child_profiles", "next", []], ["family_shares", "page", null]] as const) {
    const on = server();
    on.fail(table);
    const { result, log } = await loggedBy(() => on.as(PANIA).post("/api/app/write", write, body()));
    assert.deepEqual([result.status, typeof result.body.storyId, result.body[key]], [200, "string", empty], table);
    assert.match(log, /App write/);
    assert.doesNotMatch(log, /Tama|sandpit|more sand/, "and our log has no child in it");
  }
});

test("when it happened is kept only when it can be true", async () => {
  for (const [observedAt, kept] of [["2026-12-20T00:00:00Z", "2026-12-20T00:00:00.000Z"], ["2027-01-20T00:00:00Z", null], ["2026-10-01T00:00:00Z", null], ["Tuesday", null], [undefined, null]] as const) assert.equal((await send(server(), { observedAt })).body.observedAt, kept, String(observedAt));
});
