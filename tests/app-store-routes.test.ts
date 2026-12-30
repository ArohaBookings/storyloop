import assert from "node:assert/strict";
import test from "node:test";
import { endLapsedAppStorePlans } from "../lib/app-store-plan-writer";
import { AppleUnsure } from "../lib/app/apple-signed";
import { postNotification, postTransactions } from "../lib/app/store";
import { createAdminSupabase } from "../lib/supabase/admin";
import { MOANA, REWA, ask, signedInAs, told, user } from "./fixtures/app-person";
import { PRO, appleSigner, freeWeek, notice, purchase, reader, signer } from "./fixtures/apple";
import { MemoryStripe } from "./fixtures/memory-stripe";
import { MemorySupabase, type Row } from "./fixtures/memory-supabase";

/** Paying through Apple (29 Dec 2026): what the phone sends after a purchase, and what Apple tells us itself. */
const at = (date: string) => Date.parse(date);
const NOW = "2026-12-29T00:42:00.000Z";
const website = { plan: "educator", subscription_status: "active", stripe_customer_id: "cus_1", stripe_subscription_id: "sub_1", current_period_end: "2027-01-14T00:00:00Z" };
const customer = { id: "cus_1", metadata: { user_id: REWA } };
const subscription = { id: "sub_1", customer: "cus_1", status: "active", metadata: { app: "storyloop", user_id: REWA, plan: "educator" }, trial_end: null, items: { data: [{ current_period_end: at("2027-01-14T00:00:00Z") / 1000 }] } };

function world(profile: Row = {}, tables: Record<string, Row[]> = {}) {
  const db = new MemorySupabase({
    users: [user(REWA, "rewa@example.nz"), user(MOANA, "moana@example.nz")],
    tables: { profiles: [{ id: REWA, email: "rewa@example.nz", full_name: "Rewa", plan: "free", subscription_status: "free", is_active: true, ...profile }, { id: MOANA, email: "moana@example.nz", plan: "free", subscription_status: "free" }], ...tables },
  });
  const stripe = new MemoryStripe([customer], [subscription], [{ id: "cs_1", customer: "cus_1", status: "open" }]);
  const deps = { now: () => new Date(NOW), apple: () => reader, stripe: () => stripe.client };
  const shown = (id = REWA) => {
    const row = db.rows("profiles").find((one) => one.id === id)!;
    return { plan: row.plan, status: row.subscription_status, source: row.plan_source ?? null };
  };
  return {
    db, stripe, shown,
    profile: () => db.rows("profiles")[0],
    row: () => db.rows("app_store_subscriptions")[0],
    money: () => db.rows("stripe_webhook_events").map((line) => [line.type, line.amount, line.user_id]),
    send: async (signed: unknown, { id = REWA as string | null, now = NOW, ...more } = {}) =>
      told(await postTransactions(ask("POST", "/api/app/store/transactions", { signedTransactions: signed }), { ...deps, person: signedInAs(db, id), now: () => new Date(now), ...more })),
    apple: async (signedPayload: unknown, more = {}) => told(await postNotification(ask("POST", "/api/app/store/notifications", { signedPayload }), { ...deps, ...more })),
  };
}
const EDUCATOR_ON = { plan: "educator", status: "active", source: "apple" };
const NOTHING = { plan: "free", status: "free", source: null };
const RECEIVED = { status: 200, body: { received: true } };

test("a free week bought on the phone opens the plan, and the answer is what the screen then shows", async () => {
  const { send, profile, row, money } = world({ monthly_story_limit_override: 10, applied_access_code: "tui" });
  const { status, body } = await send([await signer.sign(freeWeek())]);
  assert.deepEqual([status, body.applied], [200, 1]);
  assert.deepEqual(body.plan, {
    key: "educator", name: "Educator", status: "trialing", source: "app_store", trialEndsAt: "2027-01-05T00:30:00.000Z", periodEndsAt: "2027-01-05T00:30:00.000Z", willRenew: true,
    writingOnHold: false, paymentLate: false, canBuyInApp: false, cannotBuyReason: "app_plan", manageIn: "app_store", alsoPayingOnWebsite: false, canChangeInApp: true,
  });
  const { plan, subscription_status, plan_source, trial_ends_at, current_period_end, monthly_story_limit_override, upgraded_at, stripe_subscription_id } = profile();
  assert.deepEqual([plan, subscription_status, plan_source, trial_ends_at, current_period_end], ["educator", "trialing", "apple", "2027-01-05T00:30:00.000Z", "2027-01-05T00:30:00.000Z"]);
  assert.deepEqual([monthly_story_limit_override, upgraded_at, stripe_subscription_id], [null, NOW, undefined], "a code for ten stories does not cap somebody who pays");
  assert.deepEqual([row().user_id, row().status, row().environment], [REWA, "trialing", "Production"]);
  assert.deepEqual(money(), [["customer.subscription.created", 0, REWA]]);
});

