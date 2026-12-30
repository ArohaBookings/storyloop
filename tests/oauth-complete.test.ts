import assert from "node:assert/strict";
import test from "node:test";
import type { User } from "@supabase/supabase-js";
import { completeOAuth } from "../lib/auth/oauth-complete";
import { REWA, ask, user } from "./fixtures/app-person";
import { MemorySupabase, type Row } from "./fixtures/memory-supabase";

/** Finishing "Continue with Google" on the website, and Google or Apple in the iPhone app. */
type Way = "email" | "google" | "apple";
const justNow = () => new Date(Date.now() - 60_000).toISOString();

/** Somebody as Supabase has them the moment they come back. `set up` is somebody who has been here before. */
function person(ways: Way[], { address = "rewa.tane@example.nz", setUp = ways.includes("email"), more = {} as Partial<User>, at = {} as Partial<Record<Way, string>> } = {}): User {
  const made = user(REWA, address, ways, { ...more });
  if (!setUp) delete made.app_metadata.storyloop_onboarded_at;
  for (const identity of made.identities ?? []) {
    const when = at[identity.provider as Way];
    if (when) identity.created_at = when;
  }
  return made;
}

function world(who: User, profile: Row = {}) {
  // As the database makes it: the start of the address where a name should be.
  const db = new MemorySupabase({ users: [who], tables: { profiles: [{ id: REWA, email: who.email, full_name: (who.user_metadata.full_name as string) ?? who.email!.split("@")[0], plan: "free", ...profile }] } });
  const token = db.signIn(REWA);
  const client = { auth: { getUser: async () => ({ data: { user: structuredClone(db.users.get(REWA)) } }), getSession: async () => ({ data: { session: { access_token: token } } }) } };
  const complete = async (body: unknown, headers: Record<string, string> = {}) => {
    const response = await completeOAuth(ask("POST", "/api/auth/oauth-complete", body, headers), { supabase: async () => client as never });
    return { status: response.status, body: await response.json() };
  };
  return { db, token, complete, login: () => db.users.get(REWA) as unknown as User & { test_password?: string }, profile: () => db.rows("profiles")[0] };
}
const google = (more: Partial<User> = {}) => person(["google"], { more: { user_metadata: { full_name: "Rewa Tane" }, ...more } });

test("the website, somebody new with Google: set up once, with where they came from and one welcome", async () => {
  const { db, complete, login, profile } = world(google());
  const sent = { intent: "signup", plan: "free", referralCode: null, accessCode: null, attribution: { utmSource: "facebook", utmCampaign: "spring", referrer: "https://www.example.org/x", sessionId: "s-1" } };
  assert.deepEqual(await complete(sent), { status: 200, body: { isNew: true, email: "rewa.tane@example.nz" } });
  assert.equal(login().app_metadata.signup_method, "google");
  assert.ok(login().app_metadata.storyloop_onboarded_at);
  const { full_name, signup_source, signup_campaign, signup_referrer_host, signup_session_id } = profile();
  assert.deepEqual([full_name, signup_source, signup_campaign, signup_referrer_host, signup_session_id], ["Rewa Tane", "facebook", "spring", "example.org", "s-1"]);
  assert.deepEqual([db.emails.length, db.emails[0].to], [1, ["rewa.tane@example.nz"]]);
  assert.match(String(db.emails[0].text), /Hi Rewa,/);
  assert.deepEqual(await complete(sent), { status: 200, body: { isNew: false, linked: false, email: "rewa.tane@example.nz" } });
  assert.equal(db.emails.length, 1);
});

test("the website, from the sign-in page: asked before anything is set up", async () => {
  const { db, complete, login } = world(google());
  assert.deepEqual(await complete({ intent: "login" }), { status: 200, body: { isNew: true, needsConfirm: true, email: "rewa.tane@example.nz" } });
  assert.deepEqual([login().app_metadata.storyloop_onboarded_at, db.emails.length], [undefined, 0]);
  assert.deepEqual((await complete({ intent: "login", confirm: true })).body, { isNew: true, email: "rewa.tane@example.nz" });
});

test("the website, somebody who has been here before, and somebody whose Google has just been joined", async () => {
  const old = "2026-10-01T00:00:00Z";
  assert.deepEqual((await world(person(["email", "google"], { at: { google: old } })).complete({})).body, { isNew: false, linked: false, email: "rewa.tane@example.nz" });
  assert.deepEqual((await world(person(["email", "google"], { at: { google: justNow() } })).complete({})).body, { isNew: false, linked: true, email: "rewa.tane@example.nz", passwordEnded: true });
});

