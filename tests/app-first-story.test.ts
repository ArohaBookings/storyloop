import { loggedBy, person, setClock, startServer, uuid, type Row } from "./fixtures/app-server";
import { pretendOpenAI } from "./fixtures/pretend-openai";
import assert from "node:assert/strict";
import test from "node:test";
import { POST as photoRoute } from "../app/api/app/first-story/photo/route";
import { POST as firstStory } from "../app/api/app/first-story/route";
import { POST as voiceRoute } from "../app/api/app/first-story/voice/route";
import { POST as generate } from "../app/api/generate/route";
import { POST as transcribe } from "../app/api/transcribe/route";
import { FIRST } from "../lib/app/first-gate";
import { firstPhoto } from "../lib/app/first-words";
import { runOpen } from "../lib/app/run";
import { issuePass, solvePass } from "../lib/auth/human-pass";
import { DEMO_EXAMPLES } from "../lib/demo-examples";
import { REAL_EXAMPLES } from "../lib/real-examples";

/** One story before there is an account: counted by phone, with a quiet human check. Made-up people only. */
process.env.STORYLOOP_OFFLINE_WRITER = "1";
for (const name of ["error", "warn", "log", "info"] as const) console[name] = () => {};
const NOW = "2026-12-29T00:42:00Z";
setClock(NOW);
const NOTE = "Tama at the sandpit. He filled the red bucket with the scoop, tipped it out and did it again and again. He said \"more sand\" when it was empty and carried it to the water trough.";
const PHONE = uuid(1, "1");

type Server = ReturnType<typeof startServer>;
/** What the phone does quietly before its first story: gets a pass, and finds its number. */
const pass = () => { const { pass: humanPass } = issuePass(); return { humanPass, humanProof: solvePass(humanPass) }; };
const body = (more: Row = {}): Row => ({ observations: NOTE, location: "NZ", installId: PHONE, ...more });
const from = (address: string) => ({ headers: { "x-forwarded-for": address } });
const ask = (on: Server, more: Row = {}, address = "203.0.113.7") => on.signedOut.post("/api/app/first-story", firstStory, body(more), from(address));
const counts = (on: Server) => on.uses.map((use) => use.scope).sort();

test("one story, whole, with the page the app draws, and nothing about it is kept", async () => {
  const on = startServer();
  const { status, body: said } = await ask(on, pass());
  assert.equal(status, 200, JSON.stringify(said));
  assert.deepEqual([said.childName, said.framework, said.left, said.basicDraft], ["Tama", "NZ", 2, true]);
  assert.ok(said.story.length > 200);
  const { page } = said;
  assert.deepEqual([page.story.id, page.story.createdAt, page.story.editedAt, page.story.text, page.story.note, page.story.childName, page.story.frameworkName], [null, new Date().toISOString(), null, said.story, NOTE, "Tama", "Te Whāriki"]);
  assert.deepEqual([page.family, page.leader, page.centreReview, page.wallCard, page.quality, page.loopSteps, page.layouts], [{ shared: false, openLinks: 0, replies: 0, unseenReplies: 0 }, { state: "none" }, null, null, null, 0, []]);
  assert.ok(Object.values(page.access).every((one) => one === false));
  assert.equal(page.story.blocks[0].kind, "title");
  assert.equal(on.tables.stories.length, 0);
  assert.doesNotMatch(JSON.stringify([on.uses, on.tables.page_events]), /Tama|sandpit/, "only that a phone used its one");
});

test("New Zealand, Australia, England and Ireland each get their own curriculum, and it is never guessed", async () => {
  for (const [location, name] of [["NZ", "Te Whāriki"], ["AU", "EYLF"], ["UK", "EYFS"], ["IE", "Aistear"]]) {
    const { body: said } = await ask(startServer(), { ...pass(), location });
    assert.deepEqual([said.framework, said.page.story.frameworkName], [location, name]);
  }
  for (const location of [undefined, "", "US", "nz"]) {
    const { status, body: said } = await ask(startServer(), { ...pass(), location });
    assert.deepEqual([status, said.code], [400, "invalid"], String(location));
  }
});

