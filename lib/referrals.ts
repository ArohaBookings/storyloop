import Stripe from "stripe";
import { createAdminSupabase } from "@/lib/supabase/admin";
import { PLAN_DEFINITIONS, normalizePlanKey, type CurrencyCode, type PlanKey } from "@/lib/plans";

/** A referrer can earn at most this many free months, ever. */
export const MAX_REFERRAL_CREDITS = 5;

/**
 * Discount the referred person gets on their first month. 100 = the first
 * month free (Oct 2026, Leo: "bump the referral to a free month"; it was 10%,
 * which nobody passes on to a colleague). Give a month, get a month.
 */
export const REFERRED_DISCOUNT_PERCENT = 100;

/** How the referred person's reward reads in copy: "their first month free". */
export function referredRewardText(percent: number = REFERRED_DISCOUNT_PERCENT) {
  return percent >= 100 ? "their first month free" : `${percent}% off their first month`;
}

/**
 * Free months an educator earns when a CENTRE subscribes on their code.
 *
 * "Get your centre on board." An educator quietly using StoryLoop on their own
 * NZ$21 plan is the person best placed to put it in front of the one person who
 * can buy it for everybody, and they are doing that conversation for free today.
 *
 * Three months rather than one because the two acts are not comparable: telling
 * a colleague costs nothing, while getting a director to move a budget line
 * takes weeks and some professional capital. The arithmetic is also plainly in
 * StoryLoop's favour, which is how an incentive stays payable: a centre plan is
 * NZ$109 a month, so three free educator months cost about NZ$63 against
 * NZ$1,308 of first-year revenue.
 */
export const CENTRE_REFERRAL_MONTHS = 3;

/**
 * How many free months this referral is worth. Pure, so the rule can be read
 * and tested without a Stripe account.
 */
export function referralCreditMonths(referredPlan: unknown): number {
  const key = normalizePlanKey(referredPlan);
  return key === "centre_starter" || key === "centre_growth" ? CENTRE_REFERRAL_MONTHS : 1;
}

/**
 * Stripe coupon id used for that discount. Created on demand, then reused. A
 * new id for the free month, so the old 10% coupon (storyloop_referral_10) can
 * never be picked up by mistake.
 */
/**
 * A referred educator's free month is the first invoice: the coupon is "once",
 * and Stripe spends a "once" coupon on the first invoice it finalises. With the
 * 7-day free week that first invoice is the NZ$0 trial invoice, so the free
 * month was used up on nothing and the first paid month was charged in full
 * (found 9 December 2026, before anyone had been referred). So a referred
 * checkout has no separate free week: the first month itself is free, and the
 * referrer's month is earned on the first paid invoice a month later. Pure.
 */
export function referredCheckoutTrialDays(trialDays: number, referralFirstMonth: boolean): number {
  return referralFirstMonth ? 0 : trialDays;
}

const REFERRAL_COUPON_ID = "storyloop_referral_first_month";

// Deliberately excludes I, L, O, 0 and 1 so a code read aloud or written on a
// staffroom whiteboard cannot be mistyped.
const CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

function randomCode(length = 7) {
  let out = "";
  for (let i = 0; i < length; i += 1) {
    out += CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)];
  }
  return out;
}

/**
 * Returns the user's referral code, creating one if they do not have it yet.
 * Safe to call repeatedly and safe under races: the unique index is the
 * authority, and a collision simply retries with a new code.
 */
export async function getOrCreateReferralCode(userId: string): Promise<string | null> {
  const admin = createAdminSupabase();
  const { data: existing } = await admin
    .from("profiles")
    .select("referral_code")
    .eq("id", userId)
    .maybeSingle();

  if (existing?.referral_code) return existing.referral_code;

  for (let attempt = 0; attempt < 6; attempt += 1) {
    const code = randomCode();
    const { error } = await admin.from("profiles").update({ referral_code: code }).eq("id", userId);
    if (!error) return code;
    // 23505 = unique violation: the code was taken, try another.
    if ((error as { code?: string }).code !== "23505") {
      console.error("Referral code assignment failed:", error);
      return null;
    }
  }
  return null;
}

