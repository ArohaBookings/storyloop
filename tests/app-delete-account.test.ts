import assert from "node:assert/strict";
import test from "node:test";
import { deleteAccount, whatWouldGo } from "../lib/app/delete-account";
import { CENTRE, MOANA, REWA, TUI, ask, signedInAs, told, user } from "./fixtures/app-person";
import { MemoryStripe } from "./fixtures/memory-stripe";
import { MemorySupabase, type Row } from "./fixtures/memory-supabase";

/**
 * Deleting an account from inside the iPhone app (29 Dec 2026). The money stops first, nobody is ever left paying for
 * an account that has gone, and a try that fails half way can be made again.
 */
const NOW = new Date("2026-12-29T00:42:00.000Z");
const CONFIRM = "delete my account";
const plan = { plan: "educator", subscription_status: "active", stripe_customer_id: "cus_1", stripe_subscription_id: "sub_1", current_period_end: "2027-01-14T21:10:00+00:00" };
const customer = { id: "cus_1", email: "rewa@example.nz", metadata: { user_id: REWA } };
const subscription = { id: "sub_1", customer: "cus_1", status: "active", metadata: { app: "storyloop", user_id: REWA } };
const appStore = (more: Row = {}): Row => ({ original_transaction_id: "9000000001", user_id: REWA, product_id: "p", plan: "educator", status: "active", expires_at: "2027-01-20T03:00:00.000Z", auto_renew: true, environment: "Production", currency: "NZD", last_signed_at: "2026-12-20T03:00:00.000Z", ...more });
const centre = { id: CENTRE, name: "Tūī Kindergarten", created_by: REWA };
const member = (id: string, role = "educator", status = "active") => ({ centre_id: CENTRE, user_id: id, role, status });

function world(profile: Row = {}, tables: Record<string, Row[]> = {}, ways: Array<"email" | "google" | "apple"> = ["email"]) {
  const db = new MemorySupabase({
    users: [user(REWA, "rewa@example.nz", ways)],
    tables: { profiles: [{ id: REWA, email: "rewa@example.nz", full_name: "Rewa Tane", plan: "free", subscription_status: "free", is_active: true, ...profile }], ...tables },
  });
  db.rpc.forget_person = () => null;
  return db;
}

const look = async (db: MemorySupabase, id: string | null = REWA) => told(await whatWouldGo({ person: signedInAs(db, id), now: () => NOW }));

async function remove(db: MemorySupabase, body: unknown = { confirm: CONFIRM }, { stripe = new MemoryStripe([], [], [], db.log), id = REWA as string | null, apple = async () => true } = {}) {
  return told(await deleteAccount(ask("DELETE", "/api/app/account", body), { person: signedInAs(db, id), now: () => NOW, stripe: () => stripe.client, revokeApple: apple }));
}

/** Nothing of theirs was touched. */
const untouched = (db: MemorySupabase) => {
  assert.ok(db.users.has(REWA));
  assert.deepEqual(db.log.filter((line) => !/^rpc consume/.test(line)), []);
};

test("what would go: their work, the links that would stop, and a plan with the day it is paid to", async () => {
  const later = "2027-01-10T00:00:00Z";
  const db = world(plan, {
    stories: [{ id: "s1", user_id: REWA }, { id: "s2", user_id: REWA }, { id: "s3", user_id: MOANA }],
    child_profiles: [{ id: "c1", user_id: REWA }],
    daily_captures: [{ id: "m1", user_id: REWA }],
    family_links: [{ id: "f1", user_id: REWA, expires_at: later }, { id: "f2", user_id: REWA, expires_at: later, revoked_at: "2026-12-01T00:00:00Z" }, { id: "f3", user_id: REWA, expires_at: "2026-12-01T00:00:00Z" }],
    story_checks: [{ id: "k1", user_id: REWA, status: "sent", expires_at: later }, { id: "k2", user_id: REWA, status: "sent", expires_at: "2026-12-01T00:00:00Z" }],
    leader_sets: [{ id: "l1", user_id: REWA, status: "sent", expires_at: later }, { id: "l2", user_id: REWA, status: "answered", expires_at: later, purged_at: "2026-12-20T00:00:00Z" }],
  });
  assert.deepEqual(await look(db), {
    status: 200,
    body: { stories: 2, children: 1, moments: 1, familyLinks: 1, openLeaderLinks: 2, websitePlan: { name: "Educator", paidUntil: "2027-01-14T21:10:00+00:00" }, appStorePlan: null, centre: null, needsApple: false },
  });
});

