import { billingDay } from "@/lib/billing-dates";
import { ACCOUNT_FREE_DRAFTS, STATEMENT_PAID_DAILY } from "@/lib/free-statements";
import { normalizePlanKey, planRank } from "@/lib/plans";

/**
 * One plan on a profile, two places it can be paid for (29 Dec 2026): the
 * website, through Stripe, and the iPhone app, through the App Store.
 *
 * profiles.plan and profiles.subscription_status say what somebody may use,
 * whoever takes the money, so most of the site never asks. plan_source is
 * "apple" while the plan on the profile is the App Store's, and it is asked
 * wherever the site would send them to a card, a Stripe page or a second plan.
 * Empty for everybody who has never paid in the app. Pure.
 */
export type PlanSource = "stripe" | "apple";

export function isAppStorePlan(profile: { plan?: string | null; plan_source?: string | null } | null | undefined): boolean {
  return profile?.plan_source === "apple" && normalizePlanKey(profile.plan) !== "free";
}

/** A subscription that has not ended, in the words of profiles.plan and profiles.subscription_status. */
export type PlanSide = { plan: string | null | undefined; status: string | null | undefined };

const OPENS_THE_DOOR = new Set(["active", "trialing", "past_due", "admin_override"]);

/** Above 0 when `a` serves somebody better than `b`: a plan that opens the door beats one on hold, then the higher plan. */
export function comparePlans(a: PlanSide, b: PlanSide): number {
  const opens = (side: PlanSide) => Number(OPENS_THE_DOOR.has(side.status ?? ""));
  return opens(a) - opens(b) || planRank(a.plan) - planRank(b.plan);
}

/** Which of the two the profile shows. Both only happens when somebody bought in both places; the same plan twice is the website's. */
export function resolvePlan({ stripe, apple }: { stripe: PlanSide | null; apple: PlanSide | null }): PlanSource | null {
  if (!stripe || !apple) return stripe ? "stripe" : apple ? "apple" : null;
  return comparePlans(apple, stripe) > 0 ? "apple" : "stripe";
}

const SUBSCRIPTIONS = "open Settings on your iPhone, tap your name, then Subscriptions";
const PAYMENT = "open Settings on your iPhone, tap your name, then Payment & Shipping";

/** Where a card or a checkout would stand, for somebody who pays through the App Store. */
export function appStoreNote(status: string | null | undefined): { title: string; body: string } {
  if (status === "past_due") return { title: "Apple could not take your last payment.", body: `Everything keeps working while Apple tries again. To put it right, ${PAYMENT}.` };
  if (status === "payment_required") return { title: "Apple could not take your payment, so new stories are on hold.", body: `Everything you have written is still here. To carry on, ${PAYMENT}.` };
  return { title: "You pay for this plan through the App Store.", body: `It works here too. To change it or stop it, ${SUBSCRIPTIONS}.` };
}

/** On the statement wall, in place of "Start my plan today": Apple's free week cannot be ended early. */
export function appStoreStatementNote(plan: { status: string | null | undefined; trialEndsAt: string | null | undefined }): string {
  const note = appStoreNote("active");
  if (plan.status !== "trialing") return `${note.title} ${note.body}`;
  const then = `your first month starts, with up to ${STATEMENT_PAID_DAILY} a day. To change it or stop it, ${SUBSCRIPTIONS}.`;
  const when = plan.trialEndsAt ? `It ends on ${billingDay(plan.trialEndsAt, null)}. Then ${then}` : `When it ends, ${then}`;
  return `Your free week through the App Store covers stories, with ${ACCOUNT_FREE_DRAFTS} statement drafts a month. ${when}`;
}

/** The free week, before its first charge. Apple may take the money up to a day early, so "before then" would not be true. */
export const APP_STORE_TRIAL_LINE = "Nothing to do if you want to keep going. If not, stop it in Settings on your iPhone at least a day before then, and you will not be charged.";

/** Why the website will not start a plan for somebody who has one through the App Store. */
export function appStorePlanRefusal(plan: { autoRenew: boolean | null; expiresAt: string | null; currency: string | null }): string {
  return plan.autoRenew === false && plan.expiresAt
    ? `You have stopped your App Store plan, and it runs until ${billingDay(plan.expiresAt, plan.currency)}. You can start one here after that, so you never pay twice.`
    : "You already have a plan through the App Store. Change or stop it in Settings on your iPhone, so you never pay twice.";
}
