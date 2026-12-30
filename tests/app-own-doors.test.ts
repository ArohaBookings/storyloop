import { loggedBy, person, setClock, startServer, uuid, type Row } from "./fixtures/app-server";
import { pretendOpenAI } from "./fixtures/pretend-openai";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { GET as account } from "../app/api/app/account/route";
import { GET as offer } from "../app/api/app/statement/route";
import { POST as fromStories } from "../app/api/app/statement/child/[id]/route";
import { POST as fromNotes } from "../app/api/app/statement/from-notes/route";
import { POST as voice } from "../app/api/app/voice/route";
import { WEBSITE_COUNTS_BY_MONTH } from "../lib/app/statement-draft";
import { INTERNATIONAL_FRAMEWORKS } from "../lib/international-frameworks";
import { STORY_FRAMEWORKS } from "../lib/story-options";
import { VOICE_MODEL } from "../lib/voice-words";

/**
 * Two things the app does through doors of its own (30 December 2026), although the website has a route for each.
 * The app says "3 a month" about statements, and in the free week too; the website's routes do not count that in every
 * case, and before the January website is live in none. And what Leo tried and called right is the newer voice model.
 * Both must be true whichever website is live. Made-up people only.
 */
process.env.STORYLOOP_OFFLINE_WRITER = "1";
setClock("2026-12-30T03:00:00Z");
const PANIA = person(1, "Pania");
const TAMA = uuid(1, "c");
const NOTES = "Tama built a road in the sandpit with Mia and told her where the trucks go.\n\nHe counted seven pegs and said \"I can do my own zip now\". On Friday he showed the new boy where the bags hang.";
const MOMENTS = ["Tama built a road in the sandpit with Mia and told her where the trucks go. He made a bridge from two planks.", "Tama counted seven pegs and hung up his own coat. He said \"I can do my own zip now\".", "Tama showed the new boy where the bags hang and sat beside him at morning tea."];
type Server = ReturnType<typeof startServer>;
const room = (profile: Row = {}, stories = 3) => startServer({ people: [PANIA], tables: {
  profiles: [{ id: PANIA.id, email: PANIA.email, full_name: "Pania", story_preferences: { defaultFramework: "NZ" }, ...profile }],
  child_profiles: [{ id: TAMA, user_id: PANIA.id, name: "Tama" }],
  stories: MOMENTS.slice(0, stories).map((observations, n) => ({ id: uuid(n + 1, "5"), user_id: PANIA.id, child_id: TAMA, child_name: "Tama", observations, story_text: "A road\n\nLearning Story\nTama built a road.", created_at: `2026-12-0${n + 1}T01:00:00Z` })),
} });
const draft = (on: Server, more: Row = {}) => on.as(PANIA).post("/api/app/statement/from-notes", fromNotes, { notes: NOTES, framework: "TW", mode: "transition", childName: "Tama", ...more });
const draftOf = (on: Server, child = TAMA, more: Row = {}) => on.as(PANIA).post(`/api/app/statement/child/${child}`, fromStories, { framework: "TW", mode: "transition", ...more }, { params: { id: child } });
const left = async (on: Server) => {
  const [page, me] = [(await on.as(PANIA).get("/api/app/statement", offer)).body.free, (await on.as(PANIA).get("/api/app/account", account)).body.statements];
  assert.equal(page?.left ?? null, me.left, "the statement page and Me say the same");
  return me.left;
};
const FREE_WEEK = { plan: "educator", subscription_status: "trialing", stripe_subscription_id: "sub_made_up", trial_ends_at: "2027-01-03T00:00:00Z" };

test("every draft comes off the month, from notes or from a child's stories, and every page says the same number", async () => {
  const on = room();
  assert.equal(await left(on), 3);
  const one = await draft(on);
  assert.deepEqual([one.status, one.body.freeLeft, one.body.draft.childName, one.body.draft.outcomes.length], [200, 2, "Tama", 5], JSON.stringify(one.body).slice(0, 300));
  assert.equal(await left(on), 2);
  const two = await draftOf(on);
  assert.deepEqual([two.status, two.body.freeLeft, two.body.storiesUsed], [200, 1, 3], JSON.stringify(two.body).slice(0, 300));
  assert.equal((await draft(on, { mode: "summary" })).body.freeLeft, 0);
  assert.equal(on.uses.filter((use) => use.scope === "free-statement-month").length, 3, "each of them once");
});