test("the phone sends the same purchase at every start: the plan is there, and nothing is counted twice", async () => {
  const { send, db, money } = world();
  const signed = await signer.sign(purchase());
  await send([signed]);
  const before = structuredClone(db.rows("app_store_subscriptions"));
  assert.equal((await send([signed, signed])).body.applied, 2);
  assert.deepEqual(db.rows("app_store_subscriptions"), before);
  assert.deepEqual(money(), [["customer.subscription.created", 2100, REWA], ["invoice.paid", 2100, REWA]]);
});

test("somebody else's purchase never opens this account, and finds its own", async () => {
  const other = { status: 409, body: { error: "You bought this with a different StoryLoop account. Sign out, then sign in the way you did when you bought it.", code: "other_account" } };
  const { send, shown } = world();
  assert.deepEqual(await send([await signer.sign(purchase({ appAccountToken: MOANA.toUpperCase() }))]), other);
  assert.deepEqual([shown(REWA), shown(MOANA)], [NOTHING, EDUCATOR_ON]);
  const open = world();
  const unnamed = await signer.sign(purchase({ appAccountToken: undefined }));
  assert.equal((await open.send([unnamed])).status, 200, "bought on the App Store's own page: whoever brings it first");
  assert.deepEqual(await open.send([unnamed], { id: MOANA }), other);
  assert.deepEqual([open.shown(REWA), open.shown(MOANA)], [EDUCATOR_ON, NOTHING]);
});

test("somebody whose plan is over subscribes again from another StoryLoop account: it opens where they are now", async () => {
  // Apple keeps the same number for a subscription for ever, whoever starts it again.
  const { send, apple, shown, row } = world();
  await send([await signer.sign(purchase({ appAccountToken: MOANA }))], { id: MOANA });
  assert.deepEqual(shown(MOANA), EDUCATOR_ON);
  await apple(await notice("EXPIRED", 2, { tx: { appAccountToken: MOANA } }), { now: () => new Date("2027-02-01T00:00:00Z") });
  assert.equal(shown(MOANA).plan, "free");
  const again = purchase({ appAccountToken: REWA, transactionId: "90", purchaseDate: at("2027-02-10T00:00:00Z"), expiresDate: at("2027-03-10T00:00:00Z"), signedDate: at("2027-02-10T00:00:05Z") });
  const { status, body } = await send([await signer.sign(again)], { now: "2027-02-10T00:01:00Z" });
  assert.deepEqual([status, body.applied, row().user_id], [200, 1, REWA]);
  assert.deepEqual([shown(REWA), shown(MOANA).plan], [EDUCATOR_ON, "free"]);
});

test("a plan that is still running never moves to another account, whoever the next month names", async () => {
  const { send, shown, row } = world();
  await send([await signer.sign(purchase({ appAccountToken: MOANA }))], { id: MOANA });
  const renewed = purchase({ appAccountToken: REWA, transactionId: "91", purchaseDate: at("2027-01-28T00:00:00Z"), expiresDate: at("2027-02-28T00:00:00Z") });
  assert.equal((await send([await signer.sign(renewed)])).status, 409);
  assert.deepEqual([row().user_id, shown(MOANA), shown(REWA)], [MOANA, EDUCATOR_ON, NOTHING]);
});

test("a purchase left behind by a deleted account may be taken up, and its payments with it", async () => {
  const { send, shown, row, money, apple } = world();
  const gone = "7d3b1c52-7777-4000-8000-000000000007";
  await apple(await notice("SUBSCRIBED", 1, { tx: { appAccountToken: gone }, renew: {} }));
  assert.deepEqual([row().user_id, money()[1]], [null, ["invoice.paid", 2100, null]]);
  assert.equal((await send([await signer.sign(purchase({ appAccountToken: gone }))])).body.applied, 1);
  assert.deepEqual([shown(), row().user_id, money().map((line) => line[2])], [EDUCATOR_ON, REWA, [REWA, REWA]]);
});

