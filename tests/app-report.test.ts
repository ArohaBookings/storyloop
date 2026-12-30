import assert from "node:assert/strict";
import test from "node:test";
import { postReport } from "../lib/app/report";
import { REWA, ask, signedInAs, told, user } from "./fixtures/app-person";
import { MemorySupabase } from "./fixtures/memory-supabase";

/** POST /api/app/report (29 Dec 2026): "Report a problem", with or without an account. */
const STORY = "7d3b1c52-aaaa-4000-8000-00000000000a";
const world = (active = true) => {
  process.env.ADMIN_EMAIL = "owner@example.nz";
  return new MemorySupabase({
    users: [user(REWA, "rewa@example.nz")],
    tables: { profiles: [{ id: REWA, email: "rewa@example.nz", is_active: active }], stories: [{ id: STORY, user_id: REWA, child_name: "Ari", story_text: "SECRET STORY about Ari" }] },
  });
};
const report = async (db: MemorySupabase, body: unknown, { id = REWA as string | null, from = "203.0.113.9" } = {}) =>
  told(await postReport(ask("POST", "/api/app/report", body, { "x-forwarded-for": from, "user-agent": "StoryLoop-iOS/1.0 (iPhone; iOS 26.2)", ...(id ? { authorization: "Bearer a.b.c" } : {}) }), { person: signedInAs(db, id === "expired" ? null : id) }));
const OK = { status: 200, body: { ok: true } };

test("a story that came out wrong: kept, and the owner gets the id and their words, never the story", async () => {
  const db = world();
  assert.deepEqual(await report(db, { about: "story", id: STORY, message: "  It says <b>she</b> cried.\nShe did not. " }), OK);
  const [row] = db.rows("feedback_submissions");
  assert.deepEqual([row.user_id, row.email, row.category, row.page, row.message], [REWA, "rewa@example.nz", "report", "ios:story", "It says <b>she</b> cried.\nShe did not."]);
  assert.deepEqual(row.metadata, { about: "story", id: STORY, app: "StoryLoop-iOS/1.0 (iPhone; iOS 26.2)" });
  const [email] = db.emails;
  assert.deepEqual([db.emails.length, email.to, email.subject], [1, ["owner@example.nz"], "A problem with a story, from the iPhone app"]);
  for (const part of [email.text, email.html]) {
    assert.match(String(part), new RegExp(STORY));
    assert.match(String(part), new RegExp(REWA));
    assert.doesNotMatch(String(part), /SECRET|\bAri\b|rewa@example/, "not the story, the child or the address");
  }
  assert.match(String(email.text), /It says <b>she<\/b> cried\.\nShe did not\./);
  assert.match(String(email.html), /It says &lt;b&gt;she&lt;\/b&gt; cried/, "their words are words, not a page");
});

test("without an account: a first story that was never saved, and nothing about who it was", async () => {
  const db = world();
  assert.deepEqual(await report(db, { about: "story", id: null, message: "It made up a name." }, { id: null }), OK);
  const [row] = db.rows("feedback_submissions");
  assert.deepEqual([row.user_id, row.email], [null, null]);
  assert.match(String(db.emails[0].text), /not saved to an account[\s\S]*without an account/);
});

test("a family's reply, and anything else", async () => {
  const db = world();
  await report(db, { about: "family_reply", id: STORY, message: "This is not from my family." });
  await report(db, { about: "app", message: "The sound stops." });
  assert.deepEqual(db.emails.map((email) => email.subject), ["A problem with a family's reply, from the iPhone app", "A problem with the iPhone app"]);
  assert.deepEqual(db.rows("feedback_submissions").map((row) => row.page), ["ios:family_reply", "ios:app"]);
});

test("a report is never lost to a detail the app got wrong", async () => {
  const db = world();
  assert.deepEqual(await report(db, { about: "something new", id: "not-an-id", message: "Help" }), OK);
  assert.deepEqual(db.rows("feedback_submissions")[0].metadata, { about: "app", id: null, app: "StoryLoop-iOS/1.0 (iPhone; iOS 26.2)" });
  await report(db, { message: "x".repeat(9_000) });
  assert.equal(String(db.rows("feedback_submissions")[1].message).length, 5_000);
});

test("no words is asked for some, and a sign in that has run out is told so, so that it is not filed as a stranger's", async () => {
  const db = world();
  for (const message of [undefined, "", "  \n ", 5]) assert.deepEqual(await report(db, { about: "story", message }), { status: 400, body: { error: "Tell us what is wrong first.", code: "no_message" } });
  assert.equal((await report(db, { about: "story", message: "Help" }, { id: "expired" })).status, 401);
  assert.deepEqual([db.rows("feedback_submissions").length, db.emails.length], [0, 0]);
  assert.deepEqual(await report(world(false), { message: "Why is my account closed?" }), OK, "somebody whose account is closed may still write");
});

test("ten an hour for each person, or each connection without an account; the owner gets forty letters a day at most", async () => {
  const db = world();
  for (let n = 0; n < 10; n += 1) assert.deepEqual(await report(db, { message: `Help ${n}` }), OK);
  const refusal = { status: 429, body: { error: "That is a lot at once. Wait a little and try again.", code: "too_many" } };
  assert.deepEqual(await report(db, { message: "Help" }), refusal);
  for (let n = 0; n < 10; n += 1) assert.deepEqual(await report(db, { message: `Help ${n}` }, { id: null }), OK);
  assert.deepEqual(await report(db, { message: "Help" }, { id: null }), refusal);
  for (let n = 0; n < 30; n += 1) assert.deepEqual(await report(db, { message: `Help ${n}` }, { id: null, from: `198.51.100.${n}` }), OK);
  assert.deepEqual([db.rows("feedback_submissions").length, db.emails.length], [50, 40], "every one is kept");
});

test("kept but not sent is still received; not kept is not", async () => {
  const quiet = world();
  quiet.broken.add("resend");
  assert.deepEqual(await report(quiet, { message: "Help" }), OK);
  const lost = world();
  lost.broken.add("feedback_submissions");
  assert.deepEqual(await report(lost, { message: "Help" }), { status: 500, body: { error: "That did not send. Try again.", code: "failed" } });
  assert.equal(lost.emails.length, 0);
  const unset = world();
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  delete process.env.SUPABASE_SERVICE_ROLE_KEY;
  assert.equal((await report(unset, { message: "Help" }, { id: null })).status, 500, "whatever goes wrong, they get words and not a blank page");
  process.env.SUPABASE_SERVICE_ROLE_KEY = key;
});
