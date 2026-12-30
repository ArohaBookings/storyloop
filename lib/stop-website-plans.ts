import type Stripe from "stripe";
import { hasLiveStripeSubscription, type GuardProfile } from "@/lib/admin-guards";

/** Everything else either charges a card or can start to. */
const OVER = new Set(["canceled", "incomplete_expired"]);

/**
 * Stops everything Stripe charges one person for, at once and with no last bill,
 * before their account goes (29 Dec 2026). Throws unless it is sure, because
 * nobody may be left paying for an account that is not there.
 *
 * The Stripe account is shared with other businesses, and somebody can write a
 * customer id onto their own profile while it has none. So a customer is theirs
 * only when Stripe's own copy carries our mark with their id, which every
 * customer of ours has had since April 2026. The address says nothing: nobody has
 * to prove the one they join with. Anything else is left alone.
 *
 * Answers whether a plan was stopped, and the customer that may now be deleted.
 */
export async function stopWebsitePlans(
  stripe: Stripe,
  user: { id: string; email?: string | null },
  profile: GuardProfile & { stripe_customer_id?: string | null },
): Promise<{ stopped: boolean; customerId: string | null }> {
  const named = hasLiveStripeSubscription(profile) ? profile.stripe_subscription_id!.trim() : null;
  const { known, theirs } = await customerOf(stripe, user, profile.stripe_customer_id);
  // First the payment pages still open in a browser, so none of them can start a plan behind us.
  if (theirs) await expireOpenPages(stripe, known.id);

  const plans = known ? [...(await stripe.subscriptions.list({ customer: known.id, status: "all", limit: 100 })).data] : [];
  // The plan we believe they pay for has to be answered for, wherever it is.
  if (named && !plans.some((plan) => plan.id === named)) plans.push(await stripe.subscriptions.retrieve(named));

  let stopped = false;
  let others = false;
  for (const plan of plans) {
    if (OVER.has(plan.status)) continue;
    const owner = plan.metadata?.user_id;
    const app = plan.metadata?.app;
    if (owner ? owner === user.id : theirs && (!app || app === "storyloop")) {
      await stripe.subscriptions.cancel(plan.id, { invoice_now: false, prorate: false });
      stopped = true;
    } else if (plan.id === named) {
      throw new Error("The plan on this profile belongs to somebody else in Stripe.");
    } else {
      others = true;
    }
  }
  return { stopped, customerId: theirs && !others ? known.id : null };
}

/**
 * Closes every payment page they still have open in a browser, for somebody who
 * has just bought a plan another way.
 */
export async function closePaymentPages(stripe: Stripe, user: { id: string; email?: string | null }, customerId: string): Promise<void> {
  const { known, theirs } = await customerOf(stripe, user, customerId);
  if (theirs) await expireOpenPages(stripe, known.id);
}

type Known = { known: Stripe.Customer; theirs: true } | { known: Stripe.Customer | null; theirs: false };

async function customerOf(stripe: Stripe, user: { id: string; email?: string | null }, customerId: string | null | undefined): Promise<Known> {
  const customer = customerId ? await foundInStripe(stripe.customers.retrieve(customerId)) : null;
  if (!customer || customer.deleted) return { known: null, theirs: false };
  return { known: customer, theirs: customer.metadata?.user_id === user.id } as Known;
}

async function expireOpenPages(stripe: Stripe, customerId: string): Promise<void> {
  const pages = await stripe.checkout.sessions.list({ customer: customerId, status: "open", limit: 100 });
  for (const page of pages.data) await stripe.checkout.sessions.expire(page.id);
}

/** What Stripe has under an id, or null when it has nothing. */
export async function foundInStripe<T>(asked: Promise<T>): Promise<T | null> {
  try {
    return await asked;
  } catch (error) {
    if ((error as { code?: string }).code === "resource_missing") return null;
    throw error;
  }
}