/** Resolve a share code to the user who owns it. */
export async function findReferrerByCode(code: string): Promise<string | null> {
  const clean = code.trim().toUpperCase();
  if (!clean) return null;
  const admin = createAdminSupabase();
  const { data } = await admin
    .from("profiles")
    .select("id")
    .eq("referral_code", clean)
    .maybeSingle();
  return data?.id ?? null;
}

/**
 * Record that `referredUserId` signed up through `code`.
 * Returns false when the referral is not valid (unknown code, self-referral,
 * or the user was already referred by someone else).
 */
export async function recordReferralSignup(referredUserId: string, code: string) {
  const referrerId = await findReferrerByCode(code);
  if (!referrerId) return false;
  if (referrerId === referredUserId) return false;

  const admin = createAdminSupabase();
  const { error } = await admin.from("referrals").insert({
    referrer_id: referrerId,
    referred_user_id: referredUserId,
    referral_code: code.trim().toUpperCase(),
    status: "pending",
  });
  // Unique violation means this person was already referred; keep the first one.
  if (error && (error as { code?: string }).code !== "23505") {
    console.error("Referral signup record failed:", error);
    return false;
  }
  if (error) return false;

  await admin.from("profiles").update({ referred_by: referrerId }).eq("id", referredUserId);
  await notifyReferrer(referrerId, { kind: "joined", referredUserId });
  return true;
}

/**
 * Tells the referrer what happened (3 Nov 2026): someone joined with their
 * link, or their free month has been credited. The "earned" email existed but
 * was never sent. Never allowed to break a signup or a webhook.
 */
export async function notifyReferrer(
  referrerId: string,
  event: { kind: "joined"; referredUserId: string } | { kind: "earned"; months: number; balanceTransactionId: string },
) {
  try {
    const admin = createAdminSupabase();
    const { data: referrer } = await admin
      .from("profiles")
      .select("id, email, full_name, plan, subscription_status, is_internal, story_preferences")
      .eq("id", referrerId)
      .maybeSingle();
    if (!referrer?.email) return;
    const { sendLifecycleEmail } = await import("@/lib/email/send");
    const framework = (referrer.story_preferences as { defaultFramework?: string } | null)?.defaultFramework ?? null;
    if (event.kind === "joined") {
      const paying = normalizePlanKey(referrer.plan) !== "free" && ["active", "trialing", "past_due", "admin_override"].includes(String(referrer.subscription_status ?? ""));
      await sendLifecycleEmail({
        type: "referral_joined",
        userId: referrer.id,
        recipient: referrer.email,
        name: referrer.full_name,
        force: true,
        idempotencyKey: `referral_joined-${event.referredUserId}`,
        metadata: { referred_user_id: event.referredUserId },
        context: { referrerPaying: paying },
        defaultFramework: framework,
      });
    } else {
      const earned = await countCreditedReferrals(referrerId);
      await sendLifecycleEmail({
        type: "referral_earned",
        userId: referrer.id,
        recipient: referrer.email,
        name: referrer.full_name,
        force: true,
        idempotencyKey: `referral_earned-${event.balanceTransactionId}`,
        metadata: { balance_transaction: event.balanceTransactionId, months: event.months },
        context: { creditLabel: event.months > 1 ? `${event.months} free months` : "a free month", referralsEarned: earned },
        defaultFramework: framework,
      });
    }
  } catch (error) {
    console.error("Referral email failed (nothing else affected):", error);
  }
}

/** How many free months this referrer has already been granted. */
export async function countCreditedReferrals(referrerId: string) {
  const admin = createAdminSupabase();
  const { count } = await admin
    .from("referrals")
    .select("id", { count: "exact", head: true })
    .eq("referrer_id", referrerId)
    .eq("status", "credited");
  return count ?? 0;
}