test("after three it says when they come back, by both doors, and the writer is not asked", async () => {
  const on = room();
  for (let n = 0; n < 3; n += 1) await draft(on);
  const openAI = await pretendOpenAI(() => ({ json: {} }));
  delete process.env.STORYLOOP_OFFLINE_WRITER;
  try {
    for (const { status, body } of [await draft(on), await draftOf(on)]) {
      assert.deepEqual([status, body.code, body.limit, body.freeAgain], [429, "free_limit", "month", "2027-01-01T00:00:00.000Z"]);
    }
    assert.equal(openAI.asked.length, 0);
  } finally {
    process.env.STORYLOOP_OFFLINE_WRITER = "1";
    openAI.close();
  }
  assert.equal(await left(on), 0);
});

test("no draft, nothing used: too little, a curriculum there is none of, somebody else's child, too few stories, a writer that is down", async () => {
  const on = room({}, 1);
  for (const [what, answer, status, code] of [
    ["too short", await draft(on, { notes: "He ran." }), 400, "too_short"],
    ["no such curriculum", await draft(on, { framework: "MARS" }), 400, "invalid"],
    ["not theirs", await draftOf(on, uuid(9, "c")), 404, "not_found"],
    ["too few stories", await draftOf(on), 400, "need_more_stories"],
  ] as const) assert.deepEqual([what, answer.status, answer.body.code], [what, status, code]);
  const openAI = await pretendOpenAI(() => ({ status: 401, json: { error: { message: "org-1234 has no key" } } }));
  delete process.env.STORYLOOP_OFFLINE_WRITER;
  try {
    const { result } = await loggedBy(() => draft(on));
    assert.ok([500, 503].includes(result.status), String(result.status));
    assert.doesNotMatch(result.text, /org-1234/);
  } finally {
    process.env.STORYLOOP_OFFLINE_WRITER = "1";
    openAI.close();
  }
  assert.equal(await left(on), 3);
});

test("the free week keeps the free three, and its refusal says a plan can start today", async () => {
  const on = room(FREE_WEEK);
  assert.equal(await left(on), 3);
  for (const wanted of [2, 1, 0]) assert.equal((await draft(on)).body.freeLeft, wanted);
  const { status, body } = await draftOf(on);
  assert.deepEqual([status, body.code, body.limit, body.payToday], [429, "free_limit", "month", true]);
});

test("a plan that is paid for is never counted here", async () => {
  const on = room({ plan: "educator", subscription_status: "active", stripe_subscription_id: "sub_made_up" });
  for (let n = 0; n < 4; n += 1) {
    const { status, body } = await draft(on);
    assert.deepEqual([status, body.paid, "freeLeft" in body], [200, true, false]);
  }
  assert.equal(on.uses.filter((use) => use.scope === "free-statement-month").length, 0);
});

test("what the website says about hours is never what the app says", async () => {
  const on = room();
  const openAI = await pretendOpenAI(() => ({ status: 401, json: { error: { message: "no" } } }));
  delete process.env.STORYLOOP_OFFLINE_WRITER;
  try {
    // Every try fails, so the month is untouched, and the website's own count by the hour is full.
    await loggedBy(async () => { for (let n = 0; n < 3; n += 1) await draft(on); });
  } finally {
    process.env.STORYLOOP_OFFLINE_WRITER = "1";
    openAI.close();
  }
  const { status, body, text } = await draft(on);
  if (status !== 200) assert.deepEqual([status, body.code], [429, "too_many"]);
  assert.doesNotMatch(text, /an hour|a day\b/);
  assert.equal(await left(on), status === 200 ? 2 : 3);
});

test("signed out, by all three doors", async () => {
  const on = room();
  for (const answer of [await on.signedOut.post("/api/app/statement/from-notes", fromNotes, {}), await on.signedOut.post("/api/app/statement/child/x", fromStories, {}, { params: { id: TAMA } }), await on.signedOut.post("/api/app/voice", voice, {})]) assert.deepEqual([answer.status, answer.body.code], [401, "signed_out"]);
});

test("whether the website's own routes count a free account by the month is written down as it is", () => {
  for (const file of ["app/api/statement-from-notes/route.ts", "app/api/children/[id]/statement/route.ts"]) assert.equal(/takeFreeStatement/.test(readFileSync(file, "utf8")), WEBSITE_COUNTS_BY_MONTH, file);
});

// ---- Say it, for somebody signed in. ----

const recording = (size = 2000) => new File([new Uint8Array(size).fill(7)], "storyloop-note.m4a", { type: "audio/mp4" });
const formOf = (parts: Record<string, string | File | undefined>) => { const form = new FormData(); for (const [key, value] of Object.entries(parts)) if (value !== undefined) form.set(key, value); return form; };
const say = (on: Server, more: Record<string, string | File | undefined> = {}) => on.as(PANIA).post("/api/app/voice", voice, undefined, { form: formOf({ file: recording(), framework: "NZ", ...more }) });