test("a leader in the free month: the people in the team, and nothing paid yet", async () => {
  const db = world({ ...plan, plan: "centre_starter", subscription_status: "trialing" }, { centres: [centre], centre_members: [member(REWA, "owner"), member(MOANA), member(TUI), member("7d3b1c52-4444-4000-8000-000000000004", "educator", "removed")] });
  const { body } = await look(db);
  assert.deepEqual(body.centre, { name: "Tūī Kindergarten", role: "owner", otherPeople: 2 });
  assert.deepEqual(body.websitePlan, { name: "Centre Starter", paidUntil: null });
});

test("an App Store plan says when it renews, or that it will not", async () => {
  const apple = { plan: "educator", subscription_status: "active", plan_source: "apple" };
  const { body } = await look(world(apple, { app_store_subscriptions: [appStore()] }, ["apple"]));
  assert.deepEqual([body.websitePlan, body.appStorePlan, body.needsApple], [null, { name: "Educator", renewsOn: "2027-01-20T03:00:00.000Z" }, true]);
  assert.deepEqual((await look(world(apple, { app_store_subscriptions: [appStore({ auto_renew: false })] }))).body.appStorePlan, { name: "Educator", renewsOn: null });
  assert.equal((await look(world({}, { app_store_subscriptions: [appStore({ status: "expired" })] }))).body.appStorePlan, null);
});

test("paying in both places: both are named, and the hidden one is not called by the other's name", async () => {
  const { body } = await look(world({ ...plan, plan: "educator_pro", plan_source: "apple" }, { app_store_subscriptions: [appStore({ plan: "educator_pro" })] }));
  assert.deepEqual([body.websitePlan, body.appStorePlan?.name], [{ name: "website", paidUntil: null }, "Educator Pro"]);
});

test("a count that cannot be read is not called nought", async () => {
  const db = world();
  db.broken.add("stories");
  assert.deepEqual(await look(db), { status: 500, body: { error: "We could not look up your account. Try again.", code: "failed" } });
  const early = world();
  early.missing.add("leader_sets");
  assert.equal((await look(early)).body.openLeaderLinks, 0, "a table that is not there yet holds nothing");
});

test("nothing happens without a sign in, or without the words", async () => {
  assert.equal((await look(world(), null)).status, 401);
  assert.equal((await remove(world(), { confirm: CONFIRM }, { id: null })).status, 401);
  for (const body of [null, {}, { confirm: true }, { confirm: "yes" }, "delete my account"]) {
    const db = world(plan);
    assert.deepEqual(await remove(db, body), { status: 400, body: { error: "Nothing was deleted.", code: "not_confirmed" } }, JSON.stringify(body));
    untouched(db);
  }
});

