import assert from "node:assert/strict";
import test from "node:test";
import { NextRequest } from "next/server";
import Stripe from "stripe";
import { POST as stripeWebhook } from "../app/api/stripe/webhook/route";
import { updateProfileForSubscription, writeStripePlan } from "../lib/stripe-profile-sync";
import { createAdminSupabase } from "../lib/supabase/admin";
import { REWA } from "./fixtures/app-person";
import { MemorySupabase, type Row } from "./fixtures/memory-supabase";

/**
 * One profile, two shops (29 Dec 2026). Stripe sends its messages when it likes and again when it is unsure, so one
 * about a website plan that has ended can arrive after somebody has bought a plan in the app.
 */
const END = 1_799_960_400; // 14 January 2027
const subscription = (more: Record<string, unknown> = {}) =>
  ({ id: "sub_1", status: "active", customer: "cus_1", metadata: { user_id: REWA, plan: "educator" }, trial_end: null, cancel_at: null, items: { data: [{ current_period_end: END }] }, ...more }) as unknown as Stripe.Subscription;
const website: Row = { id: REWA, email: "rewa@example.nz", plan: "educator", subscription_status: "active", stripe_customer_id: "cus_1", stripe_subscription_id: "sub_1" };
const appStore = (more: Row = {}): Row => ({ original_transaction_id: "9000000001", user_id: REWA, product_id: "p", plan: "educator", status: "active", expires_at: "2027-01-20T03:00:00.000Z", auto_renew: true, environment: "Production", currency: "NZD", last_signed_at: "2026-12-20T03:00:00.000Z", ...more });
const onApple: Row = { ...website, plan_source: "apple", current_period_end: "2027-01-20T03:00:00.000Z" };
const ENDED = { plan: "free", subscription_status: "cancelled", stripe_subscription_id: null, current_period_end: "2026-12-14T03:00:00.000Z" };

function world(profile: Row, apple: Row[] = []) {
  const db = new MemorySupabase({ tables: { profiles: [{ ...profile }], app_store_subscriptions: apple } });
  const now = () => {
    const { plan, subscription_status, plan_source, stripe_subscription_id } = db.rows("profiles")[0];
    return { plan, subscription_status, plan_source, stripe_subscription_id };
  };
  return { db, admin: createAdminSupabase(), now };
}

test("somebody who has never paid in the app: Stripe's word is written exactly as it always was", async () => {
  const { db, admin } = world({ ...website, plan: "free", subscription_status: "free", stripe_subscription_id: null });
  await updateProfileForSubscription(admin, subscription());
  const { upgraded_at, ...profile } = db.rows("profiles")[0];
  assert.ok(Date.now() - Date.parse(String(upgraded_at)) < 5_000);
  assert.deepEqual(profile, { ...website, trial_ends_at: null, current_period_end: new Date(END * 1000).toISOString() }, "and plan_source is never named, so it works before the database has it");
});

test("a late 'your plan has ended' from Stripe does not take away a plan paid for in the app", async () => {
  const { admin, now } = world(onApple, [appStore()]);
  await writeStripePlan(admin, { userId: REWA, customerId: "cus_1" }, ENDED, null);
  assert.deepEqual(now(), { plan: "educator", subscription_status: "active", plan_source: "apple", stripe_subscription_id: null });
});

test("nor when the message names only the Stripe customer", async () => {
  const { admin, now } = world(onApple, [appStore()]);
  await writeStripePlan(admin, { customerId: "cus_1" }, ENDED, null);
  assert.deepEqual(now(), { plan: "educator", subscription_status: "active", plan_source: "apple", stripe_subscription_id: null });
});

test("the website plan ends while both run: the App Store one takes over, dates and all", async () => {
  const { db, admin, now } = world({ ...website, plan_source: "stripe" }, [appStore({ plan: "educator", status: "trialing" })]);
  await writeStripePlan(admin, { userId: REWA }, ENDED, null);
  assert.deepEqual(now(), { plan: "educator", subscription_status: "trialing", plan_source: "apple", stripe_subscription_id: null });
  assert.equal(db.rows("profiles")[0].current_period_end, "2027-01-20T03:00:00.000Z");
  assert.equal(db.rows("profiles")[0].trial_ends_at, "2027-01-20T03:00:00.000Z");
});

test("a website plan ends for somebody whose App Store plan ended long ago: free, as ever", async () => {
  const { admin, now } = world(website, [appStore({ status: "expired" })]);
  await writeStripePlan(admin, { userId: REWA }, ENDED, null);
  assert.deepEqual(now(), { plan: "free", subscription_status: "cancelled", plan_source: null, stripe_subscription_id: null });
});

test("bought in both places: the higher plan shows, and the website one is remembered so they can be told", async () => {
  const pro = world({ ...onApple, plan: "educator_pro", stripe_subscription_id: null }, [appStore({ plan: "educator_pro" })]);
  await updateProfileForSubscription(pro.admin, subscription());
  assert.deepEqual(pro.now(), { plan: "educator_pro", subscription_status: "active", plan_source: "apple", stripe_subscription_id: "sub_1" });
  const leader = world(onApple, [appStore()]);
  await updateProfileForSubscription(leader.admin, subscription({ metadata: { user_id: REWA, plan: "centre_starter" } }));
  assert.deepEqual(leader.now(), { plan: "centre_starter", subscription_status: "active", plan_source: "stripe", stripe_subscription_id: "sub_1" }, "a centre never loses its team to its leader's own plan");
});