test("a recording is heard by the newer voice model, with the hint for its country, and tidied", async () => {
  const openAI = await pretendOpenAI(() => ({ json: { text: "She said, It goes faster when I lift it up. This links to outcome four." } }));
  try {
    for (const framework of ["NZ", "AU", "UK", "IE", undefined] as const) {
      const { status, body } = await say(room(), { framework });
      assert.deepEqual([status, body], [200, { text: "She said, \"It goes faster when I lift it up.\" This links to outcome 4." }]);
      const [asked] = openAI.asked.splice(0);
      const hint = framework === "UK" || framework === "IE" ? INTERNATIONAL_FRAMEWORKS[framework].transcriptionPrompt : STORY_FRAMEWORKS[framework ?? "NZ"].transcriptionPrompt;
      assert.deepEqual([asked.body.model, asked.body.prompt], [VOICE_MODEL, hint]);
    }
  } finally {
    openAI.close();
  }
});

test("a note about the whole room brings the children's names, and says which words it was not sure of", async () => {
  const openAI = await pretendOpenAI(() => ({ json: { text: "Tama and Mia dug a hole.", logprobs: [{ token: "Tama", logprob: -0.01 }, { token: " and", logprob: -0.01 }, { token: " Mia", logprob: -4 }, { token: " dug", logprob: -0.01 }] } }));
  try {
    const { status, body } = await say(room(), { mode: "room", names: "Tama,Mia" });
    assert.deepEqual([status, body.text, body.unsure], [200, "Tama and Mia dug a hole.", ["Mia"]]);
    assert.match(openAI.asked[0].body.prompt, /Children's first names you may hear: Tama, Mia\./);
  } finally {
    openAI.close();
  }
  const quiet = await pretendOpenAI(() => ({ json: { text: " " } }));
  try {
    assert.deepEqual((await say(room(), { mode: "room" })).body, { text: "", unsure: [] }, "a quiet minute in a long note is no mistake");
  } finally {
    quiet.close();
  }
});

test("nothing heard, nothing sent, a model that is down, too many in an hour, and a plan on hold", async () => {
  let reply: { status?: number; json: unknown } = { json: { text: "  " } };
  const openAI = await pretendOpenAI(() => reply);
  try {
    const on = room();
    assert.deepEqual([(await say(on)).status, (await say(on)).body.code], [422, "nothing_heard"]);
    for (const [what, more, code] of [["none", { file: undefined }, "invalid"], ["empty", { file: recording(0) }, "invalid"], ["words", { file: "sound" }, "invalid"]] as const) {
      const { status, body } = await say(on, more);
      assert.deepEqual([what, status, body.code], [what, 400, code]);
    }
    reply = { status: 500, json: { error: { message: "The server had an error processing org-1234" } } };
    const { result: down, log } = await loggedBy(() => say(on));
    assert.deepEqual([down.status, down.body], [500, { error: "That did not turn into words. Your recording is kept. Try again.", code: "failed" }]);
    assert.match(log, /App voice failed/);
    reply = { json: { text: "Tama dug a hole." } };
    let last = await say(on);
    for (let n = 0; n < 30 && last.status === 200; n += 1) last = await say(on);
    assert.deepEqual([last.status, last.body.code], [429, "too_many"]);
    const asked = openAI.asked.length;
    assert.equal((await say(room({ plan: "educator", subscription_status: "unpaid" }))).status, 402);
    assert.equal(openAI.asked.length, asked, "nothing is paid for then");
  } finally {
    openAI.close();
  }
});

test("one account's day has an end, and a recording longer than the app ever sends is not listened to", async () => {
  const openAI = await pretendOpenAI(() => ({ json: { text: "Tama dug a hole." } }));
  try {
    const on = room();
    // The app cuts at four and a half minutes, and a note about the whole room at a little over one.
    assert.deepEqual([(await say(on, { file: recording(5 * 1024 * 1024 + 1) })).body.code, (await say(on, { file: recording(2 * 1024 * 1024 + 1), mode: "room" })).body.code, openAI.asked.length], ["too_large", "too_large", 0]);
    for (const [mode, anHour, aDay] of [[undefined, 30, 100], ["room", 90, 300]] as const) {
      let heard = 0;
      for (let hour = 0; hour < 12; hour += 1) {
        setClock(new Date(Date.parse("2026-12-30T03:00:00Z") + hour * 3_601_000).toISOString());
        for (let n = 0; n < anHour; n += 1) if ((await say(on, { mode })).status === 200) heard += 1;
      }
      assert.equal(heard, aDay, String(mode));
      const last = await say(on, { mode });
      assert.deepEqual([last.status, last.body.code], [429, "too_many"]);
    }
  } finally {
    setClock("2026-12-30T03:00:00Z");
    openAI.close();
  }
});