test("the order: the money stops, then the files, the records and the person, and only then are they told", async () => {
  const db = world(plan, {}, ["email", "apple"]);
  db.files = [`${REWA}/c1/a.jpg`, `${MOANA}/c1/b.jpg`];
  const asked: Row[] = [];
  db.rpc.forget_person = (args) => void asked.push(args);
  const stripe = new MemoryStripe([customer], [subscription], [{ id: "cs_1", customer: "cus_1", status: "open" }], db.log);
  const codes: string[][] = [];
  const answer = await remove(db, { confirm: CONFIRM, appleCode: "c0de" }, { stripe, apple: (async (code: string, person: string) => { db.log.push("apple"); codes.push([code, person]); return true; }) as never });
  assert.deepEqual(answer, { status: 200, body: { deleted: true, appleRevoked: true } });
  assert.deepEqual(db.log, [
    "stripe expire cs_1", "stripe cancel sub_1", "insert admin_audit_log", "apple", "files removed 1", "rpc forget_person",
    "stripe delete cus_1", `auth delete ${REWA}`, "rpc forget_person", "insert admin_audit_log",
  ]);
  assert.deepEqual(codes, [["c0de", `apple-${REWA}`]]);
  assert.deepEqual(asked[0], { p_user_id: REWA, p_email: "rewa@example.nz", p_proved: true }, "Apple vouches for the address");
  assert.deepEqual(db.files, [`${MOANA}/c1/b.jpg`], "nobody else's");
  assert.deepEqual(db.rows("admin_audit_log").map((row) => [row.action, row.target_id, row.details]), [["account_delete_started", REWA, {}], ["account_deleted", REWA, {}]]);
});

test("the goodbye says what is true for them, and goes to nobody else", async () => {
  const website = world(plan);
  await remove(website, {}, { stripe: new MemoryStripe([customer], [subscription]) });
  assert.equal(website.emails.length, 0, "not confirmed, so nothing is said");
  await remove(website, { confirm: CONFIRM }, { stripe: new MemoryStripe([customer], [subscription]) });
  assert.deepEqual([website.emails.length, website.emails[0].to, website.emails[0].subject], [1, ["rewa@example.nz"], "Your StoryLoop account is gone"]);
  assert.match(String(website.emails[0].text), /website plan has stopped/);
  assert.doesNotMatch(String(website.emails[0].text), /App Store|Rewa/);
  const apple = world({}, { app_store_subscriptions: [appStore()] });
  await remove(apple, { confirm: CONFIRM, appStoreAcknowledged: true });
  assert.match(String(apple.emails[0].text), /Apple keeps charging until you stop it.*Settings on your iPhone/);
  const free = world();
  await remove(free);
  assert.doesNotMatch(String(free.emails[0].text) + String(free.emails[0].html), /plan has stopped|Apple keeps|[—–]/);
});

test("an address nobody proved is said to be one, so that nothing meant for its real owner goes", async () => {
  const db = world();
  const asked: Row[] = [];
  db.rpc.forget_person = (args) => void asked.push(args);
  await remove(db);
  assert.deepEqual(asked.map((args) => args.p_proved), [false, false]);
});

test("a goodbye that will not send changes nothing about the answer", async () => {
  const db = world();
  db.broken.add("resend");
  assert.deepEqual((await remove(db)).body, { deleted: true, appleRevoked: false });
  assert.equal(db.users.has(REWA), false);
});

test("other people in the team: asked once more, by name and number, before the team closes", async () => {
  const tables = { centres: [centre], centre_members: [member(REWA, "owner"), member(MOANA), member(TUI)] };
  const db = world({}, tables);
  assert.deepEqual(await remove(db), { status: 409, body: { error: "Other people are in your team. Closing your account closes the team.", code: "centre_has_people", centre: { name: "Tūī Kindergarten", otherPeople: 2 } } });
  untouched(db);
  assert.equal((await remove(db, { confirm: CONFIRM, closeCentre: true })).status, 200);
  assert.equal((await remove(world({}, { centres: [centre], centre_members: [member(REWA, "owner")] }))).status, 200, "a team of one closes quietly");
  assert.equal((await remove(world({}, { centres: [{ ...centre, created_by: MOANA }], centre_members: [member(REWA), member(MOANA, "owner")] }))).status, 200, "an educator only leaves");
});

test("Apple keeps charging: they must know it, unless they have stopped it already", async () => {
  const db = world({}, { app_store_subscriptions: [appStore()] });
  assert.deepEqual(await remove(db), { status: 409, body: { error: "Apple keeps charging until you stop your subscription.", code: "app_store_plan" } });
  untouched(db);
  assert.equal((await remove(db, { confirm: CONFIRM, appStoreAcknowledged: true })).status, 200);
  assert.equal((await remove(world({}, { app_store_subscriptions: [appStore({ auto_renew: false })] }))).status, 200);
});

