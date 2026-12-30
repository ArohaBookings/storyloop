import assert from "node:assert/strict";
import test from "node:test";
import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import AppStorePlanNote from "../components/app/AppStorePlanNote";
import { guardAdminAction, isUnexplainedPaidAccess } from "../lib/admin-guards";
import { appStoreRefusalFor, appStorePayers, appStoreSubscriptionsForMrr } from "../lib/app-store-plan-server";
import { cardBannerCopy, cardBannerStatus } from "../lib/card-banner";
import { ownPlanInTheWay } from "../lib/centre-start";
import { runLifecycleAutomation } from "../lib/email/automation";
import { renderLifecycleEmail } from "../lib/email/templates";
import { computeMrr } from "../lib/mrr";
import { buildNotifications, type NotificationFacts } from "../lib/notifications";
import { canOfferInAppSwitch, checkPlanChange } from "../lib/plan-change";
import { startTodayState, wallPayPath } from "../lib/start-today";
import { isFreeWeekProfile, isTrialingIndividual } from "../lib/statement-gate";
import { createAdminSupabase } from "../lib/supabase/admin";
import { MOANA, REWA, TUI } from "./fixtures/app-person";
import { MemorySupabase, type Row } from "./fixtures/memory-supabase";

(globalThis as unknown as { React: typeof React }).React = React;

/**
 * Somebody who pays in the iPhone app has a plan and no Stripe subscription (29 Dec 2026). Every place on the
 * website that looked for the Stripe one took them for a free account, a gift or a card that had failed.
 */
const paying = { plan: "educator", subscription_status: "active", stripe_subscription_id: null, stripe_customer_id: null, applied_access_code: null, plan_source: "apple" };
const freeWeek = { ...paying, subscription_status: "trialing" };
const gift = { ...paying, plan_source: null };

test("the App Store free week covers three statements a month, as the website's does", () => {
  assert.equal(isTrialingIndividual(freeWeek), true);
  assert.equal(isTrialingIndividual(paying), false, "a paid month covers thirty a day");
  assert.equal(isTrialingIndividual({ ...freeWeek, plan_source: undefined }), false, "a trial nobody sold is not one");
  assert.equal(isFreeWeekProfile({ ...freeWeek, trial_ends_at: "2027-01-05T00:00:00Z" }, { now: new Date("2026-12-30T00:00:00Z"), proMonthSubscriptionId: null }), true);
});

test("the statement wall never sends them to a checkout", () => {
  assert.equal(startTodayState(freeWeek, null), "not_eligible");
  assert.equal(wallPayPath(startTodayState(freeWeek, null)), "billing");
  assert.equal(startTodayState({ ...freeWeek, plan: "free", subscription_status: "cancelled" }, null), "free", "once it has ended they may start one here");
});

test("joining a centre does not say there is nothing to pay while Apple is charging", () => {
  assert.equal(ownPlanInTheWay(paying), true);
  assert.equal(ownPlanInTheWay(freeWeek), true);
  assert.equal(ownPlanInTheWay({ ...paying, plan: "free", subscription_status: "cancelled" }), false);
  assert.equal(ownPlanInTheWay(gift), false);
});

test("changing plan says where to do it, not that there is no subscription", () => {
  const check = checkPlanChange({ profile: { userId: REWA, plan: "educator", stripeSubscriptionId: null, stripeCustomerId: null, appStore: true }, subscription: null, targetPlan: "educator_pro" });
  assert.equal(check.ok, false);
  assert.equal(!check.ok && check.reason, "app_store_plan");
  assert.match(!check.ok ? check.message : "", /App Store.*Settings on your iPhone.*Subscriptions/);
  assert.equal(canOfferInAppSwitch(paying), false);
});

test("an admin cannot switch off, or change the plan of, somebody Apple is charging", () => {
  for (const action of ["disable", "set_plan"]) {
    const verdict = guardAdminAction(action, paying);
    assert.equal(verdict.allowed, false, action);
    assert.match(!verdict.allowed ? verdict.reason : "", /App Store/);
  }
  assert.equal(guardAdminAction("disable", { ...paying, plan: "free", subscription_status: "cancelled" }).allowed, true);
});