test("a restore of a month that has ended is answered, and opens nothing", async () => {
  const { send, shown, db } = world();
  assert.deepEqual([(await send([await signer.sign(purchase())], { now: "2027-03-01T00:00:00Z" })).body.applied, shown()], [0, NOTHING]);
  assert.equal(db.rows("app_store_subscriptions").length, 0);
});

test("a purchase nobody at Apple signed opens nothing, and one bad one in a list stops the list", async () => {
  const refusal = { status: 400, body: { error: "We could not check that purchase with Apple. Try Restore in a minute.", code: "not_verified" } };
  const { send, shown, db } = world();
  const real = await signer.sign(purchase());
  const forged = await appleSigner().sign(purchase());
  for (const list of [undefined, null, "x", [], [5], [""], [forged], [real, forged], Array(11).fill(real), [real.slice(0, -4)]]) assert.deepEqual(await send(list), refusal, JSON.stringify(list)?.slice(0, 60));
  assert.deepEqual([shown(), db.rows("app_store_subscriptions").length], [NOTHING, 0]);
});

test("when Apple does not answer, or our own side breaks, the phone is told to keep the purchase", async () => {
  const { send, db } = world();
  const unsure = { ...reader, transaction: async () => { throw new AppleUnsure("later"); } };
  assert.deepEqual(await send([await signer.sign(purchase())], { apple: () => unsure } as never), { status: 503, body: { error: "Apple is not answering just now. Your purchase is safe. We will try again.", code: "apple_unreachable" } });
  db.broken.add("app_store_subscriptions");
  assert.deepEqual(await send([await signer.sign(purchase())]), { status: 500, body: { error: "Something went wrong. Try again in a minute.", code: "failed" } });
});

test("a payment we cannot write in the owner's log never keeps somebody from what they paid for", async () => {
  const { send, apple, db, shown, money } = world();
  db.broken.add("stripe_webhook_events");
  assert.equal((await send([await signer.sign(purchase())])).body.applied, 1);
  assert.deepEqual(shown(), EDUCATOR_ON);
  db.broken.clear();
  await apple(await notice("SUBSCRIBED", 1));
  assert.deepEqual(money(), [["invoice.paid", 2100, REWA]], "and it is written when Apple tells us itself");
});

test("a purchase needs a sign in", async () => {
  assert.equal((await world().send([await signer.sign(purchase())], { id: null })).status, 401);
});

test("paying in both places: never refused, the better plan shows, and they are told", async () => {
  const same = world({ ...website });
  const { body } = await same.send([await signer.sign(purchase())]);
  assert.deepEqual([body.applied, body.plan.source, body.plan.alsoPayingOnWebsite], [1, "website", true]);
  assert.deepEqual(same.shown(), { plan: "educator", status: "active", source: null });
  const better = world({ ...website });
  await better.send([await signer.sign(purchase({ productId: PRO }))]);
  assert.deepEqual([better.shown(), better.profile().stripe_subscription_id], [{ plan: "educator_pro", status: "active", source: "apple" }, "sub_1"]);
  assert.deepEqual(better.stripe.log, ["expire cs_1"], "a payment page still open in a browser cannot start another one");
});

test("a gift as good as what they bought stays a gift", async () => {
  const { send, shown } = world({ plan: "educator_pro", subscription_status: "admin_override" });
  await send([await signer.sign(purchase())]);
  assert.deepEqual(shown(), { plan: "educator_pro", status: "admin_override", source: null });
});

test("Apple's reviewers buy in the sandbox with the shop build: it opens, and is never money", async () => {
  const { send, shown, row, money } = world();
  assert.equal((await send([await signer.sign(purchase({ environment: "Sandbox" }))])).body.applied, 1);
  assert.deepEqual([shown(), row().environment, money()], [EDUCATOR_ON, "Sandbox", []]);
});

const HOUR = 3_600_000;
/** Somebody who got a plan from the test shop so many hours ago. */
const tester = (n: number, hours: number, more: Row = {}): Row => ({ original_transaction_id: `77${n}`, user_id: `7d3b1c52-7777-4000-8000-${String(n).padStart(12, "0")}`, product_id: "p", plan: "educator", status: "expired", environment: "Sandbox", last_signed_at: NOW, created_at: new Date(at(NOW) - hours * HOUR).toISOString(), updated_at: NOW, ...more });
const testers = (count: number, hours = 2) => Array.from({ length: count }, (_, n) => tester(n, hours));

