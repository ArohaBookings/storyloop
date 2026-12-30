import { loggedBy, person, setClock, startServer, uuid, type Row } from "./fixtures/app-server";
import { pretendOpenAI } from "./fixtures/pretend-openai";
import assert from "node:assert/strict";
import test from "node:test";
import { POST as firstStory } from "../app/api/app/first-story/route";
import { POST as firstStatement } from "../app/api/app/first-story/statement/route";
import { POST as website } from "../app/api/statement-from-notes/route";
import { FIRST } from "../lib/app/first-gate";
import { issuePass, solvePass } from "../lib/auth/human-pass";

/** One statement or summary before there is an account, by the same door as the first stories. Made-up people only. */
process.env.STORYLOOP_OFFLINE_WRITER = "1";
for (const name of ["error", "warn", "log", "info"] as const) console[name] = () => {};
setClock("2026-12-29T00:42:00Z");
const PANIA = person(1, "Pania");
const PHONE = uuid(1, "1");
const NOTES = "Tama built a road in the sandpit with Mia and told her where the trucks go.\n\nHe counted seven pegs and said \"I can do my own zip now\". On Friday he showed the new boy where the bags hang.";

type Server = ReturnType<typeof startServer>;
const pass = () => { const { pass: humanPass } = issuePass(); return { humanPass, humanProof: solvePass(humanPass) }; };
const ask = (on: Server, more: Row = {}, address = "203.0.113.7") => on.signedOut.post("/api/app/first-story/statement", firstStatement, { notes: NOTES, framework: "TW", mode: "transition", childName: "Tama", installId: PHONE, ...more }, { headers: { "x-forwarded-for": address } });

test("a whole statement in the shape the signed-in one has, and nothing about it is kept", async () => {
  const on = startServer();
  const { status, body } = await ask(on, pass());
  assert.equal(status, 200, JSON.stringify(body));
  assert.deepEqual(Object.keys(body).sort(), ["draft", "left", "paid"]);
  assert.deepEqual([body.paid, body.left, body.draft.framework, body.draft.mode, body.draft.childName, body.draft.outcomes.length], [false, 0, "TW", "transition", "Tama", 5]);
  assert.ok(body.draft.outcomes.some((one: Row) => one.seen));
  assert.equal(on.tables.stories.length, 0);
  assert.doesNotMatch(JSON.stringify([on.uses, on.tables.page_events]), /Tama|sandpit|zip/, "only that a phone used its one");
});

test("the writer is asked exactly as the website asks it for somebody signed in, in all four curriculums and both kinds", async () => {
  const outcomes = Array.from({ length: 5 }, (_, i) => ({ outcome: `${i}`, seen: "Tama built a road in the sandpit with Mia.", strategy: "Ask him to show you a road.", gap: "" }));
  const openAI = await pretendOpenAI(() => ({ json: { choices: [{ message: { content: JSON.stringify({ outcomes, checks: ["Check the day."] }) } }] } }));
  delete process.env.STORYLOOP_OFFLINE_WRITER;
  try {
    for (const framework of ["TW", "EYLF", "VEYLDF", "QKLG"]) for (const mode of ["transition", "summary"]) for (const childName of ["Tama", "Tama Rewi (4)", ""]) {
      const on = startServer({ people: [PANIA], tables: { profiles: [{ id: PANIA.id, email: PANIA.email, plan: "educator", subscription_status: "active" }] } });
      const signedIn = await on.as(PANIA).post("/api/statement-from-notes", website, { notes: `  ${NOTES} `, framework, mode, childName });
      const theirs = openAI.asked.splice(0);
      const ours = await ask(on, { ...pass(), notes: `  ${NOTES} `, framework, mode, childName });
      assert.deepEqual([signedIn.status, ours.status], [200, 200], JSON.stringify(ours.body));
      assert.ok(theirs.length >= 1);
      assert.deepEqual(openAI.asked.splice(0), theirs, `${framework} ${mode} ${childName}`);
      assert.deepEqual(ours.body.draft, signedIn.body.draft);
    }
  } finally {
    process.env.STORYLOOP_OFFLINE_WRITER = "1";
    openAI.close();
  }
});