test("when the website plan cannot be stopped, nothing is deleted", async () => {
  const refusal = { status: 502, body: { error: "We could not stop your website plan, so nothing was deleted. Try again in a minute.", code: "billing_failed" } };
  const down = new MemoryStripe([customer], [subscription]);
  down.down = true;
  const db = world(plan);
  assert.deepEqual(await remove(db, { confirm: CONFIRM }, { stripe: down }), refusal);
  untouched(db);
  const lost = world(plan);
  assert.deepEqual(await remove(lost, { confirm: CONFIRM }, { stripe: new MemoryStripe([]) }), refusal, "Stripe does not know a customer we say is paying");
  untouched(lost);
});

test("somebody else's customer or plan is never touched, whatever our own row says", async () => {
  const other = { id: "cus_1", email: "moana@example.nz", metadata: { user_id: MOANA } };
  const theirs = { ...subscription, metadata: { user_id: MOANA } };
  const stripe = new MemoryStripe([other], [theirs], [{ id: "cs_1", customer: "cus_1", status: "open" }]);
  assert.equal((await remove(world({ stripe_customer_id: "cus_1" }), { confirm: CONFIRM }, { stripe })).status, 200);
  assert.deepEqual(stripe.log, []);
  const named = world(plan);
  assert.equal((await remove(named, { confirm: CONFIRM }, { stripe: new MemoryStripe([other], [theirs]) })).body.code, "billing_failed", "we say this is the plan they pay for, so a person must look");
  untouched(named);
});

test("the Stripe account is shared: another business's plan on the same customer goes on, and so does the customer", async () => {
  const stripe = new MemoryStripe([customer], [subscription, { id: "sub_9", customer: "cus_1", status: "active", metadata: { app: "something-else" } }]);
  assert.equal((await remove(world(plan), { confirm: CONFIRM }, { stripe })).status, 200);
  assert.deepEqual(stripe.log, ["cancel sub_1"]);
});

test("a customer without our mark is nobody's here, though its address is theirs: it may belong to another business", async () => {
  // Nobody has to prove the address they join with, and this Stripe account is shared. Every customer of ours has had its mark since April 2026.
  const shared = new MemoryStripe([{ id: "cus_1", email: "Rewa@Example.nz", metadata: {} }], [{ id: "sub_9", customer: "cus_1", status: "active", metadata: {} }]);
  assert.equal((await remove(world({ stripe_customer_id: "cus_1" }), { confirm: CONFIRM }, { stripe: shared })).status, 200);
  assert.deepEqual(shared.log, []);
});

test("every plan on their own customer stops, whatever state it is in", async () => {
  const plans = ["trialing", "past_due", "unpaid", "paused", "incomplete", "canceled", "incomplete_expired"].map((status, n) => ({ id: `sub_${n + 1}`, customer: "cus_1", status, metadata: {} }));
  const stripe = new MemoryStripe([customer], plans);
  assert.equal((await remove(world(plan), { confirm: CONFIRM }, { stripe })).status, 200);
  assert.deepEqual(stripe.log, ["cancel sub_1", "cancel sub_2", "cancel sub_3", "cancel sub_4", "cancel sub_5", "delete cus_1"]);
});

test("Stripe already forgot the customer: there is nothing to stop", async () => {
  assert.equal((await remove(world({ stripe_customer_id: "cus_gone" }))).status, 200);
  assert.equal((await remove(world({ stripe_customer_id: "cus_1" }), { confirm: CONFIRM }, { stripe: new MemoryStripe([{ id: "cus_1", deleted: true }]) })).status, 200);
});

