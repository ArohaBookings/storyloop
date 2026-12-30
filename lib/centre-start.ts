/**
 * "Start your centre free" with no payment page (25 Nov 2026, B6, switch
 * CENTRE_START_NO_CHECKOUT). A new centre is free until the end of 31 January
 * 2027 (New Zealand time) with no card; the subscription is made by API with
 * the same terms and metadata checkout gives, so the webhook, the founding
 * spots and the money reports read it exactly like a checkout-made one.
 * Anything that is not a plain new centre goes to today's checkout page. Pure.
 */
import { CENTRE_TRIAL_DAYS, centreTrialEnd, isCentrePlan } from "@/lib/centre-offer";
import { isAppStorePlan } from "@/lib/plan-source";

export type StartFreeDecision = "start" | "needs_checkout" | "already";

export function startFreeDecision(input: {
  switchOn: boolean;
  /** Already a member (or owner) of a centre. */
  inCentre: boolean;
  /** Her own subscription is live (active, trialing, past due, paused). */
  hasLiveSub: boolean;
  /** That live subscription is already a centre plan. */
  liveSubIsCentre?: boolean;
  /** This customer has had a centre subscription before (one free period per centre). */
  hadCentreBefore: boolean;
}): StartFreeDecision {
  if (!input.switchOn) return "needs_checkout";
  if (input.inCentre || (input.hasLiveSub && input.liveSubIsCentre)) return "already";
  if (input.hasLiveSub || input.hadCentreBefore) return "needs_checkout";
  return "start";
}

/** Statuses that mean a subscription is still hers. Pure. */
export function isLiveStatus(status: string | null | undefined): boolean {
  return status === "active" || status === "trialing" || status === "past_due" || status === "paused" || status === "payment_required";
}

/** Whether Stripe would charge this customer without asking for a card: the one Billing saved, or an old-style source. Pure. */
export function hasSavedCard(customer: { deleted?: boolean | void; invoice_settings?: { default_payment_method?: unknown } | null; default_source?: unknown } | null | undefined): boolean {
  if (!customer || customer.deleted) return false;
  return Boolean(customer.invoice_settings?.default_payment_method || customer.default_source);
}

/**
 * Somebody who already pays for their own Educator or Educator Pro plan must not
 * be sent through checkout for a centre plan: Stripe would hold both, charge both,
 * and each renewal of the old one would write "educator" back over the centre's
 * plan, taking the team's seats with it. Billing changes the plan they have
 * (lib/plan-change.ts). A plan that has stopped charging is not in the way. One
 * paid for through the App Store is, but it cannot be changed here. Pure.
 */
export function ownPlanInTheWay(profile: { plan?: string | null; subscription_status?: string | null; stripe_subscription_id?: string | null; plan_source?: string | null }): boolean {
  if (isAppStorePlan(profile)) return true;
  return Boolean(profile.stripe_subscription_id?.trim()) && !isCentrePlan(profile.plan) && ["active", "trialing", "past_due"].includes(profile.subscription_status ?? "");
}

/** The free period's end: the end of 31 January 2027 for a 2026 start, else 30 days. Pure. */
export function startFreeTrialEnd(now: Date): Date {
  return centreTrialEnd(now) ?? new Date(now.getTime() + CENTRE_TRIAL_DAYS * 86_400_000);
}

/** The centre's name: what she typed, else the name on the educator's link, else none yet. Pure. */
export function startFreeCentreName(typed: unknown, fromOffer: string | null | undefined): string | null {
  const clean = (value: unknown) => (typeof value === "string" ? value.trim().slice(0, 120) : "");
  const name = clean(typed) || clean(fromOffer);
  return name.length >= 2 ? name : null;
}