test("one for each phone, beside its three stories, with one quiet check for all of them", async () => {
  const on = startServer();
  assert.equal((await ask(on, pass())).status, 200);
  const again = await ask(on, { mode: "summary" });
  assert.deepEqual([again.status, again.body], [429, { error: "That was your free statement before signing in. A free account has 3 a month.", code: "first_used" }]);
  const story = await on.signedOut.post("/api/app/first-story", firstStory, { observations: "Tama at the sandpit. He filled the red bucket with the scoop, tipped it out and did it again and again.", location: "NZ", installId: PHONE });
  assert.deepEqual([story.status, story.body.left], [200, 2], "the stories are still theirs, and it is the same phone that has shown it is a person");
  assert.equal((await ask(on, { installId: uuid(2, "1") })).body.code, "human_check", "another phone has not");
  assert.equal((await ask(on, { installId: uuid(2, "1"), ...pass() })).status, 200);
});

test("the answer was lost on the way: the same notes may be written once more, and only once", async () => {
  const on = startServer();
  await ask(on, pass());
  const once = await ask(on);
  assert.deepEqual([once.status, once.body.left], [200, 0]);
  assert.equal((await ask(on)).body.code, "first_used");
});

test("two taps at once cannot both have the one", async () => {
  const on = startServer();
  const got = await Promise.all([ask(on, pass()), ask(on, { ...pass(), notes: `${NOTES} He also swept the mat.` })]);
  assert.deepEqual(got.map((one) => one.status).sort(), [200, 429]);
});

test("the writer is down: the phone keeps its statement, and the reason is in our log without a word of the notes", async () => {
  const openAI = await pretendOpenAI(() => ({ status: 500, json: { error: { message: "The server had an error" } } }));
  delete process.env.STORYLOOP_OFFLINE_WRITER;
  const on = startServer();
  try {
    const { result, log } = await loggedBy(() => ask(on, pass()));
    assert.deepEqual([result.status, result.body], [503, { error: "The writer could not finish this one. Your free statement is still yours. Try again in a minute.", code: "unavailable" }]);
    assert.doesNotMatch(log, /Tama|sandpit|zip/);
  } finally {
    openAI.close();
    process.env.STORYLOOP_OFFLINE_WRITER = "1";
  }
  assert.equal((await ask(on)).status, 200);
});

test("too little to go on, or not one of the four curriculums, is refused before anything is counted", async () => {
  const on = startServer();
  const say = async (more: Row) => { const { status, body } = await ask(on, { ...pass(), ...more }); return [status, body.code]; };
  assert.deepEqual(await say({ notes: "Tama played outside." }), [400, "too_short"]);
  for (const more of [{ framework: "NZ" }, { framework: undefined }, { mode: "report" }, { installId: "my phone" }, { installId: undefined }]) assert.deepEqual(await say(more), [400, "invalid"], JSON.stringify(more));
  for (const more of [{ notes: 7 }, { notes: null }]) assert.deepEqual(await say(more), [400, "too_short"]);
  assert.deepEqual([on.uses.length, on.asked.length], [0, 0]);
});

test("a very busy hour at one address, and a very busy day for everyone, are said plainly and cost no phone its statement", async () => {
  const on = startServer();
  let last = { status: 200, body: {} as Row };
  let written = 0;
  for (let n = 100; n < 100 + FIRST.statement.anHour + 1; n += 1) { last = await ask(on, { ...pass(), installId: uuid(n, "1") }); written += Number(last.status === 200); }
  assert.equal(written, FIRST.statement.anHour);
  assert.deepEqual([last.status, last.body], [429, { error: "It is busy just now. A free account can write this one straight away.", code: "busy" }]);
  assert.equal((await ask(on, { ...pass(), installId: uuid(100 + FIRST.statement.anHour, "1") }, "198.51.100.4")).status, 200, "from somewhere else it still has its one");
});
