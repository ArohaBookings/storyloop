import { loggedBy, person, setClock, startServer, uuid, type Row } from "./fixtures/app-server";
import assert from "node:assert/strict";
import test from "node:test";
import { POST as readNote } from "../app/api/app/note/read/route";
import { POST as changeRoute } from "../app/api/app/room/change/route";
import { POST as sortRoute } from "../app/api/app/room/sort/route";
import { readRoom, sortRoom } from "../lib/app/room";
import { run } from "../lib/app/run";
import { cutForSorter, doAgain, moveLine, noteFor, placeFromSorter, removeChild, renameChild, setTick, startRoom, writeExtra, type Room, type SorterAnswer } from "../lib/room-sort";
import { childrenInNote, namesTheChild, withoutSpeech } from "../lib/whole-room";
import { WRONG_CHILD_NOTES } from "./fixtures/wrong-child-notes";

/** What is in a note, and a whole room of children sorted from one. Made-up people only. */
setClock("2026-12-29T00:42:00Z");
const PANIA = person(1, "Pania");
const JOSH = person(2, "Josh");
const [MAIA, TAMA, JOSHS] = [1, 2, 9].map((n) => uuid(n, "c"));

const server = (over: Record<string, Row[]> = {}, profile: Row = {}) => startServer({
  people: [PANIA, JOSH],
  tables: {
    profiles: [{ id: PANIA.id, full_name: "Pania", plan: "educator", subscription_status: "active", ...profile }],
    child_profiles: [{ id: MAIA, user_id: PANIA.id, name: "Māia" }, { id: TAMA, user_id: PANIA.id, name: "Tama" }, { id: JOSHS, user_id: JOSH.id, name: "Zoe" }],
    ...over,
  },
});
type Server = ReturnType<typeof server>;

// ---- What is in this note. ----

const read = (on: Server, body: unknown) => on.as(PANIA).post("/api/app/note/read", readNote, body);
const HUT = "Mia, Tama and Zoe built a hut out of the crates. Mia was in charge of the door and said 'password please'. Tama brought the cushions. Zoe laughed and said banana. Ana was there too and watched.";

test("one child: the chip, with their saved name and profile", async () => {
  const note = "Maia at the sandpit. Filled the red bucket and tipped it down the slide, three times, laughing each time.";
  const { status, body } = await read(server(), { note: `  ${note}\n` });
  assert.equal(status, 200);
  assert.deepEqual(body, {
    childName: "Māia", childId: MAIA, children: [{ name: "Māia", childId: MAIA, known: true, did: true }], wholeRoom: false, offer: null, didYouMean: [], question: null,
    unclear: 0, missed: false, notEnglish: false, characters: note.length, words: 19, tooLong: false,
  });
});

test("a child called Kai is the child it is about, not whoever watched", async () => {
  const { body } = await read(server(), { note: "Kai stacked the blocks right up to his chin. Zoe watched." });
  assert.equal(body.childName, "Kai");
});

test("four children bring the offer to sort the whole room", async () => {
  const { body } = await read(server(), { note: HUT });
  assert.deepEqual([body.wholeRoom, body.offer, body.childName], [true, "You've named 4 children: Mia, Tama, Zoe and Ana.", "Mia"]);
  assert.deepEqual(body.children.map((child: Row) => [child.name, child.childId, child.known]), [["Mia", null, false], ["Tama", TAMA, true], ["Zoe", null, false], ["Ana", null, false]], "next door's Zoe is not hers");
});

test("a name that is nearly one of their children's is asked about, as the note has it, and only once", async () => {
  const { body } = await read(server(), { note: "Tana filled the red bucket. Maya helped, and Tana's brother held the hose. Then Tana went in." });
  assert.deepEqual(body.didYouMean, [{ heard: "Tana", name: "Tama" }, { heard: "Maya", name: "Māia" }]);
});