test("nobody signed in", async () => {
  new MemorySupabase();
  const response = await completeOAuth(ask("POST", "/api/auth/oauth-complete", {}), { supabase: async () => ({ auth: { getUser: async () => ({ data: { user: null } }) } }) as never });
  assert.deepEqual([response.status, await response.json()], [401, { error: "Not signed in" }]);
});

// The iPhone app: it says which button was pressed, and gets two more answers.
const HIDDEN = "k4t9w2zq8m@privaterelay.appleid.com";
const app = (provider: "google" | "apple", more: Row = {}) => ({ provider, intent: "signup", plan: "free", attribution: { utmSource: "ios_app" }, ...more });

test("somebody new with Apple: the name Apple gives once is kept before the welcome goes", async () => {
  const { db, complete, login, profile } = world(person(["apple"]));
  assert.deepEqual((await complete(app("apple", { name: "  Rewa   Tane " }))).body, { isNew: true, email: "rewa.tane@example.nz", provider: "apple", hiddenEmail: false });
  assert.deepEqual([profile().full_name, login().user_metadata.full_name, login().app_metadata.signup_method, profile().signup_source], ["Rewa Tane", "Rewa Tane", "apple", "ios_app"]);
  assert.match(String(db.emails[0].text), /Hi Rewa,/);
});

test("a hidden address is always asked about first, because there may be an account under another one", async () => {
  const { db, complete, login } = world(person(["apple"], { address: HIDDEN }));
  assert.deepEqual((await complete(app("apple"))).body, { isNew: true, needsConfirm: true, email: HIDDEN, provider: "apple", hiddenEmail: true });
  assert.deepEqual([login().app_metadata.storyloop_onboarded_at, db.emails.length], [undefined, 0]);
  assert.deepEqual((await complete(app("apple", { confirm: true }))).body, { isNew: true, email: HIDDEN, provider: "apple", hiddenEmail: true });
});

test("with no name from Apple, nobody is ever greeted by the start of their address", async () => {
  for (const address of [HIDDEN, "rewa.tane@example.nz"]) {
    const { db, complete, profile } = world(person(["apple"], { address }));
    await complete(app("apple", { confirm: true, name: "" }));
    assert.equal(profile().full_name, null, address);
    assert.match(String(db.emails[0].text), /Hi there,/, address);
    const { getOrCreateProfile } = await import("../lib/supabase/profiles");
    assert.equal((await getOrCreateProfile(db.users.get(REWA) as never)).full_name, null, "and it is not filled in again by the next page they open");
  }
});

test("Google in the app is Google on the website, with the two answers more", async () => {
  const { complete, profile } = world(google());
  assert.deepEqual((await complete(app("google"))).body, { isNew: true, email: "rewa.tane@example.nz", provider: "google", hiddenEmail: false });
  assert.equal(profile().full_name, "Rewa Tane");
});

test("somebody who has been here before with Apple, and an address joined to it just now", async () => {
  const before = world(person(["apple"], { setUp: true }));
  assert.deepEqual((await before.complete(app("apple"))).body, { isNew: false, linked: false, email: "rewa.tane@example.nz", provider: "apple", hiddenEmail: false });
  const both = person(["email", "google", "apple"], { at: { google: "2026-10-01T00:00:00Z", apple: justNow() } });
  assert.equal((await world(both).complete(app("google"))).body.linked, false, "Google was joined long ago");
  assert.equal((await world(both).complete(app("apple"))).body.linked, true, "Apple was joined just now");
});

// Somebody can make an account with another person's address, because joining by email asks for no proof. The day the
// real owner taps Google or Apple, Supabase joins them to it (contract 3.9, decision 6).
const joined = (way: "google" | "apple", more: Partial<User> = {}) => {
  const who = person(["email", way], { at: { [way]: justNow() } });
  return Object.assign(who, more, { app_metadata: { ...who.app_metadata, ...more.app_metadata } });
};