test("a card Stripe could not charge does not put an App Store plan on hold", async () => {
  const { admin, now } = world(onApple, [appStore()]);
  await writeStripePlan(admin, { customerId: "cus_1" }, { subscription_status: "payment_required", stripe_subscription_id: "sub_1" }, { plan: "educator", status: "payment_required" });
  assert.deepEqual(now(), { plan: "educator", subscription_status: "active", plan_source: "apple", stripe_subscription_id: "sub_1" });
});

test("a Stripe bill that is for no plan says nothing about an App Store one", async () => {
  const held = world({ ...onApple, subscription_status: "payment_required" }, [appStore({ status: "retry" })]);
  await writeStripePlan(held.admin, { customerId: "cus_1" }, { subscription_status: "active" }, undefined);
  assert.equal(held.now().subscription_status, "payment_required", "Apple has still not been paid");
  const { admin, now } = world({ ...website, subscription_status: "past_due" });
  await writeStripePlan(admin, { customerId: "cus_1" }, { subscription_status: "active" }, undefined);
  assert.equal(now().subscription_status, "active", "and is written as it always was for everybody else");
});

test("two profiles that carry one Stripe customer are both written, as they always were", async () => {
  const { db, admin } = world(website);
  db.rows("profiles").push({ ...website, id: "7d3b1c52-2222-4000-8000-000000000002" });
  await writeStripePlan(admin, { customerId: "cus_1" }, ENDED, null);
  assert.deepEqual(db.rows("profiles").map((row) => row.plan), ["free", "free"]);
});

test("when the App Store plans cannot be read, nothing is overwritten and Stripe is asked to try again", async () => {
  const { db, admin, now } = world(onApple, [appStore()]);
  db.broken.add("app_store_subscriptions");
  await assert.rejects(writeStripePlan(admin, { userId: REWA }, ENDED, null));
  assert.equal(now().plan, "educator");
  db.broken.clear();
  db.missing.add("app_store_subscriptions");
  await writeStripePlan(admin, { userId: REWA }, ENDED, null);
  assert.equal(now().plan, "free", "before the tables exist there is nothing to protect");
});

test("bought in the app in the very moment Stripe said the old plan had ended: they keep what they just paid for", async () => {
  const { db, admin, now } = world(website);
  db.afterRead = (table) => {
    if (table !== "app_store_subscriptions" || db.rows(table).length) return;
    db.rows(table).push(appStore());
    Object.assign(db.rows("profiles")[0], onApple);
  };
  await writeStripePlan(admin, { userId: REWA }, ENDED, null);
  assert.deepEqual(now(), { plan: "educator", subscription_status: "active", plan_source: "apple", stripe_subscription_id: null });
});

/** A message signed as Stripe signs it, given to the real webhook. */
async function fromStripe(db: MemorySupabase, type: string, object: Record<string, unknown>) {
  process.env.STRIPE_SECRET_KEY = "sk_test_not_a_key";
  process.env.STRIPE_WEBHOOK_SECRET = "whsec_for_tests";
  db.rpc.begin_stripe_webhook_event = () => "process";
  db.rpc.finish_stripe_webhook_event = () => null;
  const payload = JSON.stringify({ id: "evt_1", object: "event", type, created: 1_797_000_000, data: { object } });
  const signature = Stripe.webhooks.generateTestHeaderString({ payload, secret: "whsec_for_tests" });
  const response = await stripeWebhook(new NextRequest("https://storyloop.space/api/stripe/webhook", { method: "POST", headers: { "stripe-signature": signature }, body: payload }));
  assert.deepEqual([response.status, await response.json()], [200, { received: true }]);
}

test("the webhook: a late ending, a card that failed and a loose bill all leave an App Store plan alone", async () => {
  const messages: Array<[string, Record<string, unknown>]> = [
    ["customer.subscription.deleted", { ...subscription({ status: "canceled" }), object: "subscription" }],
    ["invoice.payment_failed", { object: "invoice", id: "in_1", customer: "cus_1", amount_due: 2100, currency: "nzd", next_payment_attempt: null }],
    ["invoice.paid", { object: "invoice", id: "in_2", customer: "cus_1", amount_paid: 0, currency: "nzd" }],
  ];
  for (const [type, object] of messages) {
    const { db, now } = world({ ...onApple, stripe_subscription_id: null, subscription_status: "past_due" }, [appStore({ status: "grace" })]);
    await fromStripe(db, type, object);
    assert.deepEqual([now().plan, now().subscription_status, now().plan_source], ["educator", "past_due", "apple"], type);
    if (type === "customer.subscription.deleted") assert.deepEqual(db.emails, [], "they are not on the free plan, so nobody tells them they are");
  }
});

test("the webhook: the same three for a website payer do what they always did", async () => {
  const after = async (type: string, object: Record<string, unknown>) => {
    const { db, now } = world({ ...website, subscription_status: "past_due" });
    await fromStripe(db, type, object);
    if (type === "customer.subscription.deleted") assert.equal(db.emails.length, 1, "told their plan has ended, as ever");
    return [now().plan, now().subscription_status, now().stripe_subscription_id];
  };
  assert.deepEqual(await after("customer.subscription.deleted", { ...subscription({ status: "canceled" }), object: "subscription" }), ["free", "cancelled", null]);
  assert.deepEqual(await after("invoice.payment_failed", { object: "invoice", id: "in_1", customer: "cus_1", amount_due: 2100, currency: "nzd", next_payment_attempt: null }), ["educator", "payment_required", "sub_1"]);
  assert.deepEqual(await after("invoice.paid", { object: "invoice", id: "in_2", customer: "cus_1", amount_paid: 0, currency: "nzd" }), ["educator", "active", "sub_1"]);
});