test("nobody is asked about a word that is not a name, a grown-up, somebody else's child, or a name that is right", async () => {
  const room = server({ child_profiles: [{ id: MAIA, user_id: PANIA.id, name: "Maia T" }, { id: TAMA, user_id: PANIA.id, name: "Toby" }, { user_id: PANIA.id, name: "Te Ao" }, { id: JOSHS, user_id: JOSH.id, name: "Zoe" }], stories: [{ user_id: PANIA.id, child_name: "Mila", story_text: "Mila dug." }] });
  for (const note of ["Made a tower. Took the red bucket. Told the others. Ten of them. The end.", "Māia and Toby dug a hole, and Mila watched.", "Zoey tipped the bucket."]) assert.deepEqual((await read(room, { note })).body.didYouMean, [], note);
  assert.deepEqual((await read(room, { note: "Tony held the ladder for them.", adults: ["Tony Rewi"] })).body.didYouMean, []);
  assert.deepEqual((await room.signedOut.post("/api/app/note/read", readNote, { note: "Tobi dug a hole." })).body.didYouMean, [], "with no account there are no children to mean");
});

test("the writer's question comes on the note screen, before the wait", async () => {
  const thin = await read(server(), { note: "Tama played outside." });
  assert.equal(thin.body.question.kind, "thin_observation");
  assert.ok(thin.body.question.reason && thin.body.question.questions.length >= 1);
  const hurt = await read(server(), { note: "Tama hit another boy with the spade by the fence and the other boy cried for a long time." });
  assert.equal(hurt.body.question.kind, "safety_review");
});

test("an empty note, and one just begun, are asked nothing", async () => {
  for (const note of ["", "  ", undefined, 7]) {
    const { status, body } = await read(server(), { note });
    assert.deepEqual([status, body.question, body.childName, body.wholeRoom, body.words], [200, null, null, false, 0], String(note));
  }
  assert.equal((await read(server(), { note: "Tam" })).body.question, null);
});

test("a word the photo lost, a gap in the recording, another language, and a note too long to be read whole", async () => {
  const marks = await read(server(), { note: "Tama [unclear] the red bucket and [Unclear] it down. [missed about 12 seconds here] Then he laughed." });
  assert.deepEqual([marks.body.unclear, marks.body.missed], [2, true]);
  assert.equal((await read(server(), { note: "小明在沙坑里装满了红色的桶，然后把它倒在滑梯上。" })).body.notEnglish, true);
  const line = "Tama filled the red bucket. ";
  const long = await read(server(), { note: line.repeat(108) });
  assert.deepEqual([long.body.characters, long.body.tooLong], [line.length * 108 - 1, true]);
  const huge = await read(server(), { note: `${line.repeat(1000)}Ruby waved.` });
  assert.deepEqual([huge.body.characters, huge.body.children.length], [28_011, 1], "it says how long it really is, and reads what a room can hold");
});

test("the adults are not children: the person writing, and the ones they name", async () => {
  const { body } = await read(server(), { note: "Pania and Losa read the bear book to Tama. Tama turned the pages and Losa did the voices.", adults: ["Losa"] });
  assert.deepEqual(body.children.map((child: Row) => child.name), ["Tama"]);
  assert.equal((await read(server(), { note: "Losa read the bear book out loud to everyone after lunch.", adults: ["Losa"] })).body.childName, null);
});

test("names made to be slow do not hold it up", { timeout: 8000 }, async () => {
  const { status } = await server().signedOut.post("/api/app/note/read", readNote, { note: HUT, adults: Array(12).fill("Aa ".repeat(300_000)) });
  assert.equal(status, 200);
});

test("it works with no account, and asks the database nothing", async () => {
  const on = server();
  const { status, body } = await on.signedOut.post("/api/app/note/read", readNote, { note: HUT });
  assert.deepEqual([status, body.childName, body.children.length], [200, "Mia", 4]);
  assert.deepEqual([on.asked.length, on.outside.length], [0, 0]);
});

test("a sign-in that has run out is refused, so the app can renew it, and never read as having no children", async () => {
  const on = server();
  const old = await on.signedOut.post("/api/app/note/read", readNote, { note: HUT }, { headers: { authorization: "Bearer a.b.c" } });
  assert.deepEqual([old.status, old.body.code], [401, "signed_out"]);
  on.fail("child_profiles");
  const { result, log } = await loggedBy(() => read(on, { note: HUT }));
  assert.deepEqual([result.status, result.body.code], [500, "failed"]);
  assert.doesNotMatch(log, /Mia|Tama|hut/);
});

