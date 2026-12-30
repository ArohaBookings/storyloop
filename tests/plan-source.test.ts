import assert from "node:assert/strict";
import test from "node:test";
import { appStorePlanRefusal, appStoreStatementNote, isAppStorePlan, resolvePlan } from "../lib/plan-source";

// One profile, two shops (29 Dec 2026): the website takes money through Stripe, the iPhone app through Apple.

const educator = { plan: "educator", status: "active" };
const pro = { plan: "educator_pro", status: "active" };
const centre = { plan: "centre_starter", status: "active" };

test("whoever is live is the plan she has", () => {
  assert.equal(resolvePlan({ stripe: educator, apple: null }), "stripe");
  assert.equal(resolvePlan({ stripe: null, apple: educator }), "apple");
  assert.equal(resolvePlan({ stripe: null, apple: null }), null);
});

test("paying in both places: the higher plan, and the website when they are the same", () => {
  assert.equal(resolvePlan({ stripe: educator, apple: pro }), "apple");
  assert.equal(resolvePlan({ stripe: centre, apple: pro }), "stripe", "a leader's team never loses its plan to the leader's own");
  assert.equal(resolvePlan({ stripe: educator, apple: educator }), "stripe");
});

test("a plan on hold never locks out somebody who pays for another one", () => {
  const held = { plan: "educator_pro", status: "payment_required" };
  assert.equal(resolvePlan({ stripe: educator, apple: held }), "stripe");
  assert.equal(resolvePlan({ stripe: held, apple: educator }), "apple");
  assert.equal(resolvePlan({ stripe: { ...educator, status: "past_due" }, apple: held }), "stripe", "past due still opens everything");
});

test("an App Store plan is one Apple is paid for, not a plan that has ended", () => {
  assert.equal(isAppStorePlan({ plan: "educator", plan_source: "apple" }), true);
  assert.equal(isAppStorePlan({ plan: "free", plan_source: "apple" }), false);
  assert.equal(isAppStorePlan({ plan: "educator", plan_source: "stripe" }), false);
  assert.equal(isAppStorePlan({ plan: "educator" }), false, "nobody from before the app is one");
  assert.equal(isAppStorePlan(null), false);
});

test("a second plan is refused in words that say what to do, and that stay true once she has done it", () => {
  assert.equal(
    appStorePlanRefusal({ autoRenew: true, expiresAt: "2027-01-14T03:00:00.000Z", currency: "NZD" }),
    "You already have a plan through the App Store. Change or stop it in Settings on your iPhone, so you never pay twice.",
  );
  assert.equal(
    appStorePlanRefusal({ autoRenew: false, expiresAt: "2027-01-14T03:00:00.000Z", currency: "NZD" }),
    "You have stopped your App Store plan, and it runs until Thursday 14 January. You can start one here after that, so you never pay twice.",
  );
});

test("the statement wall says when more open and where to stop, with nothing to buy", () => {
  assert.equal(
    appStoreStatementNote({ status: "trialing", trialEndsAt: "2027-01-05T00:40:12.000Z" }),
    "Your free week through the App Store covers stories, with 3 statement drafts a month. It ends on Tuesday 5 January. Then your first month starts, with up to 30 a day. To change it or stop it, open Settings on your iPhone, tap your name, then Subscriptions.",
  );
  assert.match(appStoreStatementNote({ status: "trialing", trialEndsAt: null }), /a month\. When it ends, your first month starts, with up to 30 a day\./, "no date is better than a wrong one");
  assert.doesNotMatch(appStoreStatementNote({ status: "active", trialEndsAt: null }), /free week/);
});
