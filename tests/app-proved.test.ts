import assert from "node:assert/strict";
import test from "node:test";
import type { User } from "@supabase/supabase-js";
import { emailCode } from "../lib/app/email-code";
import { addressProved } from "../lib/app/proved";
import { MOANA, REWA, ask, signedInAs, told, user } from "./fixtures/app-person";
import { MemorySupabase, type Row } from "./fixtures/memory-supabase";

/** Straight after a code from somebody's inbox has signed them in (account.md 3.8a). */
const ADDRESS = "rewa.tane@example.nz";
const CODE = "482913";
const STORY = { id: "7d3b1c52-aaaa-4000-8000-00000000000a", user_id: REWA, child_name: "Tama", story_text: "More sand\n\nTama filled the red bucket.", metadata: {}, created_at: "2026-12-22T01:00:00+00:00" };

/** A token as Supabase makes one: which sign in it is, and how it was made, are inside. */
const tokenOf = (session: string, method = "otp") => `head.${Buffer.from(JSON.stringify({ sub: REWA, session_id: session, amr: [{ method, timestamp: Math.floor(Date.now() / 1000) }] })).toString("base64url")}.sign`;

function world({ stories = [] as Row[], profile = {} as Row, who = user(REWA, ADDRESS, ["email"]) as User } = {}) {
  const db = new MemorySupabase({ users: [who as unknown as Row, user(MOANA, "moana@example.nz") as unknown as Row], tables: { profiles: [{ id: REWA, email: who.email, full_name: "Rewa", plan: "free", subscription_status: "free", ...profile }, { id: MOANA, email: "moana@example.nz" }], stories, centre_members: [] } });
  const token = tokenOf("one");
  db.sessions.set(token, REWA);
  const send = async (email = ADDRESS) => { const jobs: Array<() => Promise<void>> = []; await emailCode(ask("POST", "/api/app/auth/email-code", { email, purpose: "sign_in" }), { later: (job) => { jobs.push(job); } }); for (const job of jobs) await job(); };
  const proveWith = async (body: unknown, by = token) => told(await addressProved(ask("POST", "/api/app/auth/proved", body, { "x-storyloop-app": "ios", authorization: `Bearer ${by}` }), { person: signedInAs(db, REWA) }));
  /** The usual road: a code is asked for, comes to the inbox, and is typed. */
  const proved = async (body: Row) => { if (!db.emails.length) await send(); return proveWith({ code: CODE, ...body }); };
  const login = () => db.users.get(REWA) as unknown as User & { test_password?: string };
  Object.assign(login(), { test_password: "from-before" });
  return { db, token, send, proved, proveWith, login };
}

test("they came to join, and nothing is in the account that was there: every old way in is ended", async () => {
  const { db, token, proved, login } = world();
  const stranger = db.signIn(REWA);
  assert.deepEqual(await proved({ joining: true }), { status: 200, body: { ok: true, passwordEnded: true } });
  assert.deepEqual([db.sessions.has(stranger), db.sessions.has(token)], [false, true]);
  assert.notEqual(login().test_password, "from-before");
});

test("they came to join, and something is in it: whose is it?", async () => {
  const { proved, login } = world({ stories: [STORY] });
  const { body } = await proved({ joining: true });
  assert.deepEqual(body, { ok: true, whose: { madeAt: "2026-09-02T21:14:09.118Z", stories: 1, children: 0, lastTitle: "More sand", lastAt: "2026-12-22T01:00:00.000Z" } });
  assert.equal(login().test_password, "from-before");
  assert.deepEqual((await proved({ joining: true, mine: true })).body, { ok: true });
  assert.equal(login().test_password, "from-before");
  assert.deepEqual((await proved({ joining: true })).body, { ok: true }, "asked once in its life");
});

test("not theirs: locked", async () => {
  const { db, token, proved } = world({ stories: [STORY] });
  assert.deepEqual((await proved({ joining: true, mine: false })).body, { ok: true, locked: true });
  assert.deepEqual([db.rows("profiles")[0].is_active, db.sessions.has(token)], [false, false]);
});

test("they came to sign in to what they know is theirs: not asked, nothing ended", async () => {
  const { db, proved, login } = world({ stories: [STORY] });
  const computer = db.signIn(REWA);
  assert.deepEqual((await proved({ joining: false })).body, { ok: true });
  assert.deepEqual([login().test_password, db.sessions.has(computer)], ["from-before", true]);
  assert.ok(login().app_metadata.storyloop_address_proved_at);
});

test("somebody who only ever used Google has no password to end", async () => {
  const { proved, login } = world({ who: user(REWA, "rewa.tane@example.nz", ["google"]) });
  assert.deepEqual((await proved({ joining: true })).body, { ok: true });
  assert.equal(login().test_password, "from-before");
});

test("only somebody who has read the letter: a sign in that says it came from an inbox is not enough", async () => {
  // The website opened from the app is signed in with a link nobody was sent, and Supabase writes "otp" in that one too.
  // A stranger could show it and be taken for the owner (found by the second reader, 29 Dec 2026).
  for (const body of [{ joining: false }, { joining: true, mine: true }, { joining: true, code: "" }, { joining: true, code: "000000" }, { joining: true, code: 482913 }, { joining: true, code: "4829" }]) {
    const { db, send, proveWith, login } = world({ stories: [STORY] });
    await send();
    const { status, body: said } = await proveWith(body);
    assert.deepEqual([status, said.code, login().test_password, login().app_metadata.storyloop_address_proved_at], [403, "not_proved", "from-before", undefined], JSON.stringify(body));
    assert.equal(db.sessions.size, 1);
  }
  const typed = world();
  await typed.send();
  assert.equal((await typed.proveWith({ joining: true, code: " 482 913 " })).status, 200, "typed with spaces it is the same code");
});