/** The monthly price of a plan, in cents, in the given currency. */
export function planMonthlyAmountCents(plan: PlanKey | string, currency: CurrencyCode) {
  const key = normalizePlanKey(plan);
  const definition = PLAN_DEFINITIONS.find((entry) => entry.key === key);
  if (!definition) return 0;
  return Math.round(definition.price[currency] * 100);
}

/**
 * The currency a referral credit must be issued in: the referrer's own Stripe
 * billing currency, or null when they have never been billed. Stripe keeps a
 * balance per currency, so a credit in any other currency is never applied. Pure.
 */
export function referralCreditCurrency(customer: Stripe.Customer | Stripe.DeletedCustomer): CurrencyCode | null {
  if ("deleted" in customer && customer.deleted) return null;
  const currency = ((customer as Stripe.Customer).currency ?? "").toUpperCase();
  return currency === "NZD" || currency === "AUD" ? currency : null;
}

/**
 * The first-month-free coupon for referred users. Created once, then reused.
 * `duration: "once"` means it only ever applies to the first invoice.
 */
export async function getOrCreateReferralCoupon(stripe: Stripe) {
  try {
    return await stripe.coupons.retrieve(REFERRAL_COUPON_ID);
  } catch {
    return await stripe.coupons.create({
      id: REFERRAL_COUPON_ID,
      percent_off: REFERRED_DISCOUNT_PERCENT,
      duration: "once",
      name: "StoryLoop referral - first month free",
      metadata: { app: "storyloop" },
    });
  }
}

export type ReferralCreditResult =
  | { granted: false; reason: "no_referral" | "already_credited" | "capped" | "no_customer" | "error" }
  | { granted: true; amountCents: number; currency: string; balanceTransactionId: string; referrerId: string; months: number };

/**
 * Grant the referrer one free month because `referredUserId` just paid.
 *
 * Idempotency is layered so a webhook replay can never double-credit:
 *  1. the referral row must still be `pending`
 *  2. `stripe_invoice_id` is unique, so the same invoice can only ever land once
 *  3. the 5-credit cap is re-checked immediately before granting
 *
 * The credit is applied as a negative Stripe customer balance transaction,
 * which Stripe automatically consumes on the referrer's next invoice.
 */