test("the first Google or Apple on an account ends the password it had and every other device, not this one", async () => {
  for (const way of ["google", "apple"] as const) {
    const { db, token, complete, login } = world(joined(way));
    Object.assign(login(), { test_password: "a-strangers-password" });
    const stranger = db.signIn(REWA);
    const { body } = await complete(way === "google" ? { intent: "login" } : app("apple"), way === "apple" ? { "x-storyloop-app": "ios", authorization: `Bearer ${token}` } : {});
    const words = { isNew: false, linked: true, email: "rewa.tane@example.nz" };
    assert.deepEqual(body, { ...words, ...(way === "google" ? {} : { provider: "apple", hiddenEmail: false }), passwordEnded: true }, "the app and the website are both told, so both can say what is true");
    assert.notEqual(login().test_password, "a-strangers-password");
    assert.match(String(login().test_password), /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^\w]).{40,72}$/, "nobody knows it, and it meets any rule the project sets");
    assert.deepEqual([db.sessions.has(stranger), db.sessions.has(token)], [false, true]);
    assert.ok(login().app_metadata.storyloop_address_proved_at);
    assert.equal(login().app_metadata.storyloop_onboarded_at !== undefined, true, "the rest of what we know stays");
  }
});

test("a sign in that somebody else had attached goes too", async () => {
  const who = joined("google");
  who.identities!.push({ ...who.identities![0], provider: "apple", identity_id: "apple-stranger", identity_data: { email: "stranger@example.org", sub: "x" }, created_at: "2026-12-01T00:00:00Z" });
  const { complete, login } = world(who);
  await complete({ intent: "login" });
  assert.deepEqual(login().identities!.map((identity) => identity.provider), ["email", "google"]);
});

test("emails go to the address that was proved, wherever the account had been told to send them", async () => {
  const { complete, profile } = world(joined("google"), { email: "stranger@example.org" });
  await complete({ intent: "login" });
  assert.equal(profile().email, "rewa.tane@example.nz");
});

test("an account nobody has written in stops sharing with whatever team it was put in", async () => {
  const { db, complete } = world(joined("google"));
  db.tables.set("centre_members", [{ centre_id: "c", user_id: REWA, role: "educator", status: "active", shares_stories: true }]);
  await complete({ intent: "login" });
  assert.equal(db.rows("centre_members")[0].shares_stories, false);
});

test("an Apple ID with another address proves nothing about this one, so nothing is taken away", async () => {
  const who = joined("apple");
  who.identities![1].identity_data = { email: HIDDEN, sub: "x", custom_claims: { is_private_email: true } };
  const { complete, login } = world(who);
  Object.assign(login(), { test_password: "their-own" });
  assert.deepEqual((await complete(app("apple"))).body, { isNew: false, linked: true, email: "rewa.tane@example.nz", provider: "apple", hiddenEmail: false });
  assert.deepEqual([login().test_password, login().app_metadata.storyloop_address_proved_at], ["their-own", undefined]);
});

test("a password chosen after that is theirs, and stays", async () => {
  const { complete, login } = world(joined("apple", { app_metadata: { storyloop_address_proved_at: "2026-12-20T00:00:00.000Z", storyloop_proved_address: "rewa.tane@example.nz" } }));
  Object.assign(login(), { test_password: "chosen-since" });
  await complete(app("apple"));
  assert.equal(login().test_password, "chosen-since");
});

test("somebody coming back long after joining keeps the password they have", async () => {
  const { complete, login } = world(person(["email", "google"], { at: { google: "2026-10-01T00:00:00Z" } }));
  Object.assign(login(), { test_password: "in-use" });
  await complete({});
  assert.equal(login().test_password, "in-use");
});

/** The sign-in service refuses one kind of call, as it does with a setting switched off or on a bad day. */
async function refusing(what: RegExp, run: () => Promise<void>) {
  const real = globalThis.fetch;
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = input instanceof Request ? input.url : String(input);
    const method = init?.method ?? (input instanceof Request ? input.method : "GET");
    return what.test(`${method} ${new URL(url).pathname}`) ? new Response(JSON.stringify({ code: "manual_linking_disabled" }), { status: 404 }) : real(input, init);
  }) as typeof fetch;
  try { await run(); } finally { globalThis.fetch = real; }
}
const strangersToo = () => {
  const who = joined("apple");
  who.identities!.push({ ...who.identities![0], provider: "google", identity_id: "google-stranger", identity_data: { email: "stranger@example.org", sub: "x" }, created_at: "2026-12-01T00:00:00Z" });
  return who;
};

test("one step refused: the others are still done, and the phone is told the truth about the password", async () => {
  const { complete, login, profile } = world(strangersToo(), { email: "stranger@example.org" });
  Object.assign(login(), { test_password: "a-strangers-password" });
  await refusing(/^DELETE .*\/user\/identities\//, async () => {
    assert.equal((await complete(app("apple"))).body.passwordEnded, true, "it has ended, so they are told");
  });
  assert.notEqual(login().test_password, "a-strangers-password");
  assert.equal(profile().email, "rewa.tane@example.nz");
  assert.equal(login().app_metadata.storyloop_address_proved_at, undefined, "not finished, so not called finished");
});

