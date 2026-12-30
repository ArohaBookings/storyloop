import assert from "node:assert/strict";
import test from "node:test";
import { getAccount, patchAccount } from "../lib/app/account";
import { CENTRE, MOANA, REWA, TUI, ask, signedInAs, told, user } from "./fixtures/app-person";
import { MemorySupabase, type Row } from "./fixtures/memory-supabase";

// GET /api/app/account (29 Dec 2026): who this is, what they may do, and what is left.

const NOW = new Date("2026-12-29T00:42:00.000Z");
const free: Row = { id: REWA, email: "rewa@example.nz", full_name: "Rewa Tane", plan: "free", subscription_status: "free", stories_this_month: 2, total_stories: 14, last_reset_at: "2026-12-01T00:00:03.2+00:00", is_active: true, story_preferences: { defaultFramework: "NZ", preferredTone: "warm", exportStyle: "educa" } };
const paying: Row = { plan: "educator", subscription_status: "active", stripe_customer_id: "cus_1", stripe_subscription_id: "sub_1", current_period_end: "2027-01-14T21:10:00+00:00" };
const appStore: Row = { original_transaction_id: "9000000001", user_id: REWA, product_id: "space.storyloop.app.educator.monthly", plan: "educator", status: "trialing", expires_at: "2027-01-05T00:40:12.000Z", auto_renew: true, environment: "Production", last_signed_at: "2026-12-29T00:40:12.000Z" };

function world(profile: Row = {}, tables: Record<string, Row[]> = {}, person = user(REWA, "rewa@example.nz")) {
  return new MemorySupabase({ tables: { profiles: [{ ...free, ...profile }], ...tables }, users: [person] });
}
const account = async (db: MemorySupabase, id: string | null = REWA, now = NOW) => told(await getAccount({ person: signedInAs(db, id), now: () => now }));

test("a free educator: everything the app needs, in one answer", async () => {
  const db = world({ term_settings: { jurisdiction: "NZ", followsSchoolTerms: true } }, {
    educator_care: [{ user_id: REWA, writing_day: "tue", writing_hour: 9, writing_zone: "Pacific/Auckland", writing_email: false }],
    page_events: [{ event_type: "role_answered", user_id: REWA, metadata: { role: "educator" }, created_at: "2026-10-01T00:00:00Z" }],
  });
  assert.deepEqual(await account(db), {
    status: 200,
    body: {
      user: { id: REWA, email: "rewa@example.nz", emailHidden: false, name: "Rewa Tane", firstName: "Rewa", signedUpAt: "2026-09-02T21:14:09.118201Z", signInWith: ["email"] },
      active: true,
      plan: { key: "free", name: "Free", status: "free", source: "none", trialEndsAt: null, periodEndsAt: null, willRenew: null, writingOnHold: false, paymentLate: false, canBuyInApp: true, cannotBuyReason: null, manageIn: null, alsoPayingOnWebsite: false, canChangeInApp: false },
      stories: { limit: 3, used: 2, left: 1, freeAgainOn: "2027-01-01", total: 14 },
      statements: { limit: 3, left: 3 },
      settings: { defaultFramework: "NZ", preferredTone: "warm", likedPhrases: [], avoidedPhrases: [], pedagogyFocus: "balanced", privacyRules: [] },
      writingDay: { day: "tue", hour: 9, zone: "Pacific/Auckland", email: false },
      terms: { jurisdiction: "NZ", followsSchoolTerms: true, configured: true },
      role: "educator",
      centre: null,
      centreOffer: { freeUntil: "2027-01-31", freeDays: null },
      canBuyCentre: true,
      aiConsentAt: null,
      serverTime: "2026-12-29T00:42:00.000Z",
    },
  });
});

test("nobody signed in is told to sign in", async () => {
  assert.deepEqual(await account(world(), null), { status: 401, body: { error: "Please sign in again.", code: "signed_out" } });
});

test("a closed account is told so, so the app can sign out with the right words", async () => {
  const { status, body } = await account(world({ is_active: false }));
  assert.equal(status, 200);
  assert.equal(body.active, false);
});

test("last month's count is not this month's, until the monthly reset has run", async () => {
  const { body } = await account(world({ stories_this_month: 3, last_reset_at: "2026-12-01T00:00:03+00:00" }), REWA, new Date("2027-01-01T00:20:00Z"));
  assert.deepEqual(body.stories, { limit: 3, used: 0, left: 3, freeAgainOn: "2027-02-01", total: 14 });
});