test("an App Store plan is not paid access that nobody can explain", () => {
  assert.equal(isUnexplainedPaidAccess(paying), false);
  assert.equal(isUnexplainedPaidAccess(gift), true, "the same plan with nobody paying still is");
});

const row = (more: Row = {}): Row => ({ original_transaction_id: "9000000001", user_id: REWA, product_id: "p", plan: "educator", status: "active", expires_at: "2027-01-14T03:00:00.000Z", auto_renew: true, environment: "Production", currency: "NZD", price_milliunits: 21000, last_signed_at: "2026-12-14T03:00:00.000Z", created_at: "2026-12-14T03:00:05.000Z", ...more });

test("the website refuses a second plan while the App Store one runs, and only then", async () => {
  const refusal = async (rows: Row[]) => {
    new MemorySupabase({ tables: { app_store_subscriptions: rows } });
    return appStoreRefusalFor(createAdminSupabase(), REWA);
  };
  assert.match((await refusal([row()])) ?? "", /^You already have a plan through the App Store\./);
  assert.match((await refusal([row({ auto_renew: false })])) ?? "", /^You have stopped your App Store plan, and it runs until Thursday 14 January\./);
  assert.match((await refusal([row({ status: "retry" })])) ?? "", /App Store/, "Apple may still collect it");
  assert.equal(await refusal([row({ status: "expired" })]), null);
  assert.equal(await refusal([row({ user_id: MOANA })]), null, "somebody else's plan");
});

test("a second plan is not sold when we cannot tell, and is sold as ever before the tables exist", async () => {
  const db = new MemorySupabase();
  db.broken.add("app_store_subscriptions");
  await assert.rejects(appStoreRefusalFor(createAdminSupabase(), REWA));
  db.broken.clear();
  db.missing.add("app_store_subscriptions");
  assert.equal(await appStoreRefusalFor(createAdminSupabase(), REWA), null);
});

test("a payment Apple could not take is Apple's to fix: no card button, and where to go", () => {
  assert.equal(cardBannerStatus({ ...paying, subscription_status: "past_due" }), "apple_past_due");
  assert.equal(cardBannerStatus({ ...paying, subscription_status: "payment_required" }), "apple_unpaid");
  assert.equal(cardBannerStatus(paying), null);
  for (const status of ["apple_past_due", "apple_unpaid"] as const) {
    const copy = cardBannerCopy(status);
    assert.equal(copy.button, null);
    assert.match(copy.line, /Apple.*Settings on your iPhone/);
    assert.doesNotMatch(copy.line, /pause|cancel|[—–]/i);
  }
});

const bell = (more: Partial<NotificationFacts>) =>
  buildNotifications({ now: new Date("2027-01-03T00:00:00Z"), plan: "educator", subscriptionStatus: "active", trialEndsAt: null, storiesThisMonth: 0, usageResetAt: null, monthlyLimit: null, referrals: [], quiet: null, wall: null, term: null, invites: [], appStore: true, ...more });

test("the bell sends them to their iPhone, never to a card or a Cancel button they do not have", () => {
  const notes = [
    ...bell({ subscriptionStatus: "past_due" }),
    ...bell({ subscriptionStatus: "payment_required" }),
    ...bell({ subscriptionStatus: "trialing", trialEndsAt: "2027-01-05T00:40:12Z", billingCurrency: "nzd" }),
  ];
  assert.deepEqual(notes.map((note) => note.kind), ["billing", "billing", "trial"]);
  for (const note of notes) {
    assert.match(note.body, /Settings on your iPhone/);
    assert.doesNotMatch(note.body, /in Billing|from Billing|Stripe/);
  }
  assert.match(notes[2].title, /Tuesday 5 January/);
  assert.match(notes[2].body, /at least a day before/, "Apple takes the money up to a day early");
});

test("the email before the first charge says how to stop it where it can be stopped", () => {
  const email = renderLifecycleEmail({ type: "trial_ending", userId: REWA, recipient: "rewa@example.nz", name: "Rewa", context: { appStore: true, trialEndsOn: "5 January 2027", planLabel: "Educator" } });
  assert.match(email.text, /5 January 2027/);
  assert.match(email.text, /Settings on your iPhone/);
  assert.match(email.text, /at least a day before/);
  assert.doesNotMatch(email.text + email.html, /Manage billing|cancel in one click|\/billing/);
  assert.equal(email.marketing, false);
});