test("a question comes first, needs no pass, and counts for nothing", async () => {
  const on = startServer();
  const { status, body: said } = await ask(on, { observations: "Tama played." });
  assert.equal(status, 200);
  assert.deepEqual([said.needsClarification, said.clarificationKind, said.framework, said.clarificationQuestions.length > 0], [true, "thin_observation", "NZ", true]);
  assert.deepEqual([on.uses.length, on.asked.length], [0, 0]);
  for (const more of [{ clarificationAnswers: ["He filled the red bucket at the sandpit and tipped it out."] }, { proceedWithoutClarification: true }]) assert.ok((await ask(startServer(), { observations: "Tama played.", ...more, ...pass() })).body.story);
});

test("with no pass, a used one, an old one or a made-up one, the app is told to get another", async () => {
  const used = pass();
  const on = startServer();
  assert.equal((await ask(on, used)).status, 200);
  const old = pass();
  for (const [what, given] of [["none", {}], ["used", used], ["made up", { humanPass: "1798504951204.c2FtcGxl.bm90LXJlYWw", humanProof: "1" }], ["no number", { humanPass: pass().humanPass, humanProof: "x" }]] as const) {
    const { status, body: said } = await ask(on, { ...given, installId: uuid(50, "1") });
    assert.deepEqual([what, status, said.code], [what, 400, "human_check"]);
  }
  setClock("2026-12-29T03:42:00Z");
  assert.equal((await ask(on, { ...old, installId: uuid(51, "1") })).body.code, "human_check", "two hours is as long as one lasts");
  setClock(NOW);
  assert.equal(on.uses.filter((use) => use.scope === "app-first-story").length, 1);
});

/** Uses up this phone's free stories but for `leave` of them. */
const useUp = async (on: Server, leave = 0) => { for (let n = leave; n < 3; n += 1) assert.equal((await ask(on, { ...pass(), observations: `Number ${n}. ${NOTE}` })).status, 200); };

test("three for each phone, for a year, whatever address they come from, and it says how many are left", async () => {
  const on = startServer();
  const left = [];
  for (let n = 1; n <= 3; n += 1) left.push((await ask(on, { ...pass(), observations: `Day ${n}. ${NOTE}` }, `203.0.113.${n}`)).body.left);
  assert.deepEqual(left, [2, 1, 0]);
  const fourth = await ask(on, { ...pass(), observations: `Later. ${NOTE}` }, "203.0.113.2");
  assert.deepEqual([fourth.status, fourth.body], [429, { error: "Those were your 3 free stories on this phone. Make a free account to keep them and write more.", code: "first_used" }]);
  setClock("2027-12-28T00:42:00Z");
  assert.equal((await ask(on, { ...pass(), observations: `Later. ${NOTE}` })).status, 429);
  setClock(NOW);
  // A whole centre on one wifi: each phone still has its own.
  for (let phone = 2; phone <= 12; phone += 1) assert.equal((await ask(on, { ...pass(), installId: uuid(phone, "1") }, "203.0.113.1")).status, 200, String(phone));
});

test("the answer was lost on the way: the same phone and the same note may have it once more, and only once", async () => {
  const on = startServer();
  assert.equal((await ask(on, pass())).body.left, 2);
  const again = await ask(on);
  assert.deepEqual([again.status, again.body.left], [200, 2], "it costs them nothing, and no second pass is needed that day");
  assert.equal((await ask(on)).body.left, 1, "after that the same words are a story like any other");
  await ask(on, { observations: `Later. ${NOTE}` });
  assert.equal((await ask(on, { observations: `Later. ${NOTE}` })).status, 200, "and the last one may be sent again too");
  assert.equal((await ask(on, { observations: `Later. ${NOTE}` })).body.code, "first_used");
});