const HERS = { term_settings: { jurisdiction: "NZ", followsSchoolTerms: true } };
/** So many stories in each month, on days nobody can argue about. */
const written = (months: Record<string, number>, over: Row = {}): Row[] => Object.entries(months).flatMap(([month, n]) => Array.from({ length: n }, (_, i) => ({ id: `${month}-${i}-${String(over.user_id ?? "")}`, user_id: REWA, story_text: "Kept.", created_at: `${month}-${String(10 + i).padStart(2, "0")}T01:00:00Z`, ...over })));
const fullMonths = async (profile: Row, stories: Row[], now = NOW) => (await account(world({ ...HERS, stories_this_month: 3, ...profile }, { stories }), REWA, now)).body.stories.fullMonths;

test("somebody who has used all their free stories hears for how many months in a row, this one with them", async () => {
  assert.equal(await fullMonths({}, written({ "2026-12": 3, "2026-11": 4, "2026-10": 3, "2026-09": 2, "2026-08": 3 })), 3, "September had two, so it stops there");
  assert.equal(await fullMonths({}, written({ "2026-12": 3 })), 1);
  assert.equal(await fullMonths({}, written({ "2026-12": 3, "2026-10": 3 })), 1, "a month with nothing in it ends the row");
  assert.equal(await fullMonths({}, written({ "2026-12": 1, "2026-11": 3 })), 2, "all three are used, also when two of them were deleted since");
  assert.equal(await fullMonths({}, [...written({ "2026-12": 3 }), ...written({ "2026-11": 3 }, { user_id: TUI })]), 1, "what somebody else wrote is not theirs");
  assert.equal(await fullMonths({ monthly_story_limit_override: 5, stories_this_month: 5 }, written({ "2026-12": 5, "2026-11": 4 })), 1, "somebody we gave five has used them at five");
  assert.equal(await fullMonths({}, written(Object.fromEntries(Array.from({ length: 20 }, (_, i) => [new Date(Date.UTC(2026, 11 - i, 1)).toISOString().slice(0, 7), 3])))), 12, "a year is as far as it looks");
});

test("a month is the month where they are, and the free stories come back when the server's month begins", async () => {
  const late = (at: string): Row => ({ id: at, user_id: REWA, story_text: "Kept.", created_at: at });
  // Two in the morning on the first of December in Auckland is nine in the evening on 30 November in Perth.
  const edge = [...written({ "2026-12": 3, "2026-11": 2 }), late("2026-11-30T13:00:00Z")];
  assert.equal(await fullMonths({}, edge), 1);
  assert.equal(await fullMonths({ term_settings: { jurisdiction: "WA", followsSchoolTerms: true } }, edge), 2);
  // One in the morning on New Year's Day: the server still counts December's three, so December is the month that is full.
  assert.equal(await fullMonths({}, written({ "2026-12": 3, "2026-11": 3, "2026-10": 1 }), new Date("2026-12-31T12:00:00Z")), 2);
});

test("it is left out when there is a story left, on a plan, and when it cannot be read, and takes nothing else with it", async () => {
  const stories = written({ "2026-12": 3, "2026-11": 3 });
  for (const profile of [{ stories_this_month: 2 }, { ...paying, stories_this_month: 3 }]) {
    const { body } = await account(world({ ...HERS, ...profile }, { stories }));
    assert.equal("fullMonths" in body.stories, false, JSON.stringify(profile));
  }
  const db = world({ ...HERS, stories_this_month: 3 }, { stories });
  db.missing.add("stories.created_at");
  const { status, body } = await account(db);
  assert.deepEqual([status, body.stories], [200, { limit: 3, used: 3, left: 0, freeAgainOn: "2027-01-01", total: 14 }]);
});

test("a counter that reads nought is checked against the stories themselves", async () => {
  const { body } = await account(world({ total_stories: 0 }, { stories: [{ id: "s1", user_id: REWA, story_text: "Kept." }] }));
  assert.equal(body.stories.total, 1);
});

test("a plan paid on the website is never sold again in the app", async () => {
  const { body } = await account(world(paying));
  assert.deepEqual(body.plan, { key: "educator", name: "Educator", status: "active", source: "website", trialEndsAt: null, periodEndsAt: "2027-01-14T21:10:00+00:00", willRenew: null, writingOnHold: false, paymentLate: false, canBuyInApp: false, cannotBuyReason: "website_plan", manageIn: "website", alsoPayingOnWebsite: false, canChangeInApp: false });
  assert.deepEqual(body.stories, { limit: null, used: 2, left: null, freeAgainOn: null, total: 14 });
  assert.deepEqual(body.statements, { limit: null, left: null });
});