export async function grantReferralCreditForPayment(
  stripe: Stripe,
  referredUserId: string,
  invoiceId: string
): Promise<ReferralCreditResult> {
  const admin = createAdminSupabase();

  const { data: referral } = await admin
    .from("referrals")
    .select("id, referrer_id, status")
    .eq("referred_user_id", referredUserId)
    .maybeSingle();

  if (!referral) return { granted: false, reason: "no_referral" };
  if (referral.status !== "pending") return { granted: false, reason: "already_credited" };

  const alreadyCredited = await countCreditedReferrals(referral.referrer_id);
  if (alreadyCredited >= MAX_REFERRAL_CREDITS) {
    await admin
      .from("referrals")
      .update({ status: "capped", qualified_at: new Date().toISOString() })
      .eq("id", referral.id)
      .eq("status", "pending");
    return { granted: false, reason: "capped" };
  }

  // What the referred person actually subscribed to decides the size of the
  // reward: a centre coming aboard is worth three months, an individual one.
  const { data: referred } = await admin
    .from("profiles")
    .select("plan")
    .eq("id", referredUserId)
    .maybeSingle();
  const months = referralCreditMonths(referred?.plan);

  const { data: referrer } = await admin
    .from("profiles")
    .select("id, plan, stripe_customer_id, story_preferences")
    .eq("id", referral.referrer_id)
    .maybeSingle();

  const markEarned = async (): Promise<ReferralCreditResult> => {
    await admin
      .from("referrals")
      .update({ status: "earned", qualified_at: new Date().toISOString() })
      .eq("id", referral.id)
      .eq("status", "pending");
    return { granted: false, reason: "no_customer" };
  };

  if (!referrer?.stripe_customer_id) {
    // THE HOLE THIS CLOSES. A referrer with no billing account cannot be given
    // a credit, and leaving the row "pending" meant they never would be: the
    // only thing that fires this is the referred person's invoice, which has
    // already happened. An educator on the free plan who talks their centre
    // into a subscription earned nothing, permanently, and that educator is
    // exactly who this programme is for.
    //
    // So it is marked EARNED and waits. When they start a plan of their own,
    // creditEarnedReferrals below pays it, which also turns the reward into
    // the best possible reason to subscribe: three months already banked.
    return markEarned();
  }

  // A Stripe customer that has never been billed (someone who opened checkout
  // and left) has no currency yet, and the credit used to be guessed as NZ$.
  // Stripe keeps a balance per currency, so for an Australian that NZ$ credit
  // was never applied to their A$ invoices: the free month silently vanished
  // (proven in Stripe test mode, 10 Oct 2026). Never guess. Hold it as earned
  // and creditEarnedReferrals pays it once their own billing currency exists.
  const customer = await stripe.customers.retrieve(referrer.stripe_customer_id);
  const safeCurrency = referralCreditCurrency(customer);
  if (!safeCurrency) return markEarned();

  // Value the free month at the referrer's own plan price, so upgrading is
  // rewarded rather than penalised. A referrer still on free earns the
  // Educator price, which is what they would pay if they upgraded.
  const planForCredit = normalizePlanKey(referrer.plan) === "free" ? "educator" : referrer.plan;
  const amountCents = planMonthlyAmountCents(planForCredit, safeCurrency) * months;
  if (amountCents <= 0) return { granted: false, reason: "error" };

  // Claim the referral FIRST. The unique stripe_invoice_id means a concurrent
  // or replayed webhook loses this race and never reaches the Stripe call.
  const { data: claimed, error: claimError } = await admin
    .from("referrals")
    .update({
      status: "credited",
      stripe_invoice_id: invoiceId,
      qualified_at: new Date().toISOString(),
      credit_amount_cents: amountCents,
      credit_currency: safeCurrency,
    })
    .eq("id", referral.id)
    .eq("status", "pending")
    .select("id")
    .maybeSingle();

  if (claimError || !claimed) return { granted: false, reason: "already_credited" };

  try {
    const transaction = await stripe.customers.createBalanceTransaction(referrer.stripe_customer_id, {
      amount: -amountCents, // negative = credit toward future invoices
      currency: safeCurrency.toLowerCase(),
      description: months > 1
        ? `StoryLoop centre referral reward - ${months} free months (${alreadyCredited + 1} of ${MAX_REFERRAL_CREDITS})`
        : `StoryLoop referral reward - 1 free month (${alreadyCredited + 1} of ${MAX_REFERRAL_CREDITS})`,
      metadata: {
        app: "storyloop",
        referral_id: referral.id,
        referred_user_id: referredUserId,
        months: String(months),
        kind: months > 1 ? "centre" : "educator",
      },
    });

    await admin
      .from("referrals")
      .update({ stripe_balance_transaction_id: transaction.id, credited_at: new Date().toISOString() })
      .eq("id", referral.id);

    return {
      granted: true,
      amountCents,
      currency: safeCurrency,
      balanceTransactionId: transaction.id,
      referrerId: referral.referrer_id,
      months,
    };
  } catch (error) {
    // Stripe rejected the credit: release the claim so it can be retried later
    // rather than silently swallowing a reward the user has earned.
    console.error("Referral credit failed, releasing claim:", error);
    await admin
      .from("referrals")
      .update({ status: "pending", stripe_invoice_id: null, credit_amount_cents: null, credit_currency: null })
      .eq("id", referral.id);
    return { granted: false, reason: "error" };
  }
}