test("a try that stops half way says what is true, leaves them signed in, and can be made again", async () => {
  const db = world(plan);
  const stripe = new MemoryStripe([customer], [{ ...subscription }], [], db.log);
  db.broken.add("forget_person");
  assert.deepEqual(await remove(db, { confirm: CONFIRM }, { stripe }), { status: 500, body: { error: "We could not finish. Your plan is stopped. Try again, or write to ariacareapp@gmail.com and we will finish it.", code: "failed" } });
  assert.ok(db.users.has(REWA));
  assert.equal(db.emails.length, 0, "they are not told it is gone");
  db.broken.clear();
  assert.equal((await remove(db, { confirm: CONFIRM }, { stripe })).status, 200);
  const free = world();
  free.broken.add("child-media");
  assert.equal((await remove(free)).body.error, "We could not finish. Try again, or write to ariacareapp@gmail.com and we will finish it.", "no plan, so none is said to have stopped");
  assert.ok(free.users.has(REWA));
});

test("a Stripe customer that will not go does not keep the person here, and is written down for the owner", async () => {
  const db = world(plan);
  const stripe = new MemoryStripe([customer], [subscription]);
  stripe.client.customers.del = (async () => { throw new Error("not now"); }) as never;
  assert.deepEqual((await remove(db, { confirm: CONFIRM }, { stripe })).body, { deleted: true, appleRevoked: false });
  assert.deepEqual(db.rows("admin_audit_log").at(-1)!.details, { stripe_customer_left: "cus_1" });
});

test("before the database is ready for it, nothing is stopped or deleted", async () => {
  const db = world(plan);
  db.missing.add("app_store_subscriptions");
  const stripe = new MemoryStripe([customer], [subscription]);
  assert.deepEqual((await remove(db, { confirm: CONFIRM }, { stripe })).status, 500);
  assert.deepEqual(stripe.log, []);
  untouched(db);
});

test("every file goes, however deep and however many, and a store that is not there holds none", async () => {
  const db = world();
  db.files = [...Array.from({ length: 230 }, (_, n) => `${REWA}/c1/${n}.jpg`), `${REWA}/c2/deep/er/z.mov`, `${REWA}/top.png`];
  assert.equal((await remove(db)).status, 200);
  assert.deepEqual(db.files, []);
  const none = world();
  none.missing.add("child-media");
  assert.equal((await remove(none)).status, 200);
});

test("Apple's side is asked only for somebody who signs in with Apple, and never stands in the way", async () => {
  let asked = 0;
  const apple = async () => { asked += 1; throw new Error("Apple is down"); };
  assert.deepEqual((await remove(world(), { confirm: CONFIRM, appleCode: "c0de" }, { apple })).body, { deleted: true, appleRevoked: false });
  assert.equal(asked, 0);
  assert.deepEqual((await remove(world({}, {}, ["apple"]), { confirm: CONFIRM }, { apple })).body, { deleted: true, appleRevoked: false });
  assert.equal(asked, 0, "no code, nothing to swap");
  assert.deepEqual((await remove(world({}, {}, ["apple"]), { confirm: CONFIRM, appleCode: "c0de" }, { apple })).body, { deleted: true, appleRevoked: false });
  assert.equal(asked, 1);
});

test("three tries an hour, and a question we asked back does not use one", async () => {
  const db = world({}, { app_store_subscriptions: [appStore()] });
  db.broken.add("forget_person");
  const sure = { confirm: CONFIRM, appStoreAcknowledged: true };
  for (let n = 0; n < 5; n += 1) assert.equal((await remove(db)).body.code, "app_store_plan");
  for (let n = 0; n < 3; n += 1) assert.equal((await remove(db, sure)).status, 500);
  assert.deepEqual(await remove(db, sure), { status: 429, body: { error: "Too many tries. Wait an hour, or write to ariacareapp@gmail.com.", code: "too_many" } });
});

test("somebody whose account is closed can still take it away", async () => {
  const db = world({ is_active: false });
  assert.equal((await look(db)).status, 200);
  assert.deepEqual((await remove(db)).body, { deleted: true, appleRevoked: false });
});