test("a payment that is late, and one that has stopped the writing", async () => {
  const late = (await account(world({ ...paying, subscription_status: "past_due" }))).body.plan;
  assert.deepEqual([late.paymentLate, late.writingOnHold, late.canBuyInApp], [true, false, false]);
  const held = (await account(world({ ...paying, subscription_status: "payment_required" }))).body.plan;
  assert.deepEqual([held.paymentLate, held.writingOnHold, held.canBuyInApp], [false, true, false]);
});

test("the free week covers three statements a month, whoever takes the money", async () => {
  const week = { subscription_status: "trialing", trial_ends_at: "2027-01-05T00:40:12+00:00", current_period_end: "2027-01-05T00:40:12+00:00" };
  const website = (await account(world({ ...paying, ...week }))).body;
  assert.deepEqual(website.statements, { limit: 3, left: 3 });
  assert.equal(website.plan.trialEndsAt, "2027-01-05T00:40:12+00:00");
  const apple = (await account(world({ ...week, plan: "educator", plan_source: "apple" }, { app_store_subscriptions: [appStore] }))).body;
  assert.deepEqual(apple.statements, { limit: 3, left: 3 });
  assert.deepEqual(apple.plan, { key: "educator", name: "Educator", status: "trialing", source: "app_store", trialEndsAt: "2027-01-05T00:40:12+00:00", periodEndsAt: "2027-01-05T00:40:12+00:00", willRenew: true, writingOnHold: false, paymentLate: false, canBuyInApp: false, cannotBuyReason: "app_plan", manageIn: "app_store", alsoPayingOnWebsite: false, canChangeInApp: true });
});

test("whoever pays Apple can move to another plan in the app, and nobody else is told they can", async () => {
  const changes = async (profile: Row, row?: Row) => (await account(world(profile, row ? { app_store_subscriptions: [row] } : {}))).body.plan.canChangeInApp;
  assert.equal(await changes({ plan: "educator", plan_source: "apple", subscription_status: "active" }, { ...appStore, status: "active" }), true);
  assert.equal(await changes({ ...paying, plan: "educator_pro", plan_source: "apple" }, { ...appStore, plan: "educator_pro", status: "active" }), false, "not while the website charges them too");
  for (const profile of [{}, paying]) assert.equal(await changes(profile), false);
});

test("somebody paying in both places is told, whichever plan shows", async () => {
  const both = { ...paying, plan: "educator_pro", plan_source: "apple" };
  const { plan } = (await account(world(both, { app_store_subscriptions: [{ ...appStore, plan: "educator_pro", status: "active" }] }))).body;
  assert.deepEqual([plan.source, plan.alsoPayingOnWebsite, plan.canBuyInApp], ["app_store", true, false]);
  const website = (await account(world(paying, { app_store_subscriptions: [{ ...appStore, status: "active" }] }))).body.plan;
  assert.deepEqual([website.source, website.alsoPayingOnWebsite, website.canBuyInApp], ["website", true, false]);
});

test("an App Store plan that has ended leaves the button where it was", async () => {
  const { plan } = (await account(world({ subscription_status: "cancelled" }, { app_store_subscriptions: [{ ...appStore, status: "expired" }] }))).body;
  assert.deepEqual([plan.key, plan.source, plan.canBuyInApp, plan.willRenew], ["free", "none", true, null]);
});

test("a subscription Stripe may still charge blocks a second one, even when the plan reads free", async () => {
  const { plan } = (await account(world({ stripe_subscription_id: "sub_1", stripe_customer_id: "cus_1" }))).body;
  assert.deepEqual([plan.canBuyInApp, plan.cannotBuyReason], [false, "website_plan"]);
});

test("a gift is a gift, and is not sold over", async () => {
  const { plan } = (await account(world({ plan: "educator_pro", subscription_status: "admin_override" }))).body;
  assert.deepEqual([plan.source, plan.cannotBuyReason, plan.manageIn], ["given", "given", null]);
});

const team = (role: string, owner = TUI): Record<string, Row[]> => ({
  centres: [{ id: CENTRE, name: "Kōwhai House", created_by: owner }],
  centre_members: [{ centre_id: CENTRE, user_id: REWA, role, status: "active", shares_stories: true, joined_at: "2026-10-01T00:00:00Z" }],
});