test("two taps at once cannot both have it", async () => {
  const on = startServer();
  await useUp(on, 1);
  const answers = await Promise.all([ask(on, pass()), ask(on, { ...pass(), observations: `Later. ${NOTE}` })]);
  assert.deepEqual(answers.map((one) => one.status).sort(), [200, 429]);
  // Two at once for the one "once more": one of them.
  const other = startServer();
  await ask(other, pass());
  assert.deepEqual((await Promise.all([ask(other), ask(other)])).map((one) => one.status).sort(), [200, 429]);
});

test("a very busy hour at one address, and a very busy day for everyone, are said plainly and cost no phone its story", async () => {
  const on = startServer();
  for (let phone = 1; phone <= 20; phone += 1) assert.equal((await ask(on, { ...pass(), installId: uuid(phone, "1") })).status, 200);
  const busy = await ask(on, { ...pass(), installId: uuid(21, "1") });
  assert.deepEqual([busy.status, busy.body], [429, { error: "It is busy just now. A free account can write this one straight away.", code: "busy" }]);
  assert.equal(on.uses.filter((use) => use.scope === "app-first-story").length, 20);
  assert.equal((await ask(on, { installId: uuid(21, "1") }, "198.51.100.9")).status, 200, "from another address, with the pass they already gave");
});

test("the writer is down: the phone keeps its story, and is shown a real one of ours that says it is an example", async () => {
  delete process.env.STORYLOOP_OFFLINE_WRITER;
  const on = startServer();
  try {
    for (const [location, framework, note] of [["NZ", "NZ", DEMO_EXAMPLES.NZ.note], ["AU", "AU", REAL_EXAMPLES.find((one) => one.slug === "one-feeding-au")?.note], ["UK", "UK", DEMO_EXAMPLES.UK.note], ["IE", "IE", DEMO_EXAMPLES.IE.note]]) {
      const { status, body: said } = await ask(on, { ...pass(), location });
      assert.deepEqual([status, said.code, said.story, said.page], [503, "unavailable", undefined, undefined], "never where a story of theirs would be");
      assert.deepEqual([said.example.label, said.example.framework, said.example.note], ["An example we wrote earlier. Not your note.", framework, note]);
      assert.equal(said.example.blocks[0].kind, "title");
      assert.ok(said.example.text.includes(said.example.title));
    }
  } finally {
    process.env.STORYLOOP_OFFLINE_WRITER = "1";
  }
  assert.deepEqual([...new Set(counts(on))], ["app-first-pass", "app-first-story-all", "app-first-story-from"], "nothing of the phone's is used up; the day's count is another matter, below");
  assert.deepEqual(on.tables.page_events.map((one) => [one.event_type, one.path, (one.metadata as Row).reason]), Array(4).fill(["story_failed", "/api/app/first-story", "no_key"]), "and the owner's page says why");
  assert.equal((await ask(on)).status, 200);
});

test("when the count cannot be read nothing is spent: it is busy, and the phone keeps its stories", async () => {
  const on = startServer();
  for (const name of ["take_allowance", "count_allowance", "give_back_allowance"]) on.fail(`rpc/${name}`);
  const { result: said, log } = await loggedBy(() => ask(on, pass()));
  assert.deepEqual([said.status, said.body], [429, { error: "It is busy just now. A free account can write this one straight away.", code: "busy" }]);
  assert.match(log, /count could not be read/);
  assert.deepEqual([on.outside, on.tables.page_events], [[], []], "no writer was asked");
  on.mend();
  assert.equal((await ask(on, pass())).body.left, 2);
});

test("too few words, or a phone with no number of its own, is refused before anything is counted", async () => {
  const on = startServer();
  for (const [more, code] of [[{ observations: "Tam" }, "too_short"], [{ observations: 7 }, "too_short"], [{ installId: "x" }, "invalid"], [{ installId: undefined }, "invalid"]] as const) {
    const { status, body: said } = await ask(on, { ...pass(), ...more });
    assert.deepEqual([status, said.code], [400, code]);
  }
  assert.equal(on.uses.length, 0);
});