test("the test shop opens a plan for ten accounts in 24 hours, and for the next nothing opens and the owner is told once", async () => {
  const test10 = await signer.sign(purchase({ environment: "Sandbox" }));
  const tenth = world({}, { app_store_subscriptions: testers(9) });
  assert.equal((await tenth.send([test10])).body.applied, 1);
  assert.deepEqual([tenth.shown(), tenth.db.emails.length], [EDUCATOR_ON, 0]);

  const next = world({}, { app_store_subscriptions: testers(10) });
  for (let again = 0; again < 2; again += 1) {
    const { status, body } = await next.send([test10]);
    assert.deepEqual([status, body.code], [503, "test_shop_full"], "nothing was opened, so the phone keeps it and brings it again");
  }
  assert.deepEqual(await next.apple(await notice("SUBSCRIBED", 1, { sandbox: true })), RECEIVED);
  assert.deepEqual([next.shown(), next.db.rows("app_store_subscriptions").length, next.db.emails.length], [NOTHING, 10, 1]);
  assert.match(String(next.db.emails[0].text), /test shop/);
});

test("a day later the test shop is open again, a tester who is in already goes on, and the real shop is never counted", async () => {
  const sandbox = purchase({ environment: "Sandbox" });
  const yesterday = world({}, { app_store_subscriptions: testers(10, 25) });
  assert.equal((await yesterday.send([await signer.sign(sandbox)])).body.applied, 1);
  const again = world({}, { app_store_subscriptions: [...testers(9), tester(20, 1, { user_id: REWA })] });
  assert.equal((await again.send([await signer.sign(sandbox)])).body.applied, 1);
  const real = world({}, { app_store_subscriptions: testers(10) });
  assert.equal((await real.send([await signer.sign(purchase())])).body.applied, 1);
  const shop = world({}, { app_store_subscriptions: testers(10).map((row) => ({ ...row, environment: "Production" })) });
  assert.equal((await shop.send([await signer.sign(sandbox)])).body.applied, 1);
});

test("a test purchase Apple told us of before anybody brought it is counted when somebody does", async () => {
  const { send, apple, shown } = world({}, { app_store_subscriptions: testers(10) });
  await apple(await notice("SUBSCRIBED", 1, { sandbox: true, tx: { appAccountToken: undefined }, renew: { appAccountToken: undefined } }));
  assert.equal((await send([await signer.sign(purchase({ environment: "Sandbox", appAccountToken: undefined }))])).body.code, "test_shop_full");
  assert.deepEqual(shown(), NOTHING);
});

// --------------------------------------------------------------- Apple's own notices

test("a whole life, told by Apple: started, stopped, kept, not paid, paid after all, ended", async () => {
  const { apple, shown, row, money } = world();
  const january = { transactionId: "2000000002", purchaseDate: at("2027-01-29T00:30:00Z"), expiresDate: at("2027-02-28T00:30:00Z"), transactionReason: "RENEWAL" };
  const steps: Array<[string, number, Parameters<typeof notice>[2], ReturnType<typeof shown>]> = [
    ["SUBSCRIBED", 1, { signed: "2026-12-29T00:31:00Z" }, EDUCATOR_ON],
    ["DID_CHANGE_RENEWAL_STATUS", 1, { signed: "2026-12-30T00:00:00Z", renew: { autoRenewStatus: 0 } }, EDUCATOR_ON],
    ["DID_CHANGE_RENEWAL_STATUS", 1, { signed: "2026-12-31T00:00:00Z" }, EDUCATOR_ON],
    ["DID_FAIL_TO_RENEW", 4, { signed: "2027-01-29T00:31:00Z", renew: { gracePeriodExpiresDate: at("2027-02-14T00:30:00Z") } }, { plan: "educator", status: "past_due", source: "apple" }],
    ["GRACE_PERIOD_EXPIRED", 3, { signed: "2027-02-14T00:31:00Z" }, { plan: "educator", status: "payment_required", source: "apple" }],
    ["DID_RENEW", 1, { signed: "2027-02-15T00:00:00Z", tx: { ...january, purchaseDate: at("2027-02-15T00:00:00Z"), expiresDate: at("2027-03-15T00:00:00Z") } }, EDUCATOR_ON],
    ["EXPIRED", 2, { signed: "2027-03-15T00:01:00Z", tx: { ...january, purchaseDate: at("2027-02-15T00:00:00Z"), expiresDate: at("2027-03-15T00:00:00Z") }, renew: { autoRenewStatus: 0 } }, { plan: "free", status: "cancelled", source: null }],
  ];
  for (const [type, status, more, after] of steps) {
    assert.deepEqual(await apple(await notice(type, status, more)), RECEIVED, type);
    assert.deepEqual(shown(), after, `${type} ${more?.signed}`);
  }
  assert.deepEqual([row().status, row().auto_renew], ["expired", false]);
  assert.deepEqual(money().map(([type]) => type), ["customer.subscription.created", "invoice.paid", "customer.subscription.updated", "customer.subscription.updated", "invoice.payment_failed", "invoice.paid", "customer.subscription.deleted"]);
  assert.ok(money().every((line) => line[2] === REWA));
});