test("a centre that covers them: its plan, nothing to pay, nothing to buy", async () => {
  const db = world({}, team("educator"));
  db.rows("profiles").push({ id: TUI, plan: "centre_starter", subscription_status: "trialing" });
  const { body } = await account(db);
  assert.deepEqual(body.plan, { key: "centre_starter", name: "Centre Starter", status: "active", source: "centre", trialEndsAt: null, periodEndsAt: null, willRenew: null, writingOnHold: false, paymentLate: false, canBuyInApp: false, cannotBuyReason: "centre_covers", manageIn: null, alsoPayingOnWebsite: false, canChangeInApp: false });
  assert.deepEqual(body.centre, { id: CENTRE, name: "Kōwhai House", role: "educator", isLeader: false, sharesStories: true, planRunning: true, waiting: null });
  assert.deepEqual(body.statements, { limit: null, left: null });
});

test("a leader: their own centre plan, and how many stories wait for an answer", async () => {
  const db = world({ ...paying, plan: "centre_starter", subscription_status: "trialing", trial_ends_at: "2027-01-31T10:59:00+00:00", current_period_end: "2027-01-31T10:59:00+00:00" }, {
    ...team("owner", REWA),
    stories: [{ id: "7d3b1c52-aaaa-4000-8000-00000000000a", user_id: MOANA, child_name: "Ari", story_text: "Ari built a tower.", observations: "Ari built a tower", outcomes: [], created_at: "2026-12-20T00:00:00Z" }],
  });
  db.rows("profiles").push({ id: MOANA, full_name: "Moana", plan: "free" });
  db.rows("centre_members").push({ centre_id: CENTRE, user_id: MOANA, role: "educator", status: "active", shares_stories: true, joined_at: "2026-10-01T00:00:00Z", shares_stories_since: "2026-10-02T00:00:00Z" });
  const { body } = await account(db);
  assert.deepEqual([body.plan.source, body.plan.cannotBuyReason, body.plan.manageIn], ["website", "centre_plan", "website"]);
  assert.deepEqual(body.centre, { id: CENTRE, name: "Kōwhai House", role: "owner", isLeader: true, sharesStories: true, planRunning: true, waiting: 1 });
  assert.deepEqual(body.statements, { limit: null, left: null });
});

test("a hidden Apple address: no made-up name, and the app is told it is hidden", async () => {
  const hidden = "k4t9w2zq8m@privaterelay.appleid.com";
  const person = user(REWA, hidden, ["apple"]);
  person.identities![0].identity_data = { ...person.identities![0].identity_data, custom_claims: { is_private_email: "true" } };
  const { body } = await account(world({ email: hidden, full_name: "k4t9w2zq8m" }, {}, person));
  assert.deepEqual([body.user.emailHidden, body.user.name, body.user.firstName], [true, null, null]);
});

test("a real address stays a real address when a hidden Apple ID is joined to it", async () => {
  const person = user(REWA, "rewa@example.nz", ["email", "apple"]);
  person.identities![1].identity_data = { email: "k4t9w2zq8m@privaterelay.appleid.com", sub: "apple", custom_claims: { is_private_email: true } };
  const { body } = await account(world({}, {}, person));
  assert.deepEqual([body.user.emailHidden, body.user.signInWith], [false, ["email", "apple"]]);
});

test("the start of an address is not a name, but a name that happens to match one is", async () => {
  assert.equal((await account(world({ full_name: "rewa" }))).body.user.name, null, "what the database fills in by itself");
  const kept = (await account(world({ full_name: "Rewa" }))).body.user;
  assert.deepEqual([kept.name, kept.firstName], ["Rewa", "Rewa"], "what they typed");
});

test("when they said yes to the AI is given back", async () => {
  const person = user(REWA, "rewa@example.nz");
  person.app_metadata.storyloop_ai_consent_at = "2026-12-01T19:20:00.000Z";
  assert.equal((await account(world({}, {}, person))).body.aiConsentAt, "2026-12-01T19:20:00.000Z");
});

test("an extra that cannot be read is empty by itself and takes nothing else with it", async () => {
  const db = world({ term_settings: { jurisdiction: "NZ", followsSchoolTerms: true } });
  for (const table of ["educator_care", "app_store_subscriptions"]) db.missing.add(table);
  db.missing.add("profiles.term_settings");
  db.broken.add("page_events");
  db.broken.add("count_allowance");
  const { status, body } = await account(db);
  assert.equal(status, 200);
  assert.deepEqual([body.writingDay, body.role, body.statements], [null, null, { limit: 3, left: null }]);
  assert.deepEqual(body.terms, { jurisdiction: "NZ", followsSchoolTerms: false, configured: false });
  assert.equal(body.plan.canBuyInApp, true, "before the App Store tables exist nobody can have a plan in them");
});