test("a note a stranger made to be slow is answered straight away, before any limit has had to stop it", { timeout: 8000 }, async () => {
  const { status, body: said } = await ask(startServer(), { observations: "Aaa Bbb ".repeat(60_000) });
  assert.deepEqual([status, said.needsClarification === true || said.code === "human_check"], [said.needsClarification ? 200 : 400, true]);
});

test("another website cannot spend it with its visitors' browsers", async () => {
  const on = startServer();
  const elsewhere = { headers: { "sec-fetch-site": "cross-site" } };
  const never: Reader = async () => { throw new Error("read"); };
  for (const answer of [
    await on.signedOut.post("/api/app/first-story", firstStory, body(pass()), elsewhere),
    await on.signedOut.post("/api/app/first-story/voice", voiceRoute, undefined, { form: formOf({ file: recording(), framework: "NZ", installId: PHONE, ...pass() }), ...elsewhere }),
    await on.signedOut.post("/api/app/first-story/photo", (request) => runOpen("first photo", () => firstPhoto(request, never)), undefined, { form: formOf({ file: picture(), installId: PHONE, ...pass() }), ...elsewhere }),
  ]) assert.deepEqual([answer.status, answer.body], [403, { error: "Not allowed.", code: "not_allowed" }]);
  assert.deepEqual([on.uses.length, on.asked.length], [0, 0], "and it is stopped before anything is counted");
});

test("a very long name is cut before it reaches the writer", async () => {
  const { body: said } = await ask(startServer(), { ...pass(), childName: "Tama ".repeat(5000) });
  assert.ok(said.childName.length <= 60);
});

// ---- The same writer, asked the same way as the website's own demo. ----

/** What a writer answers, near enough for every check it goes through. */
const DRAFT = { storyTitle: "More sand", story: DEMO_EXAMPLES.NZ.story, outcomes: ["Mana aotūroa | Exploration"], curriculumLinks: ["Mana aotūroa | Exploration: Tama scooped and poured."], learningSummary: "Tama filled and tipped.", childVoice: "Tama said \"more sand\".", learningDispositions: ["Curiosity"], nextSteps: ["Keep scoops at the sandpit."], childAge: "Not stated", childNameUsed: "Tama" };

test("the writer is asked for a first story exactly as the website's demo asks it, in all four curriculums", async () => {
  const openAI = await pretendOpenAI(() => ({ json: { choices: [{ message: { content: JSON.stringify(DRAFT) } }] } }));
  delete process.env.STORYLOOP_OFFLINE_WRITER;
  try {
    for (const location of ["NZ", "AU", "UK", "IE"]) for (const more of [{}, { childName: "Tama", ageGroup: "3-4 years", inputMethod: "voice" }, { observations: "Tama played.", clarificationAnswers: ["He filled the red bucket.", "At the sandpit."] }]) {
      const on = startServer();
      const demo = await on.signedOut.post("/api/generate", generate, { ...body(more), location, demo: true });
      const theirs = openAI.asked.splice(0);
      const ours = await ask(on, { ...pass(), ...more, location });
      assert.deepEqual([demo.status, ours.status], [200, 200], JSON.stringify(ours.body).slice(0, 300));
      assert.ok(theirs.length >= 1);
      assert.deepEqual(openAI.asked.splice(0), theirs, `${location} ${JSON.stringify(more)}`);
      assert.deepEqual(Object.fromEntries(Object.keys(demo.body).map((key) => [key, ours.body[key]])), demo.body, "and the answer has every part the website's has");
    }
  } finally {
    process.env.STORYLOOP_OFFLINE_WRITER = "1";
    openAI.close();
  }
});

// ---- Say it. ----

const recording = (size = 2000, type = "audio/mp4") => new File([new Uint8Array(size).fill(7)], "storyloop-note.m4a", { type });
const formOf = (parts: Record<string, string | File | undefined>) => { const form = new FormData(); for (const [key, value] of Object.entries(parts)) if (value !== undefined) form.set(key, value); return form; };
const say = (on: Server, more: Record<string, string | File | undefined> = {}) => on.signedOut.post("/api/app/first-story/voice", voiceRoute, undefined, { form: formOf({ file: recording(), framework: "NZ", installId: PHONE, ...more }) });