test("money given back ends the plan at once, and money taken again brings it back", async () => {
  const { apple, shown, profile, money } = world();
  await apple(await notice("SUBSCRIBED", 1));
  await apple(await notice("REFUND", 5, { signed: "2027-01-03T00:00:00Z", tx: { revocationDate: at("2027-01-03T00:00:00Z") } }));
  assert.deepEqual([shown(), profile().trial_ends_at, profile().current_period_end], [{ plan: "free", status: "cancelled", source: null }, null, "2027-01-29T00:30:00.000Z"]);
  assert.deepEqual(money().at(-1), ["charge.refunded", 2100, REWA]);
  await apple(await notice("REFUND_REVERSED", 1, { signed: "2027-01-04T00:00:00Z" }));
  assert.deepEqual(shown(), EDUCATOR_ON);
});

test("money given back for an old month is written down, and does not end this one", async () => {
  const { apple, shown, money } = world();
  await apple(await notice("DID_RENEW", 1, { signed: "2027-01-29T00:31:00Z", tx: { transactionId: "2000000002", purchaseDate: at("2027-01-29T00:30:00Z"), expiresDate: at("2027-02-28T00:30:00Z") } }));
  await apple(await notice("REFUND", 1, { signed: "2027-02-10T00:00:00Z", tx: { revocationDate: at("2027-02-10T00:00:00Z") } }));
  assert.deepEqual([shown(), money().at(-1)], [EDUCATOR_ON, ["charge.refunded", 2100, REWA]]);
});

test("messages that cross or come twice change nothing", async () => {
  const { apple, row, db, money } = world();
  const stop = await notice("DID_CHANGE_RENEWAL_STATUS", 1, { signed: "2026-12-30T00:00:00Z", renew: { autoRenewStatus: 0 } });
  await apple(stop);
  await apple(await notice("SUBSCRIBED", 1, { signed: "2026-12-29T00:31:00Z" }));
  assert.equal(row().auto_renew, false, "the start came after the stop, and is older");
  const count = money().length;
  assert.deepEqual(await apple(stop), RECEIVED);
  assert.deepEqual([money().length, db.rows("app_store_events").length], [count, 2]);
  assert.ok(db.rows("app_store_events").every((event) => event.processed_at && !event.error));
});

test("the phone and Apple tell us in the same second: one plan, one payment", async () => {
  const { apple, send, db, money, shown } = world();
  const told = await notice("SUBSCRIBED", 1);
  let crossed = false;
  db.afterRead = (table) => {
    if (table !== "app_store_subscriptions" || crossed) return;
    crossed = true;
    // Written by the other way in, between our look and our write.
    db.rows(table).push({ original_transaction_id: "2000000001", user_id: REWA, product_id: "p", plan: "educator", status: "active", purchased_at: "2026-12-29T00:30:00.000Z", expires_at: "2027-01-29T00:30:00.000Z", auto_renew: true, environment: "Production", currency: "NZD", price_milliunits: 21_000, last_signed_at: "2026-12-29T00:30:00.000Z", updated_at: "2026-12-29T00:41:59.000Z" });
  };
  assert.equal((await send([await signer.sign(purchase())])).body.applied, 1);
  assert.deepEqual(await apple(told), RECEIVED);
  assert.deepEqual([crossed, db.rows("app_store_subscriptions").length, shown(), money().length], [true, 1, EDUCATOR_ON, 2]);
});

test("a notice that is not signed by Apple is refused and leaves no trace", async () => {
  const { apple, db, shown } = world();
  const stranger = appleSigner();
  for (const payload of [undefined, "", "x", 5, await stranger.sign({ notificationType: "SUBSCRIBED", notificationUUID: "n", data: {} }), "x".repeat(200_000)]) {
    assert.deepEqual(await apple(payload), { status: 400, body: { error: "That was not signed by Apple.", code: "not_verified" } }, String(payload).slice(0, 20));
  }
  assert.deepEqual([db.rows("app_store_events").length, shown()], [0, NOTHING]);
});