test("what was refused is finished the next time they come back this way, days later, and a password chosen since stays", async () => {
  const { complete, login } = world(strangersToo());
  await refusing(/^DELETE .*\/user\/identities\//, async () => { await complete(app("apple")); });
  Object.assign(login(), { test_password: "chosen-since" });
  // Joined after this began, and longer than a quarter of an hour ago.
  for (const identity of login().identities ?? []) if (identity.provider === "apple") identity.created_at = new Date(Date.parse("2026-12-29T00:00:00Z") + 1000).toISOString();
  const { body } = await complete(app("apple"));
  assert.deepEqual([body.linked, body.passwordEnded], [false, undefined]);
  assert.deepEqual(login().identities!.map((identity) => identity.provider), ["email", "apple"], "the stranger's own sign in is gone");
  assert.equal(login().test_password, "chosen-since");
  assert.ok(login().app_metadata.storyloop_address_proved_at);
});

test("somebody who began with Google and added a password later keeps it, however new the account is", async () => {
  const who = person(["google", "email"], { setUp: true, at: { google: "2026-12-29T00:00:01Z", email: "2026-12-29T01:00:00Z" } });
  const { complete, login } = world(who);
  Object.assign(login(), { test_password: "their-own" });
  await complete(app("google"));
  assert.equal(login().test_password, "their-own");
});

// ---- "Is this your account?" (account.md 3.8a) ----
const STORY = { id: "7d3b1c52-aaaa-4000-8000-00000000000a", user_id: REWA, child_name: "Tama", story_text: "More sand\n\nTama filled the red bucket.", metadata: {}, created_at: "2026-12-22T01:00:00+00:00" };
/** An account made by email with something in it, joined to Google or Apple just now. `last_sign_in_at` says which one was used. */
function written(way: "google" | "apple", profile: Row = {}, stories: Row[] = [STORY]) {
  const w = world(joined(way), profile);
  w.db.tables.set("stories", stories.map((story) => ({ ...story })));
  Object.assign(w.login(), { test_password: "in-use" });
  return w;
}

test("something is in it: the phone asks whose it is, and nothing is touched until it is answered", async () => {
  const { db, token, complete, login } = written("apple", {}, [{ ...STORY, id: "7d3b1c52-aaaa-4000-8000-00000000000b", story_text: "Older\n\nx", created_at: "2026-11-01T01:00:00+00:00" }, STORY]);
  const other = db.signIn(REWA);
  const { status, body } = await complete(app("apple"));
  assert.equal(status, 200);
  assert.deepEqual(body.whose, { madeAt: "2026-09-02T21:14:09.118Z", stories: 2, children: 0, lastTitle: "More sand", lastAt: "2026-12-22T01:00:00.000Z" });
  assert.equal(body.passwordEnded, undefined);
  assert.deepEqual([login().test_password, db.sessions.has(other), db.sessions.has(token), login().app_metadata.storyloop_address_proved_at], ["in-use", true, true, undefined]);
});

test("\"Yes, that was me\": everything stays, their password on the website too, and it is never asked again", async () => {
  const { db, complete, login } = written("apple");
  const computer = db.signIn(REWA);
  const { body } = await complete({ ...app("apple"), mine: true });
  assert.deepEqual(body, { isNew: false, linked: true, email: "rewa.tane@example.nz", provider: "apple", hiddenEmail: false });
  assert.deepEqual([login().test_password, db.sessions.has(computer)], ["in-use", true]);
  assert.ok(login().app_metadata.storyloop_address_proved_at);
  assert.equal((await complete(app("apple"))).body.whose, undefined);
});

test("\"No, that wasn't me\": it is locked for everybody at once, nothing in it is destroyed, and both are written to", async () => {
  const { db, token, complete, login, profile } = written("apple");
  const stranger = db.signIn(REWA);
  const { body } = await complete({ ...app("apple"), mine: false });
  assert.equal(body.locked, true);
  assert.deepEqual([db.sessions.has(stranger), db.sessions.has(token), profile().is_active], [false, false, false]);
  assert.notEqual(login().test_password, "in-use");
  assert.equal(db.rows("stories").length, 1, "if it was pressed by mistake, everything is still there");
  assert.equal(login().app_metadata.storyloop_address_proved_at, undefined);
  const letters = db.emails.map((mail) => [mail.to, mail.subject].flat().join(" "));
  assert.equal(letters.length, 2);
  assert.ok(letters.some((letter) => letter.startsWith("rewa.tane@example.nz")), letters.join(" / "));
  const owner = db.emails.find((mail) => ![mail.to].flat().includes("rewa.tane@example.nz"))!;
  assert.doesNotMatch(JSON.stringify(owner), /rewa\.tane|Tama|More sand/, "the owner is told which account, and nothing that is in it");
});

test("somebody who pays is not asked, and loses nothing", async () => {
  for (const pays of [{ plan: "educator", subscription_status: "active", stripe_customer_id: "cus_1", stripe_subscription_id: "sub_1" }, { plan: "educator", subscription_status: "past_due", stripe_customer_id: "cus_1", stripe_subscription_id: "sub_1" }]) {
    for (const stories of [[STORY], []]) {
      const { db, complete, login } = written("apple", pays, stories);
      const computer = db.signIn(REWA);
      const { body } = await complete(app("apple"));
      assert.deepEqual([body.whose, body.passwordEnded, login().test_password, db.sessions.has(computer)], [undefined, undefined, "in-use", true]);
      assert.ok(login().app_metadata.storyloop_address_proved_at);
    }
  }
});

test("a free week with nothing written is asked about, not ended", async () => {
  const { complete, login } = written("apple", { plan: "educator", subscription_status: "trialing", stripe_customer_id: "cus_1", stripe_subscription_id: "sub_1" }, []);
  const { body } = await complete(app("apple"));
  assert.deepEqual([body.whose.stories, body.whose.lastTitle, login().test_password], [0, null, "in-use"]);
});

test("the website cannot ask yet: an account with something in it is joined as it is today, password and all", async () => {
  const { complete, login } = written("google");
  assert.deepEqual((await complete({ intent: "login" })).body, { isNew: false, linked: true, email: "rewa.tane@example.nz" });
  assert.deepEqual([login().test_password, login().app_metadata.storyloop_address_proved_at], ["in-use", undefined]);
});

test("no story, and still something they would miss: nothing is ended, and the phone asks", async () => {
  const there: Array<[string, Row]> = [
    ["child_profiles", { id: "c1", user_id: REWA, name: "Tama" }],
    ["daily_captures", { id: "m1", user_id: REWA, note: "Tama at the sandpit" }],
    ["leader_sets", { id: "l1", user_id: REWA, token_hash: "h", revoked_at: null }],
    ["centre_members", { centre_id: "k1", user_id: REWA, role: "owner", status: "active", shares_stories: false }],
  ];
  for (const [table, row] of there) for (const on of ["website", "app"]) {
    const { db, complete, login } = written("google", {}, []);
    db.tables.set(table, [{ ...row }]);
    const computer = db.signIn(REWA);
    const { body } = await complete(on === "app" ? app("google") : { intent: "login" });
    assert.deepEqual([body.passwordEnded, login().test_password, db.sessions.has(computer)], [undefined, "in-use", true], `${table}, ${on}`);
    assert.equal(body.whose?.stories, on === "app" ? 0 : undefined, `${table}, ${on}`);
    if (table === "leader_sets") assert.equal(db.tables.get("leader_sets")![0].revoked_at, null, "what they sent their leader still opens");
  }
});

test("being put in somebody's team is not something of theirs", async () => {
  const { db, complete, login } = written("google", {}, []);
  db.tables.set("centre_members", [{ centre_id: "k1", user_id: REWA, role: "educator", status: "active", shares_stories: true }]);
  assert.equal((await complete({ intent: "login" })).body.passwordEnded, true);
  assert.notEqual(login().test_password, "in-use");
});

test("the website is told when an old password has gone, so its page can say what is true", async () => {
  const { complete } = world(joined("google"));
  assert.deepEqual((await complete({ intent: "login" })).body, { isNew: false, linked: true, email: "rewa.tane@example.nz", passwordEnded: true });
});

/** The owner's and somebody else's, both on one account. Supabase does not say which of the two was pressed. */
const two = (way: "google" | "apple", strangers: "older" | "newer") => {
  const who = joined(way);
  const at = strangers === "older" ? "2026-12-29T00:10:00Z" : new Date().toISOString();
  who.identities!.splice(strangers === "older" ? 1 : 2, 0, { ...who.identities![1], identity_id: `${way}-stranger`, id: `${way}-stranger`, identity_data: { email: "stranger@example.org", sub: "x" }, created_at: at, last_sign_in_at: at });
  return who;
};

test("two of one kind and nothing in the account: everything from before goes, and whoever pressed presses once more", async () => {
  // It may be the stranger who is pressing. Then their sign in has gone, and they do not come back in.
  for (const way of ["apple", "google"] as const) for (const strangers of ["older", "newer"] as const) {
    const { db, token, complete, login } = world(two(way, strangers));
    Object.assign(login(), { test_password: "a-strangers-password" });
    const stranger = db.signIn(REWA);
    const { body } = await complete(app(way));
    assert.deepEqual([body.passwordEnded, body.again], [true, true], `${way}, the stranger's is ${strangers}`);
    assert.deepEqual([db.sessions.has(stranger), db.sessions.has(token)], [false, false]);
    assert.notEqual(login().test_password, "a-strangers-password");
    assert.deepEqual(login().identities!.map((identity) => identity.identity_id), [`email-${REWA}`, `${way}-${REWA}`]);
  }
});

test("two of one kind and something in it: only a letter to the inbox can tell, and no answer is taken without it", async () => {
  for (const way of ["apple", "google"] as const) for (const strangers of ["older", "newer"] as const) for (const said of [{}, { mine: true }, { mine: false }]) {
    const { db, token, complete, login } = world(two(way, strangers));
    db.tables.set("stories", [{ ...STORY }]);
    Object.assign(login(), { test_password: "in-use" });
    const { status, body } = await complete(app(way, said));
    assert.deepEqual([status, body.checkInbox, body.whose, body.locked, body.passwordEnded], [200, true, undefined, undefined, undefined]);
    assert.deepEqual([login().test_password, login().app_metadata.storyloop_address_proved_at, db.rows("profiles")[0].is_active, db.sessions.has(token)], ["in-use", undefined, undefined, true]);
  }
  // The website cannot ask, and does what it does today.
  const { db, complete, login } = world(two("google", "older"));
  db.tables.set("stories", [{ ...STORY }]);
  Object.assign(login(), { test_password: "in-use" });
  const { body } = await complete({ intent: "login" });
  assert.deepEqual([body.checkInbox, body.passwordEnded, login().test_password], [undefined, undefined, "in-use"]);
});

test("two of one kind on an account somebody pays for, or one that was settled long ago: nobody is stopped", async () => {
  const paying = world(two("google", "newer"), { plan: "educator", subscription_status: "active", stripe_subscription_id: "sub_1" });
  assert.deepEqual([(await paying.complete(app("google"))).body.checkInbox, Boolean(paying.login().app_metadata.storyloop_address_proved_at)], [undefined, true]);
  const { db, complete, login } = world(two("google", "newer"));
  Object.assign(login().app_metadata, { storyloop_address_proved_at: "2027-01-20T00:00:00.000Z", storyloop_proved_address: "rewa.tane@example.nz" });
  db.tables.set("stories", [{ ...STORY }]);
  assert.equal((await complete(app("google"))).body.checkInbox, undefined);
});

test("a second step somebody put on the account goes first, so it cannot keep the old password alive", async () => {
  const { db, token, complete, login } = world(joined("apple"));
  Object.assign(login(), { test_password: "a-strangers-password", factors: [{ id: "7d3b1c52-ffff-4000-8000-000000000001", factor_type: "totp", status: "verified" }] });
  const { body } = await complete(app("apple"));
  assert.deepEqual([body.passwordEnded, body.again, db.sessions.has(token)], [true, undefined, true]);
  assert.notEqual(login().test_password, "a-strangers-password");
});

test("when their own token may not change the password, the server does it, and asks them to press once more", async () => {
  const { db, token, complete, login } = world(joined("apple"));
  Object.assign(login(), { test_password: "a-strangers-password" });
  await refusing(/^PUT .*\/auth\/v1\/user$/, async () => {
    const { status, body } = await complete(app("apple"));
    assert.deepEqual([status, body.again, body.passwordEnded], [200, true, true]);
  });
  assert.equal(db.sessions.has(token), false);
  assert.notEqual(login().test_password, "a-strangers-password");
});

test("when nothing can end the old password, nobody is let in beside it", async () => {
  const { complete, login } = world(joined("apple"));
  Object.assign(login(), { test_password: "a-strangers-password" });
  await refusing(/^PUT /, async () => {
    const { status, body } = await complete(app("apple"));
    assert.deepEqual([status, body.code], [503, "not_settled"]);
  });
  assert.equal((await complete(app("apple"))).body.passwordEnded, true, "and the next try does it");
});