test("a voice note becomes words, with the hint for its country", async () => {
  const PANIA = person(1, "Pania");
  const openAI = await pretendOpenAI(() => ({ json: { text: "She said, It goes faster when I lift it up. This links to outcome four." } }));
  try {
    for (const framework of ["NZ", "AU", "UK", "IE"]) {
      const on = startServer({ people: [PANIA] });
      const { status, body: said } = await say(on, { ...pass(), framework });
      assert.deepEqual([status, said], [200, { text: "She said, \"It goes faster when I lift it up.\" This links to outcome 4.", left: 7 }]);
      // The website's own voice route is as it was until the January release, so the two are not compared here.
      openAI.asked.splice(0);
    }
  } finally {
    openAI.close();
  }
});

test("eight recordings for each phone, one pass for all of them, and it says how many are left", async () => {
  const openAI = await pretendOpenAI(() => ({ json: { text: "Tama dug a hole." } }));
  try {
    const on = startServer();
    const left = [];
    for (let n = 0; n < 8; n += 1) left.push((await say(on, n ? {} : pass())).body.left);
    assert.deepEqual(left, [7, 6, 5, 4, 3, 2, 1, 0]);
    const { status, body: said } = await say(on);
    assert.deepEqual([status, said], [429, { error: "Those were your voice notes before signing in. Type this one, or sign in to say it.", code: "first_used" }]);
    assert.equal(openAI.asked.length, 8);
    assert.equal((await ask(on)).status, 200, "and their story is still theirs, with the same pass");
  } finally {
    openAI.close();
  }
});

test("nothing heard, a model that is down, and a file that cannot be one", async () => {
  let reply: { status?: number; json: unknown } = { json: { text: "  " } };
  const openAI = await pretendOpenAI(() => reply);
  try {
    const on = startServer();
    const quiet = await say(on, pass());
    assert.deepEqual([quiet.status, quiet.body], [422, { error: "We couldn't make out that voice note. Please try again.", code: "nothing_heard" }]);
    reply = { status: 500, json: { error: { message: "The server had an error processing org-1234" } } };
    const { result: down, log } = await loggedBy(() => say(on));
    assert.deepEqual([down.status, down.body], [500, { error: "That did not turn into words. Your recording is kept. Try again.", code: "failed" }]);
    assert.doesNotMatch(down.text, /org-1234|server had an error/);
    assert.match(log, /first voice/);
    assert.equal(on.uses.filter((use) => use.scope === "app-first-voice").length, 1, "our own fault costs them nothing");
    const before = openAI.asked.length;
    for (const [what, more, code] of [["none", { file: undefined }, "invalid"], ["words", { file: "sound" }, "invalid"], ["empty", { file: recording(0) }, "invalid"], ["huge", { file: recording(2 * 1024 * 1024 + 1) }, "too_large"], ["no country", { framework: undefined }, "invalid"], ["no phone", { installId: "x" }, "invalid"]] as const) {
      const { status, body: said } = await say(on, more);
      assert.deepEqual([what, status, said.code], [what, 400, code]);
    }
    assert.equal(openAI.asked.length, before);
    assert.equal((await on.signedOut.post("/api/app/first-story/voice", voiceRoute, { not: "a form" })).status, 400);
  } finally {
    openAI.close();
  }
});

test("no pass, no recording is listened to", async () => {
  const { status, body: said } = await say(startServer());
  assert.deepEqual([status, said.code], [400, "human_check"]);
});

// ---- Photo of my notes. ----

const picture = (size = 2000, type = "image/jpeg") => new File([new Uint8Array(size).fill(7)], "notes.jpg", { type });
type Reader = Parameters<typeof firstPhoto>[1];
const photo = (on: Server, reader: Reader, more: Record<string, string | File | undefined> = {}) => on.signedOut.post("/api/app/first-story/photo", (request) => runOpen("first photo", () => firstPhoto(request, reader)), undefined, { form: formOf({ file: picture(), installId: PHONE, ...more }) });