test("Apple's test, and news of something we do not sell, are answered and written down", async () => {
  const { apple, db, shown } = world();
  assert.deepEqual(await apple(await notice("TEST", undefined)), RECEIVED);
  assert.deepEqual(await apple(await notice("SUBSCRIBED", 1, { tx: { productId: "space.storyloop.app.other" } })), RECEIVED);
  assert.deepEqual([db.rows("app_store_events").map((event) => event.type), shown()], [["TEST", "SUBSCRIBED"], NOTHING]);
});

test("when we fail, Apple is told to send it again, and the second time it counts", async () => {
  const { apple, db, shown } = world();
  const signed = await notice("SUBSCRIBED", 1);
  const failure = { status: 500, body: { error: "Something went wrong. Try again in a minute.", code: "failed" } };
  assert.deepEqual(await apple(signed, { apple: () => ({ ...reader, notice: async () => { throw new AppleUnsure("later"); } }) }), failure);
  db.broken.add("app_store_subscriptions");
  assert.deepEqual(await apple(signed), failure);
  assert.deepEqual([db.rows("app_store_events")[0].processed_at ?? null, typeof db.rows("app_store_events")[0].error], [null, "string"]);
  db.broken.clear();
  assert.deepEqual([await apple(signed), shown(), db.rows("app_store_events")[0].error], [RECEIVED, EDUCATOR_ON, null]);
});

test("the App Store plan ends while the website one still runs: the website's takes its place", async () => {
  const { apple, send, shown, stripe, profile } = world({ ...website });
  await send([await signer.sign(purchase({ productId: PRO }))]);
  assert.equal(shown().plan, "educator_pro");
  const end = await notice("EXPIRED", 2, { signed: "2027-01-29T00:31:00Z", tx: { productId: PRO } });
  stripe.down = true;
  assert.equal((await apple(end)).status, 500, "Stripe is not answering: ask again, and take nothing away meanwhile");
  assert.equal(shown().plan, "educator_pro");
  stripe.down = false;
  assert.deepEqual(await apple(end), RECEIVED);
  assert.deepEqual([shown(), profile().stripe_subscription_id, profile().current_period_end], [{ plan: "educator", status: "active", source: "stripe" }, "sub_1", "2027-01-14T00:00:00.000Z"]);
});

test("the App Store plan ends after the website one did too: free, with nothing left behind", async () => {
  const { apple, send, shown, stripe, profile } = world({ ...website });
  await send([await signer.sign(purchase({ productId: PRO }))]);
  stripe.subscriptions[0].status = "canceled";
  await apple(await notice("EXPIRED", 2, { signed: "2027-01-29T00:31:00Z", tx: { productId: PRO } }));
  assert.deepEqual([shown(), profile().stripe_subscription_id], [{ plan: "free", status: "cancelled", source: null }, null]);
});

test("a plan whose end Apple never managed to tell us is ended a week later, and no other", async () => {
  const { db, shown, send } = world();
  await send([await signer.sign(purchase())]);
  db.rows("app_store_subscriptions").push({ ...db.rows("app_store_subscriptions")[0], original_transaction_id: "77", user_id: MOANA, expires_at: "2027-03-01T00:00:00.000Z" });
  const sweep = (now: string) => endLapsedAppStorePlans(createAdminSupabase(), () => new MemoryStripe().client, new Date(now));
  assert.deepEqual([await sweep("2027-02-01T00:00:00Z"), shown()], [0, EDUCATOR_ON]);
  assert.deepEqual([await sweep("2027-02-06T00:00:00Z"), shown()], [1, { plan: "free", status: "cancelled", source: null }]);
  assert.deepEqual(db.rows("app_store_subscriptions").map((row) => row.status), ["expired", "active"]);
  db.missing.add("app_store_subscriptions");
  assert.equal(await sweep("2027-09-01T00:00:00Z"), 0, "before the table exists there is nothing to end");
});

test("an ending that was written down but never reached the account is put right by the next sweep", async () => {
  const { db, shown, send } = world();
  await send([await signer.sign(purchase())]);
  const sweep = (now: string) => endLapsedAppStorePlans(createAdminSupabase(), () => new MemoryStripe().client, new Date(now));
  // The first sweep marks it over and then the profile cannot be written.
  Object.assign(db.rows("app_store_subscriptions")[0], { status: "expired" });
  assert.deepEqual(shown(), EDUCATOR_ON, "left behind");
  await sweep("2027-02-06T06:00:00Z");
  assert.deepEqual(shown(), { plan: "free", status: "cancelled", source: null });
});