// ---- The whole room: sorting. ----

type Split = (note: string, names: string[]) => Promise<SorterAnswer>;
const sentences = (text: string) => text.split(/\n+|(?<=[.!?"'])\s+/).map((one) => one.trim()).filter(Boolean);
/** A splitter that does its job: a sentence belongs to whoever it names. */
const fair: Split = async (note, names) => ({ source: "ai", shared: [], children: names.map((name) => ({ name, fragments: sentences(note).filter((line) => namesTheChild(line, name)) })) });
const sort = (on: Server, body: unknown, split: Split = fair, waitMs?: number) => on.as(PANIA).post("/api/app/room/sort", (request) => run("room sort", async (who) => sortRoom(who, await request.json(), { split: split as never, waitMs })), body);
const change = (on: Server, body: unknown) => on.as(PANIA).post("/api/app/room/change", changeRoute, body);

test("a hut and four children: each has their own lines, and nothing is written yet", async () => {
  const { status, body } = await sort(server(), { note: HUT });
  assert.equal(status, 200);
  assert.deepEqual(body.children.map((child: Row) => [child.name, child.childId, (child.lines as Row[]).length, child.enough, child.ticked]), [["Mia", null, 2, "ok", true], ["Tama", TAMA, 2, "ok", true], ["Zoe", null, 2, "ok", true], ["Ana", null, 1, "few", false]]);
  assert.deepEqual(body.children[0].lines[0].also, ["Tama", "Zoe"]);
  assert.equal(body.children[1].note, "Mia, Tama and Zoe built a hut out of the crates. Tama brought the cushions.");
  assert.deepEqual([body.source, body.questions, body.canWrite, body.answerFirst, body.writeLabel, body.allowanceLine], ["ai", [], true, null, "Write 3 stories", null], "a child who only watched is not written about unasked");
});

test("a child's spelling in the note is still found when the app sends the saved name", async () => {
  const { body } = await sort(server(), { note: "Maia held the rope and turned it slowly. Tama jumped it six times and counted.", children: [{ name: "Māia", childId: MAIA }, { name: "Tama", childId: TAMA }] });
  assert.deepEqual(body.children.map((child: Row) => [child.name, child.childId, child.note]), [["Māia", MAIA, "Maia held the rope and turned it slowly."], ["Tama", TAMA, "Tama jumped it six times and counted."]]);
});

test("a line that names nobody is asked about, and holds the writing up", async () => {
  const { body } = await sort(server({}, { plan: "free", subscription_status: "free" }), { note: "Mia and Tama built a hut out of the crates. Mia was in charge of the door and said 'password please'. Tama brought all of the cushions over. She made everyone say it twice." });
  assert.deepEqual(body.questions.map((one: Row) => [one.text, one.before, (one.couldBe as string[]).length]), [["She made everyone say it twice.", "Tama brought all of the cushions over.", 2]]);
  assert.deepEqual(body.everyone.map((one: Row) => one.text), ["Mia and Tama built a hut out of the crates."]);
  assert.deepEqual([body.canWrite, body.answerFirst, body.writeLabel, body.allowanceLine], [false, "1 line to answer first.", "Write 2 stories", "This uses 2 of the 3 free stories you have left this month."]);
  assert.ok(body.children.every((child: Row) => !(child.note as string).includes("say it twice")), "and it is in nobody's story until then");
});

test("THE GATE: 120 notes through the route, whatever the splitter says, and every child has exactly the website's lines", async () => {
  const on = server();
  const splitters: Split[] = [fair,
    async (note, names) => ({ source: "ai", shared: [], children: names.map((name, index) => ({ name, fragments: sentences(note).filter((line, at) => !namesTheChild(withoutSpeech(line), name) && at % names.length === index) })) }),
    async (note, names) => ({ source: "ai", shared: [], children: names.map((name) => ({ name, fragments: sentences(note) })) }),
  ];
  for (const split of splitters) for (const [index, sample] of WRONG_CHILD_NOTES.entries()) {
    if (index % 20 === 0) setClock(new Date(Date.now() + 3_600_000).toISOString()); // 30 an hour is a real limit
    const children = sample.kids.map((name) => ({ name, childId: null }));
    const spelt = childrenInNote(sample.note, { known: children });
    let room = startRoom(sample.note, children.map((child) => ({ ...child, written: spelt.find((one) => one.name === child.name)?.written })));
    for (const cut of cutForSorter(room)) room = placeFromSorter(room, cut, cut.local ? null : await split(cut.text, cut.names));
    const { body } = await sort(on, { note: sample.note, children }, split);
    assert.deepEqual(body.children.map((child: Row) => [child.name, child.note]), room.children.map((child) => [child.name, noteFor(room, child.key)]), String(sample.id));
    assert.deepEqual(readRoom(body.room)?.room, room, "and the room comes back from a phone exactly as it went");
  }
  setClock("2026-12-29T00:42:00Z");
});

test("a splitter that is late or down: sorted by name, and it says so", async () => {
  const { result: down } = await loggedBy(() => sort(server(), { note: HUT }, () => Promise.reject(new Error("down"))));
  assert.deepEqual([down.status, down.body.source, down.body.children.length], [200, "rules", 4]);
  const late = await sort(server(), { note: HUT }, () => new Promise(() => {}), 5);
  assert.deepEqual([late.status, late.body.source, late.body.children.length], [200, "rules", 4]);
  const byRule = await sort(server(), { note: HUT }, async (note, names) => ({ ...(await fair(note, names)), source: "rules" }));
  assert.equal(byRule.body.source, "rules");
  assert.equal((await change(server(), { room: late.body.room, changes: [] })).body.source, "rules", "and still says so after a change");
});

test("a long week goes to the splitter three pieces at a time, and each piece counts once", async () => {
  const on = server();
  const day = (name: string) => `${name} dug a long channel from the tap to the big hole and shouted when the water came. `.repeat(12);
  const note = ["Mia", "Tama", "Zoe", "Ruby", "Theo", "Isla", "Noah", "Ana"].map((name, at, all) => `${day(name)}${all[(at + 1) % all.length]} helped ${name}.`).join("\n\n");
  let now = 0; let most = 0; let calls = 0;
  const { body } = await sort(on, { note }, async (text, names) => { calls += 1; now += 1; most = Math.max(most, now); await new Promise((done) => setImmediate(done)); now -= 1; return fair(text, names); });
  assert.ok(calls >= 4, String(calls));
  assert.equal(most, 3);
  assert.equal(body.source, "ai");
  for (let used = calls; used < 30; used += 1) assert.equal((await sort(on, { note: HUT })).status, 200);
  assert.equal((await sort(on, { note: HUT })).status, 429, "each piece counted once, as it does on the website");
  assert.equal((await change(on, { room: body.room, changes: [] })).status, 200, "and a change asks no model, so it counts for nothing");
});

test("too many sorts in an hour, counted with the website's own", async () => {
  const on = server();
  for (let n = 0; n < 30; n += 1) assert.equal((await sort(on, { note: HUT })).status, 200);
  const { status, body } = await sort(on, { note: HUT });
  assert.deepEqual([status, body], [429, { error: "That is a lot of group notes in an hour. Try again shortly.", code: "rate_limited" }]);
});

test("what cannot be sorted is refused before anything is asked of a model", async () => {
  const none: Split = async () => { throw new Error("asked"); };
  for (const [body, code] of [
    [{ note: "Mia and Tama." }, "too_short"], [{}, "too_short"], [null, "too_short"],
    [{ note: `${HUT} `.repeat(150) }, "too_long"], [{ note: "It rained all day and we stayed inside with the blocks and books." }, "no_children"],
    [{ note: `${HUT} [unclear] then it fell.` }, "unclear"], [{ note: `${HUT} [missed about 8 seconds here]` }, "unclear"],
  ] as const) {
    const { status, body: said } = await sort(server(), body, none);
    assert.deepEqual([status, said.code], [400, code], JSON.stringify(body)?.slice(0, 60));
    assert.ok(said.error.length > 10 && !/[–—]/.test(said.error));
  }
});

test("one go holds a page of notes and a whole class, and says so past that", async () => {
  const letters = await sort(server(), { note: `Mia and Tama dug.\n${"a\n".repeat(2600)}` });
  assert.deepEqual([letters.status, letters.body.code], [400, "too_long"]);
  const names = "Mia Tama Zoe Ruby Theo Isla Noah Ana Leo Max Ella Jack Lucy Finn Sam Ben Amy Kate Tom Eva Nina Hugo Ivy Ada".split(" ");
  const on = server();
  const { room } = (await sort(on, { note: names.map((name) => `${name} dug a long channel to the big hole.`).join("\n"), children: names.map((name) => ({ name, childId: null })) })).body;
  assert.equal(room.children.length, 24);
  const { status, body } = await change(on, { room, changes: [{ kind: "add", name: "Losa", childId: null }] });
  assert.deepEqual([status, body.code, body.error], [400, "too_many", "One go can hold 24 children. Write these, then do the rest."]);
});

test("sorted again after they add to their notes, what they already answered stays answered", async () => {
  const on = server();
  const note = "Mia was in charge of the door and said 'password please'. Tama brought all of the cushions over. She made everyone say it twice.";
  const first = (await sort(on, { note })).body;
  const [question] = first.questions;
  const answered = (await change(on, { room: first.room, changes: [{ kind: "move", id: question.id, to: ["c0"] }, { kind: "extra", key: "c1", extra: "Tama put them back too." }] })).body;
  const again = (await sort(on, { note: `${note} Zoe painted a big blue boat with a flag on it.`, room: answered.room })).body;
  assert.deepEqual(again.questions, []);
  assert.match(again.children[0].note, /She made everyone say it twice\./);
  assert.equal(again.children[1].extra, "Tama put them back too.");
  assert.equal(again.children.length, 3);
});

// ---- The whole room: changing. ----

test("every change an educator can make, one after another", async () => {
  const on = server();
  const { room } = (await sort(on, { note: "Mia was in charge of the door and said 'password please'. Tama brought all of the cushions over. She made everyone say it twice. Ana was there." })).body;
  const [open] = (room as Room).lines.filter((line) => !line.to.length);
  const after = async (...changes: unknown[]) => { const { status, body } = await change(on, { room, changes }); assert.equal(status, 200, JSON.stringify(body)); return body; };

  const named = await after({ kind: "move", id: open.id, to: ["c0"] });
  assert.deepEqual([named.questions.length, named.canWrite], [0, true]);
  assert.match(named.children[0].note, /say it twice/);
  assert.equal((await after({ kind: "move", id: open.id, to: "everyone" })).everyone.length, 1);
  assert.equal((await after({ kind: "move", id: open.id, to: "out" })).leftOut.length, 1);
  assert.deepEqual((await after({ kind: "leaveOutQuestions" })).questions, []);

  const ana = named.children.find((child: Row) => child.name === "Ana");
  assert.deepEqual([ana.enough, ana.ticked, ana.tooLittle], ["few", false, "Only a few words about Ana. Add one more thing they did, or leave it for next time."]);
  const more = (await after({ kind: "extra", key: ana.key, extra: "Ana lined the crates up in a row and counted them out loud to me." })).children.find((child: Row) => child.name === "Ana");
  assert.deepEqual([more.enough, more.ticked, more.tooLittle], ["ok", true, null]);

  assert.equal((await after({ kind: "tick", key: "c0", tick: false })).children[0].ticked, false);
  const renamed = (await after({ kind: "rename", key: "c0", name: "Mīa", childId: null })).children[0];
  assert.deepEqual([renamed.name, renamed.lines[0].text], ["Mīa", "Mia was in charge of the door and said 'password please'."]);
  assert.deepEqual((await after({ kind: "add", name: "Zoe", childId: null })).children.map((child: Row) => child.name), ["Mia", "Tama", "Ana", "Zoe"]);
  assert.deepEqual((await after({ kind: "remove", key: "c1" })).children.map((child: Row) => child.name), ["Mia", "Ana"]);
});

test("the button writes only as many as the month has left, and says whose notes are kept", async () => {
  const { body } = await sort(server({}, { plan: "free", subscription_status: "free", stories_this_month: 2 }), { note: HUT });
  assert.deepEqual([body.writeLabel, body.canWrite, body.allowanceLine], ["Write 1 story", true, "You have 1 free story left this month, so Mia now. Tama and Zoe's notes will be kept."]);
  const none = await sort(server({}, { plan: "free", subscription_status: "free", stories_this_month: 3 }), { note: HUT });
  assert.equal(none.body.canWrite, false);
});

test("a room that was tampered with is refused, whatever was done to it", async () => {
  const on = server();
  const good = (await sort(on, { note: HUT })).body.room as Room;
  const bad: Array<[string, (room: any) => void]> = [
    ["a line for a child who is not there", (room) => { room.lines[0].to = ["c9"]; }], ["the same line twice", (room) => { room.lines.push({ ...room.lines[0] }); }], ["the same child twice", (room) => { room.children.push({ ...room.children[0] }); }],
    ["a key we do not know", (room) => { room.lines[0].html = "<b>"; }], ["a child key we do not know", (room) => { room.children[0].userId = JOSH.id; }], ["a line that is not words", (room) => { room.lines[0].text = { a: 1 }; }],
    ["an id of another shape", (room) => { room.lines[0].id = "../x"; }], ["a profile that is not an id", (room) => { room.children[0].childId = "mia"; }], ["too many children", (room) => { for (let n = 10; n < 40; n += 1) room.children.push({ ...room.children[0], key: `c${n}`, name: `Child ${n}` }); }],
    ["too many words", (room) => { room.lines[0].text = "a".repeat(80_000); }], ["no lines", (room) => { delete room.lines; }], ["a change we do not know", (room) => { room.changes.push({ kind: "drop" }); }],
  ];
  for (const [what, spoil] of bad) {
    const room = JSON.parse(JSON.stringify(good));
    spoil(room);
    const { status, body } = await change(on, { room, changes: [] });
    assert.deepEqual([what, status, body.code], [what, 400, "invalid"]);
  }
  for (const changes of [[{ kind: "move", id: "l99", to: "out" }], [{ kind: "move", id: "l0", to: ["c9"] }], [{ kind: "move", id: "l0", to: "nobody" }], [{ kind: "tick", key: "c0" }], [{ kind: "tick", key: "c9", tick: true }], [{ kind: "rename", key: "c0", name: " " }], [{ kind: "add", name: "" }], [{ kind: "nonsense" }], [null], "all", Array(300).fill({ kind: "leaveOutQuestions" })]) {
    const { status, body } = await change(on, { room: good, changes });
    assert.deepEqual([status, body.code], [400, "invalid"], JSON.stringify(changes).slice(0, 80));
  }
  assert.equal((await change(on, null)).status, 400);
});

test("a real room is never refused, however much it has been changed", () => {
  for (const sample of WRONG_CHILD_NOTES) {
    let room = startRoom(sample.note, sample.kids.map((name) => ({ name, childId: null })));
    for (const cut of cutForSorter(room)) room = placeFromSorter(room, cut, null);
    room = writeExtra(setTick(room, "c0", false), "c1", `More about ${sample.kids[1]}.`);
    room = moveLine(room, room.lines[0].id, { to: "everyone" });
    room = renameChild(removeChild(room, "c0"), "c1", { name: "Hēmi", childId: TAMA });
    assert.deepEqual(readRoom(JSON.parse(JSON.stringify(room)))?.room, JSON.parse(JSON.stringify(room)), String(sample.id));
    assert.ok(doAgain(room, room.changes));
  }
});

test("both need a sign-in, and no name or note is ever in our log", async () => {
  const on = server();
  for (const route of [sortRoute, changeRoute]) assert.equal((await on.signedOut.post("/api/app/room/sort", route, { note: HUT })).body.code, "signed_out");
  const { log } = await loggedBy(() => sort(on, { note: HUT }, () => Promise.reject(new Error("the splitter is down"))));
  assert.doesNotMatch(log, /Mia|Tama|Zoe|crates/);
  assert.equal(on.outside.length, 0);
});
