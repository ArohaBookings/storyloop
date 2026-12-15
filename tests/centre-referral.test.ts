import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import type Stripe from "stripe";
import { CENTRE_REFERRAL_MONTHS, MAX_REFERRAL_CREDITS, planMonthlyAmountCents, referralCreditCurrency, referralCreditMonths } from "../lib/referrals";

test("a centre coming aboard is worth three months, an individual one", () => {
  assert.equal(referralCreditMonths("centre_starter"), CENTRE_REFERRAL_MONTHS);
  assert.equal(referralCreditMonths("centre_growth"), CENTRE_REFERRAL_MONTHS);
  assert.equal(referralCreditMonths("educator"), 1);
  assert.equal(referralCreditMonths("educator_pro"), 1);
});

test("the old alias for a centre plan still earns the centre reward", () => {
  // normalizePlanKey maps the legacy "centre" to centre_starter. An educator
  // whose referral landed on an older plan row must not be quietly underpaid.
  assert.equal(referralCreditMonths("centre"), CENTRE_REFERRAL_MONTHS);
});

test("an unknown or missing plan never earns more than the ordinary reward", () => {
  for (const value of [null, undefined, "", "free", "enterprise", 42, {}, []]) {
    assert.equal(referralCreditMonths(value), 1, `${JSON.stringify(value)} must not earn a centre reward`);
  }
});

test("the reward stays plainly payable for StoryLoop", () => {
  // The incentive has to survive contact with a spreadsheet or it gets pulled.
  const centreMonthly = planMonthlyAmountCents("centre_starter", "NZD");
  const educatorMonthly = planMonthlyAmountCents("educator", "NZD");
  const rewardCost = educatorMonthly * CENTRE_REFERRAL_MONTHS;
  assert.ok(rewardCost < centreMonthly, `a reward of ${rewardCost}c must cost less than one month of the centre plan (${centreMonthly}c)`);
  // Worst case: every one of an educator's allowed referrals is a centre.
  const worstCaseCost = rewardCost * MAX_REFERRAL_CREDITS;
  const revenueBrought = centreMonthly * 12 * MAX_REFERRAL_CREDITS;
  assert.ok(worstCaseCost * 20 < revenueBrought, "even the maximum payout must be small against the revenue it brings");
});

test("plan pricing is read per currency, so an Australian referrer is not paid in the wrong money", () => {
  assert.equal(planMonthlyAmountCents("educator", "NZD"), 2100);
  assert.equal(planMonthlyAmountCents("educator", "AUD"), 1900);
  assert.equal(planMonthlyAmountCents("free", "NZD"), 0, "a free plan has no monthly value to credit");
});

// Stripe keeps a customer balance per currency, so a credit in the wrong one is
// never applied. Proven in test mode on 10 Oct 2026: a never-billed customer given
// an NZ$21 credit then subscribed in A$ and was charged the full A$19.
test("a referral credit is only ever issued in the referrer's own billing currency", () => {
  const customer = (currency: string | null) => ({ id: "cus_x", object: "customer", currency }) as unknown as Stripe.Customer;
  assert.equal(referralCreditCurrency(customer("aud")), "AUD");
  assert.equal(referralCreditCurrency(customer("nzd")), "NZD");
  // Never billed: no guess, the reward waits as earned.
  assert.equal(referralCreditCurrency(customer(null)), null);
  assert.equal(referralCreditCurrency(customer("usd")), null);
  assert.equal(referralCreditCurrency({ id: "cus_x", object: "customer", deleted: true } as Stripe.DeletedCustomer), null);
});

// Regression: QA 15 Dec 2026 (polish 2). The educator's centre-link card said the same reward twice in a row
// ("If your centre subscribes on your code, you get 3 months..." then "If a centre plan starts on your link,
// 3 months of your own subscription are credited..."). Say the condition once; keep every fact.
test("the centre-link card states the reward condition once, with every fact kept", () => {
  const source = readFileSync(new URL("../components/app/CentreReferralCard.tsx", import.meta.url), "utf8");
  assert.equal((source.match(/If a centre plan starts on your link/g) ?? []).length, 0, "the repeated condition is gone");
  assert.equal((source.match(/If your centre subscribes on your code, you get \{months\} months of your own plan, free\./g) ?? []).length, 2, "the one condition, in both layouts");
  for (const fact of ["with no card needed", "credited to your own subscription automatically", "nothing to claim and nothing to chase", "On the free plan they are held for you"]) {
    assert.ok(source.includes(fact), `still says: ${fact}`);
  }
});