test("when the App Store plans cannot be read, the app sells nothing until they can", async () => {
  const db = world();
  db.broken.add("app_store_subscriptions");
  const { status, body } = await account(db);
  assert.equal(status, 200);
  assert.deepEqual([body.plan.canBuyInApp, body.plan.cannotBuyReason], [false, null]);
});

test("the website still reads every profile before plan_source is in the database", async () => {
  const db = world(paying);
  db.missing.add("profiles.plan_source");
  const { status, body } = await account(db);
  assert.equal(status, 200);
  assert.equal(body.plan.source, "website");
});

test("being here is noted once an hour, not on every look", async () => {
  const seen = async (last: string | null) => {
    const db = world({ last_seen_at: last });
    await account(db);
    return db.rows("profiles")[0].last_seen_at;
  };
  assert.equal(await seen(null), "2026-12-29T00:42:00.000Z");
  assert.equal(await seen("2026-12-28T23:41:00+00:00"), "2026-12-29T00:42:00.000Z");
  assert.equal(await seen("2026-12-29T00:10:00+00:00"), "2026-12-29T00:10:00+00:00");
});

// PATCH: their name, and their yes to the AI.
const save = async (db: MemorySupabase, body: unknown, id: string | null = REWA) => told(await patchAccount(ask("PATCH", "/api/app/account", body), { person: signedInAs(db, id), now: () => NOW }));

test("a name is kept on the profile and on the login, with a capital if they typed none", async () => {
  const db = world({ full_name: "rewa" });
  assert.deepEqual(await save(db, { name: "  rewa   tane " }), { status: 200, body: { ok: true, name: "Rewa tane", firstName: "Rewa", aiConsentAt: null } });
  assert.equal(db.rows("profiles")[0].full_name, "Rewa tane");
  assert.equal((db.users.get(REWA)!.user_metadata as Row).full_name, "Rewa tane");
  assert.equal((await save(world(), { name: "Te Rewa" })).body.name, "Te Rewa", "their own capitals are left alone");
  assert.equal((await save(world(), { name: "ānaru" })).body.name, "Ānaru");
});

test("what is not a name is refused, and nothing is changed", async () => {
  for (const name of ["", "   ", "rewa@example.nz", "7", "?!", "a".repeat(81), 12, null, ["Rewa"]]) {
    const db = world();
    assert.deepEqual(await save(db, { name }), { status: 400, body: { error: "Please add your name.", code: "bad_name" } }, JSON.stringify(name));
    assert.equal(db.rows("profiles")[0].full_name, "Rewa Tane");
  }
});

test("yes to the AI is kept with its date, the first yes keeps its date, and it can be taken back", async () => {
  const db = world();
  assert.deepEqual(await save(db, { aiConsent: true }), { status: 200, body: { ok: true, name: "Rewa Tane", firstName: "Rewa", aiConsentAt: "2026-12-29T00:42:00.000Z" } });
  assert.equal((db.users.get(REWA)!.app_metadata as Row).storyloop_ai_consent_at, "2026-12-29T00:42:00.000Z");
  const again = await told(await patchAccount(ask("PATCH", "/api/app/account", { aiConsent: true }), { person: signedInAs(db, REWA), now: () => new Date("2027-02-01T00:00:00Z") }));
  assert.equal(again.body.aiConsentAt, "2026-12-29T00:42:00.000Z");
  assert.equal((await save(db, { aiConsent: false })).body.aiConsentAt, null);
  assert.equal("storyloop_ai_consent_at" in (db.users.get(REWA)!.app_metadata as Row), false);
  assert.ok((db.users.get(REWA)!.app_metadata as Row).storyloop_onboarded_at, "what else we know about the account stays");
});

test("nothing to save, or something that is not a yes or a no, is refused", async () => {
  for (const body of [{}, { aiConsent: "yes" }, [], "name", undefined]) assert.deepEqual(await save(world(), body), { status: 400, body: { error: "There was nothing to save.", code: "nothing_sent" } }, JSON.stringify(body));
});

