import assert from "node:assert/strict";
import test from "node:test";
import { NextRequest } from "next/server";
import { POST as passwordReset } from "../app/api/auth/password-reset/route";
import { POST as signInLink } from "../app/api/auth/sign-in-link/route";
import { emailCode } from "../lib/app/email-code";
import { REWA, ask, told, user } from "./fixtures/app-person";
import { MemorySupabase, type Row } from "./fixtures/memory-supabase";

/** POST /api/app/auth/email-code (29 Dec 2026): a code to type, because a link in an email opens the website and not the app. */
const world = (profile: Row = {}) => new MemorySupabase({ users: [user(REWA, "rewa@example.nz")], tables: { profiles: [{ id: REWA, email: "rewa@example.nz", is_active: true, ...profile }] } });
/** The answer goes out first and the work is done after it: `code` waits for both, `early` looks in between. */
async function early(body: unknown, from = "203.0.113.9") {
  const jobs: Array<() => Promise<void>> = [];
  const answered = await told(await emailCode(ask("POST", "/api/app/auth/email-code", body, { "x-forwarded-for": from }), { later: (job) => { jobs.push(job); } }));
  return { answered, finish: async () => { for (const job of jobs) await job(); } };
}
const code = async (body: unknown, from?: string) => {
  const { answered, finish } = await early(body, from);
  await finish();
  return answered;
};
const OK = { status: 200, body: { ok: true } };

test("the code goes to the person, in the subject and large in the letter, and nowhere else", async () => {
  const db = world({ email: "an-older-address@example.nz" });
  assert.deepEqual(await code({ email: " Rewa@Example.nz ", purpose: "sign_in" }), OK);
  const [email] = db.emails;
  assert.deepEqual([db.emails.length, email.to, email.subject], [1, ["rewa@example.nz"], "482913 is your StoryLoop code"]);
  assert.match(String(email.text), /to sign in[\s\S]*482913[\s\S]*works once, for the next hour/);
  assert.match(String(email.html), /font-size:34px[^>]*>482913</);
  assert.doesNotMatch(String(email.html), /hashed-|token_hash|<a href="undefined/, "no link that would open the website, and no empty button");
  assert.deepEqual(db.rows("email_events"), [], "a code is not kept in our own records");
});

test("for a forgotten password the words say so", async () => {
  const db = world();
  assert.deepEqual(await code({ email: "rewa@example.nz", purpose: "reset" }), OK);
  assert.match(String(db.emails[0].text), /to choose a new password/);
});

test("a stranger and a closed account get the same answer, no email, and no new account", async () => {
  const db = world({ is_active: false });
  for (const email of ["nobody@example.nz", "rewa@example.nz"]) assert.deepEqual(await code({ email, purpose: "sign_in" }), OK, email);
  assert.deepEqual([db.emails.length, db.users.size], [0, 1]);
});

test("something that is not an address, or a reason we do not know, is refused", async () => {
  world();
  for (const email of [undefined, "", "rewa", "@", 5, "a@" + "b".repeat(250), "a@example.nz,b@example.nz", "a b@example.nz"]) {
    assert.deepEqual(await code({ email, purpose: "sign_in" }), { status: 400, body: { error: "Enter the email address you use for StoryLoop.", code: "bad_email" } }, String(email));
  }
  assert.equal((await code({ email: "rewa@example.nz", purpose: "delete" })).status, 400);
});

test("three codes in fifteen minutes for each connection and address", async () => {
  const db = world();
  for (let n = 0; n < 3; n += 1) assert.deepEqual(await code({ email: "rewa@example.nz", purpose: "sign_in" }), OK);
  assert.deepEqual(await code({ email: "REWA@example.nz", purpose: "reset" }), { status: 429, body: { error: "Too many codes asked for. Please try again in a few minutes.", code: "too_many" } });
  assert.deepEqual(await code({ email: "rewa@example.nz", purpose: "sign_in" }, "203.0.113.10"), OK);
  assert.equal(db.emails.length, 4);
});

test("the answer says nothing about who has an account, and neither does how long it takes", async () => {
  const db = world();
  for (const email of ["rewa@example.nz", "nobody@example.nz"]) {
    const { answered, finish } = await early({ email, purpose: "sign_in" });
    assert.deepEqual([answered, db.emails.length, db.log.filter((line) => line.startsWith("auth link")).length], [OK, 0, 0], "answered before anybody was looked up");
    db.log.length = 0;
    void finish;
  }
  for (const part of ["resend", "auth", "profiles"]) {
    const down = world();
    down.broken.add(part);
    assert.deepEqual(await code({ email: "rewa@example.nz", purpose: "sign_in" }), OK, `${part} is down: it is in our log, and "Send it again" is on the screen`);
  }
});

test("a list of addresses from one connection runs dry, and so does one address from everywhere", async () => {
  const db = world();
  let sent = 0;
  for (let n = 0; n < 40; n += 1) if ((await code({ email: `teacher${n}@example.nz`, purpose: "sign_in" })).status === 200) sent += 1;
  assert.equal(sent, 20, "twenty an hour for one connection");
  for (let n = 0; n < 15; n += 1) await code({ email: "rewa@example.nz", purpose: "sign_in" }, `198.51.100.${n}`);
  assert.equal(db.emails.length, 6, "six an hour for one inbox, wherever they are asked for: the last one is still good, and by the time it is not the next can be sent");
  assert.equal((await code({ email: "rewa@example.nz", purpose: "sign_in" }, "198.51.100.99")).status, 200, "and nobody can tell from the answer");
});

test("the website's two doors to the same inbox share the count, and are as quiet about it", async () => {
  const db = world();
  const from = (n: number) => ({ "x-forwarded-for": `198.51.100.${n}`, "content-type": "application/json" });
  const site = async (path: string, route: (request: NextRequest) => Promise<Response>, body: Row, n: number) => (await route(new NextRequest(`https://storyloop.space${path}`, { method: "POST", headers: from(n), body: JSON.stringify(body) }))).status;
  for (let n = 0; n < 2; n += 1) await code({ email: "rewa@example.nz", purpose: "sign_in" }, `198.51.100.${n}`);
  for (let n = 10; n < 13; n += 1) assert.equal(await site("/api/auth/sign-in-link", signInLink, { email: "rewa@example.nz" }, n), 200);
  for (let n = 20; n < 24; n += 1) assert.equal(await site("/api/auth/password-reset", passwordReset, { email: "Rewa@example.nz" }, n), 200, "and nobody can tell from the answer");
  assert.equal(db.emails.length, 6);
  let answered = 0;
  for (let n = 0; n < 40; n += 1) if ((await site(n % 2 ? "/api/auth/sign-in-link" : "/api/auth/password-reset", n % 2 ? signInLink : passwordReset, { email: `teacher${n}@example.nz` }, 99)) !== 429) answered += 1;
  assert.equal(answered, 20, "twenty an hour for one connection, whichever door");
});

test("one machine with many IPv6 addresses is one connection", async () => {
  world();
  let sent = 0;
  for (let n = 0; n < 30; n += 1) if ((await code({ email: `teacher${n}@example.nz`, purpose: "sign_in" }, `2001:db8:aa:bb:${n.toString(16)}::1`)).status === 200) sent += 1;
  assert.equal(sent, 20);
});