test("the code is this person's, for this address, and for an hour", async () => {
  const never = world();
  assert.equal((await never.proveWith({ joining: true, code: CODE })).status, 403, "none was sent");
  const other = world();
  await other.send("moana@example.nz");
  assert.equal((await other.proveWith({ joining: true, code: CODE })).status, 403, "that one went to Moana");
  const moved = world();
  await moved.send();
  moved.login().email = "somebody.else@example.nz";
  assert.equal((await moved.proveWith({ joining: true, code: CODE })).status, 403, "and that one was for the address the account had before");
  const late = world();
  await late.send();
  for (const use of late.db.uses) use.at -= 61 * 60_000;
  assert.equal((await late.proveWith({ joining: true, code: CODE })).status, 403);
});

test("it cannot be guessed: five tries for one sign in, sixty for one account in an hour, and a right one uses none", async () => {
  const { db, send, proveWith } = world({ stories: [STORY] });
  await send();
  for (let n = 0; n < 7; n += 1) assert.ok((await proveWith({ joining: true, code: CODE })).body.whose, "asked for the story, and then for the answer, as often as the line drops");
  for (let n = 0; n < 5; n += 1) assert.equal((await proveWith({ joining: true, code: `10000${n}` })).status, 403);
  const { status, body } = await proveWith({ joining: true, code: CODE });
  assert.deepEqual([status, body.code], [429, "too_many"], "that sign in has had its tries, even with the right one");
  const fresh = (n: number) => { const token = tokenOf(`more-${n}`); db.sessions.set(token, REWA); return token; };
  assert.equal((await proveWith({ joining: true, code: CODE }, fresh(0))).status, 200, "and the owner, on another device, is not held up by it");
  let tried = 0;
  for (let n = 1; n < 100; n += 1) if ((await proveWith({ joining: true, code: "100009" }, fresh(n))).status === 403) tried += 1;
  assert.equal(tried, 55, "with the five from before, sixty");
});

test("when nobody can say whether a code was sent, nobody is let in, and no code goes out that could not be used", async () => {
  const { db, send, proveWith } = world();
  await send();
  db.broken.add("count_allowance");
  assert.deepEqual(await proveWith({ joining: true, code: CODE }).then(({ status, body }) => [status, body.code]), [503, "not_settled"]);
  const down = world();
  down.db.broken.add("take_allowance");
  await down.send();
  assert.equal(down.db.emails.length, 0);
});

test("an address proved for one account is not proved for the next one it is given", async () => {
  // Proved while it was the stranger's own, and moved to somebody else's address afterwards.
  const { proved, login } = world({ stories: [STORY] });
  await proved({ joining: false });
  assert.ok(login().app_metadata.storyloop_address_proved_at);
  const moved = world({ stories: [STORY], who: { ...login(), email: "hana@example.nz" } as User });
  await moved.send("hana@example.nz");
  assert.ok((await moved.proveWith({ joining: true, code: CODE })).body.whose);
});

test("what a stranger set up to look in from outside stops working too", async () => {
  // A family link, made before the owner came, and nothing else: nothing to ask about.
  const link = (n: number, over: Row = {}): Row => ({ id: `7d3b1c52-ffff-4000-8000-00000000000${n}`, user_id: REWA, child_id: "7d3b1c52-cccc-4000-8000-000000000001", token_hash: `h${n}`, expires_at: "2027-06-01T00:00:00Z", revoked_at: null, ...over });
  const { db, proved } = world();
  db.tables.set("family_links", [link(1), link(2, { revoked_at: "2026-12-01T00:00:00.000Z" }), link(3, { user_id: MOANA })]);
  assert.equal((await proved({ joining: true })).body.passwordEnded, true);
  const [mine, before, moanas] = db.rows("family_links");
  assert.ok(mine.revoked_at);
  assert.deepEqual([before.revoked_at, moanas.revoked_at], ["2026-12-01T00:00:00.000Z", null]);
  // Statements sent to a leader are what somebody may really have here with no story saved, so they are asked first, and
  // told what is in it. Said not to be theirs, it is locked for everybody, whoever has a link.
  const sent = world();
  sent.db.tables.set("leader_sets", [{ id: "s1", user_id: REWA, token_hash: "s", expires_at: "2027-06-01T00:00:00Z", revoked_at: null }]);
  sent.db.tables.set("child_profiles", [{ id: "7d3b1c52-cccc-4000-8000-000000000001", user_id: REWA, name: "Mia" }]);
  const asked = (await sent.proved({ joining: true })).body;
  assert.deepEqual([asked.whose.stories, asked.whose.children, asked.passwordEnded, sent.db.rows("leader_sets")[0].revoked_at], [0, 1, undefined, null]);
  assert.equal((await sent.proved({ joining: true, mine: false })).body.locked, true);
  // Somebody who says "Yes, that was me" keeps every link their families have.
  const own = world({ stories: [STORY] });
  own.db.tables.set("family_links", [link(1)]);
  assert.deepEqual((await own.proved({ joining: true, mine: true })).body, { ok: true });
  assert.equal(own.db.rows("family_links")[0].revoked_at, null);
});

test("when it cannot be settled nobody is let in beside somebody else's password", async () => {
  const { db, proved } = world();
  db.broken.add("stories");
  const { status, body } = await proved({ joining: true });
  assert.deepEqual([status, body.code], [503, "not_settled"]);
});