test("the email run sends Apple's words to an App Store free week, and offers a payer no reward that could never reach them", async () => {
  const soon = new Date(Date.now() + 40 * 3_600_000).toISOString();
  const long = new Date(Date.now() - 90 * 86_400_000).toISOString();
  const person = (id: string, email: string, more: Row): Row => ({ id, email, full_name: "Rewa", plan: "educator", is_active: true, created_at: long, upgraded_at: long, last_story_at: new Date(Date.now() - 86_400_000).toISOString(), total_stories: 9, stories_this_month: 1, ...more });
  const db = new MemorySupabase({ tables: { profiles: [
    person(REWA, "rewa@example.nz", { plan_source: "apple", subscription_status: "trialing", trial_ends_at: soon }),
    person(MOANA, "moana@example.nz", { plan_source: "apple", subscription_status: "active" }),
    person(TUI, "tui@example.nz", { plan_source: "apple", subscription_status: "trialing", trial_ends_at: soon }),
  ], app_store_subscriptions: [row({ status: "trialing" }), row({ original_transaction_id: "2", user_id: MOANA }), row({ original_transaction_id: "3", user_id: TUI, status: "trialing", auto_renew: false })] } });
  const { sent } = await runLifecycleAutomation();
  const trial = db.emails.filter((email) => /free week ends/.test(String(email.subject)));
  assert.equal(trial.length, 1, "and somebody who has stopped it already is not told that a payment is coming");
  assert.deepEqual(trial[0].to, ["rewa@example.nz"]);
  assert.match(String(trial[0].text), /Settings on your iPhone/);
  assert.equal(sent.some((one) => one.type === "referral_invite" && one.status === "sent"), false, "a free month comes off a website bill, and they have none");
});

test("the monthly revenue counts them, at what they pay, and never a tester", async () => {
  new MemorySupabase({ tables: { app_store_subscriptions: [
    row(),
    row({ original_transaction_id: "2", user_id: MOANA, plan: "educator_pro", currency: "AUD", price_milliunits: 29000, status: "grace" }),
    row({ original_transaction_id: "3", user_id: TUI, status: "trialing" }),
    row({ original_transaction_id: "4", user_id: TUI, environment: "Sandbox" }),
    row({ original_transaction_id: "5", user_id: TUI, status: "retry" }),
    row({ original_transaction_id: "6", user_id: null }),
  ] } });
  const snapshot = computeMrr(await appStoreSubscriptionsForMrr(createAdminSupabase()), { storyLoopUserIds: new Set([REWA, MOANA, TUI]), audToNzd: 1.1 });
  assert.deepEqual(snapshot.active, { NZD: 21, AUD: 29 });
  assert.equal(snapshot.activeCustomers, 2);
  assert.deepEqual([snapshot.trialing.NZD, snapshot.trialingCustomers], [21, 1]);
  assert.deepEqual(snapshot.byPlan.map((plan) => plan.plan), ["educator", "educator_pro"]);
});

test("everybody Apple is charging, for the lists that only have a profile to go on", async () => {
  const db = new MemorySupabase({ tables: { app_store_subscriptions: [row(), row({ original_transaction_id: "2", user_id: MOANA, status: "expired" })] } });
  assert.deepEqual([...(await appStorePayers(createAdminSupabase()))], [[REWA, { stopped: false }]]);
  db.missing.add("app_store_subscriptions");
  assert.equal((await appStorePayers(createAdminSupabase())).size, 0);
});

test("the note where a card or a checkout would have been", () => {
  const words = (status: string) => renderToStaticMarkup(React.createElement(AppStorePlanNote, { status }));
  assert.match(words("active"), /App Store.*Settings on your iPhone.*Subscriptions/);
  assert.match(words("past_due"), /Apple could not take your last payment.*Payment &amp; Shipping/);
  assert.match(words("payment_required"), /new stories are on hold.*Payment &amp; Shipping/);
  for (const status of ["active", "trialing", "past_due", "payment_required"]) assert.doesNotMatch(words(status), /<a |<button|[—–]/, "nothing to press that would open a card page");
});