test("a photo of notes becomes text, six for each phone", async () => {
  const seen: Array<{ mimeType: string; bytes: number }> = [];
  const reader: Reader = async ({ base64, mimeType }) => { seen.push({ mimeType, bytes: Buffer.from(base64, "base64").length }); return { text: "Tama at the [unclear]\nfilled the red bucket", unclear: 1, model: "pretend" }; };
  const on = startServer();
  const first = await photo(on, reader, pass());
  assert.deepEqual([first.status, first.body], [200, { text: "Tama at the [unclear]\nfilled the red bucket", unclear: 1, left: 5 }]);
  assert.deepEqual(seen, [{ mimeType: "image/jpeg", bytes: 2000 }]);
  for (let n = 0; n < 4; n += 1) await photo(on, reader);
  assert.equal((await photo(on, reader)).body.left, 0);
  assert.deepEqual((await photo(on, reader)).body, { error: "Those were your photos before signing in. Type this one, or sign in to add it.", code: "first_used" });
});

test("a very busy day for everyone: no more than the day's share and the part kept for new people is ever read", async () => {
  const on = startServer();
  let read = 0;
  const reader: Reader = async () => { read += 1; return { text: "Tama dug a hole.", unclear: 0, model: "pretend" }; };
  const most = FIRST.photo.aDay + FIRST.photo.newHere;
  for (let phone = 1; phone <= most; phone += 1) assert.equal((await photoFrom(on, reader, phone, `198.51.100.${phone}`)).status, 200, String(phone));
  const { status, body: said } = await photoFrom(on, reader, most + 1, "192.0.2.9");
  assert.deepEqual([status, said, read], [429, { error: "It is busy just now. Type this one, or try again a little later.", code: "busy" }, most]);
  assert.equal(on.uses.filter((use) => use.scope === "app-first-photo").length, most, "and that phone still has its six");
});

test("a few connections that use up the day do not shut the door for somebody who is new here", async () => {
  const on = startServer();
  for (let phone = 1; phone <= FIRST.photo.aDay; phone += 1) assert.equal((await photoFrom(on, reads, phone, `203.0.113.${phone % 5}`)).status, 200);
  assert.equal((await photoFrom(on, reads, 500, "198.51.100.4")).status, 200, "a new connection");
  setClock("2026-12-29T02:00:00Z");
  assert.equal((await photoFrom(on, reads, 501, "203.0.113.1")).body.code, "busy", "one that has had its share");
  // Three from one connection, as a small team on one wifi would, and then it is busy there too.
  assert.deepEqual([(await photoFrom(on, reads, 502, "198.51.100.4")).status, (await photoFrom(on, reads, 503, "198.51.100.4")).status, (await photoFrom(on, reads, 504, "198.51.100.4")).status], [200, 200, 429]);
  setClock(NOW);
});

test("a part of the day is kept for new people for stories, voice notes and photos", () => {
  for (const kind of ["story", "voice", "photo"] as const) assert.ok(FIRST[kind].newHere > 0 && FIRST[kind].newHere < FIRST[kind].aDay, kind);
});

test("no writing found, a reader that is down, and a file that is not a photo", async () => {
  const on = startServer();
  const none = await photo(on, async () => null, pass());
  assert.equal(none.status, 422);
  assert.match(none.body.error, /could not find any written notes/);
  const down = await photo(on, async () => { throw new Error("org-1234 has no credit"); });
  assert.deepEqual([down.status, down.body], [500, { error: "We could not read that photo just now. Try again, or type the note.", code: "failed" }]);
  assert.equal(on.uses.filter((use) => use.scope === "app-first-photo").length, 1);
  const never: Reader = async () => { throw new Error("read"); };
  for (const [more, code] of [[{ file: picture(10, "image/heic") }, "invalid"], [{ file: picture(4 * 1024 * 1024 + 1) }, "too_large"], [{ file: picture(0) }, "invalid"], [{ file: undefined }, "invalid"]] as const) assert.deepEqual([(await photo(on, never, more)).status, (await photo(on, never, more)).body.code], [400, code]);
  assert.equal((await on.signedOut.post("/api/app/first-story/photo", photoRoute, undefined, { form: formOf({ file: picture(), installId: uuid(9, "1") }) })).body.code, "human_check");
});