test("saving needs a sign in and an open account, and says when it did not work", async () => {
  assert.equal((await save(world(), { name: "Rewa" }, null)).status, 401);
  assert.deepEqual((await save(world({ is_active: false }), { name: "Rewa" })).body.code, "account_off");
  const down = world();
  down.broken.add("auth");
  assert.deepEqual(await save(down, { aiConsent: true }), { status: 500, body: { error: "That didn't save. Try again.", code: "failed" } });
});

// ---- A centre, started free with no card. ----

const DEAL = (await_: Record<string, unknown>) => await_.centreOffer;
test("the centres' deal: until 31 January for one that starts this year, 30 days after that, and only for somebody it is true for", async () => {
  assert.deepEqual(DEAL((await account(world())).body), { freeUntil: "2027-01-31", freeDays: null });
  assert.deepEqual(DEAL((await account(world(), REWA, new Date("2026-12-31T11:00:00Z"))).body), { freeUntil: null, freeDays: 30 }, "from the first minute of 2027 in New Zealand");
  const covered = world({}, team("educator"));
  covered.rows("profiles").push({ id: TUI, plan: "centre_starter", subscription_status: "active" });
  const had = world({}, { centres: [{ id: CENTRE, name: "Kōwhai House", created_by: REWA }] });
  for (const [why, db] of Object.entries({ covered, "has a plan": world(paying), "has had a centre": had, "leads one with no plan": world({}, team("owner", REWA)) })) assert.equal(DEAL((await account(db)).body), null, why);
});

test("a centre plan can be bought by whoever has no centre or owns theirs, never for somebody else's", async () => {
  const can = async (db: MemorySupabase) => (await account(db)).body.canBuyCentre;
  assert.equal(await can(world()), true);
  assert.equal(await can(world({}, team("owner", REWA))), true, "their centre's plan has ended");
  assert.equal(await can(world({}, team("educator"))), false);
  assert.equal(await can(world({}, team("admin"))), false);
  assert.equal(await can(world(paying)), false, "the website takes their money");
  assert.equal(await can(world({ plan: "educator", plan_source: "apple", subscription_status: "active" }, { app_store_subscriptions: [{ ...appStore, status: "active" }] })), true, "Apple moves them up");
});

test("the last week of a centre's free time, with no card: the one website plan that may be carried on in the app, because it ends by itself", async () => {
  const leader = (end: string) => world({ ...paying, plan: "centre_starter", subscription_status: "trialing", trial_ends_at: end, current_period_end: end }, team("owner", REWA));
  const asked: string[] = [];
  const stripe = (sub: object | Error) => () => ({ subscriptions: { retrieve: async (id: string) => { asked.push(id); if (sub instanceof Error) throw sub; return sub; } } }) as never;
  const free = { status: "trialing", default_payment_method: null, trial_settings: { end_behavior: { missing_payment_method: "cancel" } }, customer: { invoice_settings: { default_payment_method: null } } };
  const plan = async (end: string, sub: object | Error, more: Row[] = []) => {
    const db = leader(end);
    if (more.length) db.tables.set("app_store_subscriptions", more);
    return (await told(await getAccount({ person: signedInAs(db, REWA), now: () => NOW, stripe: stripe(sub) }))).body.plan;
  };
  const soon = "2027-01-04T10:59:00+00:00";
  assert.deepEqual((({ canBuyInApp, cannotBuyReason }) => [canBuyInApp, cannotBuyReason])(await plan(soon, free)), [true, null]);
  assert.deepEqual(asked, ["sub_1"]);
  for (const [why, sub] of Object.entries({ "a card is on it": { ...free, default_payment_method: "pm_1" }, "a card is on them": { ...free, customer: { invoice_settings: { default_payment_method: "pm_1" } } }, "it would be charged": { ...free, trial_settings: null }, "it has begun": { ...free, status: "active" }, "nobody answers": new Error("down") })) {
    assert.deepEqual((({ canBuyInApp, cannotBuyReason }) => [canBuyInApp, cannotBuyReason])(await plan(soon, sub)), [false, "centre_plan"], why);
  }
  asked.length = 0;
  assert.equal((await plan("2027-01-31T10:59:00+00:00", free)).canBuyInApp, false, "not weeks before it ends: they would pay for time that is free");
  assert.deepEqual(asked, [], "and nobody is asked for nothing");
  const both = await plan(soon, free, [{ ...appStore, plan: "centre_starter", status: "trialing" }]);
  assert.deepEqual([both.canBuyInApp, both.cannotBuyReason, both.alsoPayingOnWebsite], [false, "app_plan", false], "bought: nothing is paid on the website, so nobody is told that it is");
});