/** Free months a referrer has earned but cannot be paid yet, having no plan. */
export async function countEarnedReferrals(referrerId: string) {
  const admin = createAdminSupabase();
  const { data } = await admin
    .from("referrals")
    .select("id, referred_user_id")
    .eq("referrer_id", referrerId)
    .eq("status", "earned");
  if (!data?.length) return { referrals: 0, months: 0 };

  const { data: referred } = await admin
    .from("profiles")
    .select("id, plan")
    // Empty once that colleague has deleted their account; the month they earned the referrer stays.
    .in("id", data.flatMap((row) => (row.referred_user_id as string | null) ?? []));
  const planOf = new Map((referred ?? []).map((row) => [row.id as string, row.plan]));

  return {
    referrals: data.length,
    months: data.reduce((total, row) => total + referralCreditMonths(planOf.get(row.referred_user_id as string)), 0),
  };
}

/**
 * Pay out everything this person earned before they had somewhere to put it.
 *
 * Called when a referrer pays their own invoice. Idempotency uses the same
 * claim-then-charge shape as a normal credit, with a synthetic invoice id per
 * referral so several payouts on one invoice cannot collide on the unique
 * constraint that protects against replays.
 */
export async function creditEarnedReferrals(
  stripe: Stripe,
  referrerId: string,
  invoiceId: string,
): Promise<{ credited: number; months: number }> {
  const admin = createAdminSupabase();

  const { data: earned } = await admin
    .from("referrals")
    .select("id, referred_user_id")
    .eq("referrer_id", referrerId)
    .eq("status", "earned");
  if (!earned?.length) return { credited: 0, months: 0 };

  const { data: referrer } = await admin
    .from("profiles")
    .select("id, plan, stripe_customer_id")
    .eq("id", referrerId)
    .maybeSingle();
  if (!referrer?.stripe_customer_id) return { credited: 0, months: 0 };

  const customer = await stripe.customers.retrieve(referrer.stripe_customer_id);
  const currency = referralCreditCurrency(customer);
  // Not billed yet: leave them earned rather than guess (see grantReferralCreditForPayment).
  if (!currency) return { credited: 0, months: 0 };
  const planForCredit = normalizePlanKey(referrer.plan) === "free" ? "educator" : referrer.plan;

  let credited = 0;
  let monthsTotal = 0;

  for (const row of earned) {
    const alreadyCredited = await countCreditedReferrals(referrerId);
    if (alreadyCredited >= MAX_REFERRAL_CREDITS) break;

    const { data: referred } = row.referred_user_id
      ? await admin.from("profiles").select("plan").eq("id", row.referred_user_id as string).maybeSingle()
      : { data: null };
    const months = referralCreditMonths(referred?.plan);
    const amountCents = planMonthlyAmountCents(planForCredit, currency) * months;
    if (amountCents <= 0) continue;

    // Claim first, so a replayed webhook loses the race before reaching Stripe.
    const { data: claimed } = await admin
      .from("referrals")
      .update({
        status: "credited",
        stripe_invoice_id: `${invoiceId}:${row.id}`,
        credit_amount_cents: amountCents,
        credit_currency: currency,
      })
      .eq("id", row.id)
      .eq("status", "earned")
      .select("id")
      .maybeSingle();
    if (!claimed) continue;

    try {
      const transaction = await stripe.customers.createBalanceTransaction(referrer.stripe_customer_id, {
        amount: -amountCents,
        currency: currency.toLowerCase(),
        description: months > 1
          ? `StoryLoop centre referral reward - ${months} free months (earned earlier)`
          : "StoryLoop referral reward - 1 free month (earned earlier)",
        metadata: { app: "storyloop", referral_id: row.id as string, months: String(months), kind: "earned" },
      });
      await admin
        .from("referrals")
        .update({ stripe_balance_transaction_id: transaction.id, credited_at: new Date().toISOString() })
        .eq("id", row.id);
      credited += 1;
      monthsTotal += months;
    } catch (error) {
      console.error("Paying an earned referral failed, releasing the claim:", error);
      await admin
        .from("referrals")
        .update({ status: "earned", stripe_invoice_id: null, credit_amount_cents: null, credit_currency: null })
        .eq("id", row.id);
    }
  }

  return { credited, months: monthsTotal };
}