// ---- One person cannot shut the door for everybody (29 December, security review) ----
const photoFrom = (on: Server, reader: Reader, phone: number, address: string) => on.signedOut.post("/api/app/first-story/photo", (request) => runOpen("first photo", () => firstPhoto(request, reader)), undefined, { form: formOf({ file: picture(), installId: uuid(phone, "1"), ...pass() }), ...from(address) });
const reads: Reader = async () => ({ text: "Tama dug a hole.", unclear: 0, model: "pretend" });

test("one address can use up a fifth of the day's photos and no more, however many phones it says it has", async () => {
  const on = startServer();
  let good = 0;
  for (let phone = 1; phone <= 45; phone += 1) if ((await photoFrom(on, reads, phone, "203.0.113.50")).status === 200) good += 1;
  assert.equal(good, 20);
  assert.equal((await photoFrom(on, reads, 90, "198.51.100.90")).status, 200, "everybody else can still add theirs");
});

test("a call that failed was paid for as well: the phone has its own back, and the day's count goes on", async () => {
  const on = startServer();
  let asked = 0;
  const down: Reader = async () => { asked += 1; throw new Error("not JSON"); };
  const most = FIRST.photo.aDay + FIRST.photo.newHere;
  for (let phone = 1; phone <= most; phone += 1) assert.equal((await photoFrom(on, down, phone, `198.51.100.${phone}`)).body.code, "failed");
  const last = await photoFrom(on, down, 900, "192.0.2.9");
  assert.deepEqual([asked, last.status, last.body.code], [most, 429, "busy"], "somebody who makes the reader fail on purpose meets the same ceiling");
  assert.equal(on.uses.filter((use) => use.scope === "app-first-photo").length, 0, "and no phone lost one of its own");
});

test("one address cannot try for ever while our own side is down", async () => {
  const on = startServer();
  let asked = 0;
  for (let phone = 1; phone <= 30; phone += 1) await photoFrom(on, async () => { asked += 1; throw new Error("OpenAI is down"); }, phone, "203.0.113.51");
  assert.equal(asked, FIRST.photo.fromOne);
  assert.equal((await photoFrom(on, reads, 91, "198.51.100.91")).status, 200);
});

test("the owner is told once when half of a day has gone", async (t) => {
  process.env.RESEND_API_KEY = "re_for_tests";
  t.after(() => { delete process.env.RESEND_API_KEY; });
  const on = startServer();
  for (let phone = 1; phone <= 60; phone += 1) assert.equal((await photoFrom(on, reads, phone, `198.51.100.${phone}`)).status, 200);
  const told = on.emails.filter((mail) => /half/i.test(String(mail.subject)));
  assert.equal(told.length, 1);
  assert.match(String(told[0].text), /50 of 100/);
});

test("before signing in only a recording as the phone makes it is taken, and no longer than a note can be", async () => {
  const on = startServer();
  const voice = (file: File) => on.signedOut.post("/api/app/first-story/voice", voiceRoute, undefined, { form: formOf({ file, framework: "NZ", installId: uuid(1, "1"), ...pass() }) });
  // Four minutes as the app records is under one megabyte. At its smallest, sound of an hour fits in two.
  assert.equal((await voice(new File([new Uint8Array(1_310_721)], "storyloop-note.m4a", { type: "audio/mp4" }))).body.code, "too_large");
  for (const type of ["audio/webm", "audio/ogg", "video/mp4", ""]) assert.equal((await voice(new File([new Uint8Array(9000)], "note", { type }))).status, 400, type);
  assert.equal(on.uses.length, 0, "and it costs nobody a place");
});
