// Writes a Stripe subscription onto the StoryLoop profile it belongs to.
// Moved unchanged out of app/api/stripe/webhook/route.ts (25 Nov) so the routes
// that make or change a subscription by API (start-free, start-today) write the
// profile the same way the webhook does. The webhook repeats it; it is idempotent.
import Stripe from "stripe";
import { createAdminSupabase } from "@/lib/supabase/admin";
import { appStoreSide, bestAppStorePlan, profileForAppStore } from "@/lib/app-store-plan";
import { appStoreSubscriptions, liveAppStorePlan } from "@/lib/app-store-plan-server";
import { resolvePlan, type PlanSide, type PlanSource } from "@/lib/plan-source";
import { normalizePlanKey } from "@/lib/plans";

export function stripeDate(value: number | null | undefined) {
  return typeof value === "number" ? new Date(value * 1000).toISOString() : null;
}

export function subscriptionPeriodEnd(subscription: Stripe.Subscription) {
  const periodEnds = subscription.items.data.map((item) => item.current_period_end);
  return periodEnds.length ? Math.max(...periodEnds) : subscription.cancel_at;
}

export function invoiceSubscriptionId(invoice: Stripe.Invoice) {
  const subscription = invoice.parent?.subscription_details?.subscription;
  return typeof subscription === "string" ? subscription : subscription?.id;
}

export function normalizeStripeStatus(status: string | null | undefined) {
  if (status === "unpaid" || status === "incomplete" || status === "incomplete_expired" || status === "paused") {
    return "payment_required";
  }
  return status ?? "payment_required";
}

type SyncFallback = { userId?: string | null; plan?: string | null; customerId?: string | null };

/** What a subscription says about the account it belongs to. */
export function profileForSubscription(subscription: Stripe.Subscription, fallback?: SyncFallback) {
  const status = normalizeStripeStatus(subscription.status);
  return {
    plan: normalizePlanKey(subscription.metadata?.plan ?? fallback?.plan ?? "educator"),
    subscription_status: status,
    stripe_customer_id:
      typeof subscription.customer === "string"
        ? subscription.customer
        : subscription.customer?.id ?? fallback?.customerId ?? null,
    stripe_subscription_id: subscription.id,
    trial_ends_at: stripeDate(subscription.trial_end),
    current_period_end: stripeDate(subscriptionPeriodEnd(subscription)),
    upgraded_at: status === "active" || status === "trialing" ? new Date().toISOString() : undefined,
  };
}

const HAS_ENDED = new Set(["canceled", "incomplete_expired"]);

export async function updateProfileForSubscription(
  admin: ReturnType<typeof createAdminSupabase>,
  subscription: Stripe.Subscription,
  fallback?: { userId?: string | null; plan?: string | null; customerId?: string | null }
) {
  const userId = subscription.metadata?.user_id ?? fallback?.userId ?? null;
  const update = profileForSubscription(subscription, fallback);
  const side = HAS_ENDED.has(subscription.status) ? null : { plan: update.plan, status: update.subscription_status };
  await writeStripePlan(admin, { userId, customerId: update.stripe_customer_id }, update, side);
}

/**
 * The one way anything Stripe says reaches a profile (29 Dec 2026). Stripe sends
 * its messages when it likes and again when unsure, so "your plan has ended" can
 * arrive after somebody has bought a plan in the iPhone app; written as it came,
 * it took that plan away. For everybody who has never bought there the write is
 * what it always was. `stripe` is the website plan the message leaves them
 * with: null when it has ended, undefined when the message is about no plan.
 * Answers whose plan the profile shows afterwards.
 */
export async function writeStripePlan(
  admin: ReturnType<typeof createAdminSupabase>,
  owner: { userId?: string | null; customerId?: string | null },
  update: Record<string, unknown> & { stripe_subscription_id?: string | null; stripe_customer_id?: string | null },
  stripe: PlanSide | null | undefined,
): Promise<PlanSource | null> {
  const [column, value] = owner.userId ? ["id", owner.userId] : ["stripe_customer_id", owner.customerId];
  if (!value) return null;
  let userId = owner.userId ?? null;
  if (!userId) {
    const { data, error } = await admin.from("profiles").select("id").eq("stripe_customer_id", value).limit(1);
    if (error) throw new Error(`Whose Stripe message is this? ${error.message}`);
    userId = (data[0]?.id as string | undefined) ?? null;
  }
  // Throws when it cannot be read: Stripe then sends the message again, which is better than guessing.
  const bought = userId ? await appStoreSubscriptions(admin, userId) : [];
  const apple = bestAppStorePlan(bought);
  if (!apple) {
    // Bought there once: the profile may still say the plan it shows is Apple's.
    const source = bought.length && stripe !== undefined ? { plan_source: stripe ? "stripe" : null } : {};
    await admin.from("profiles").update({ ...update, ...source }).eq(column, value);
    // Bought in the app between the question and the write: put back what they have just paid for.
    if (stripe === null && userId && (await liveAppStorePlan(admin, userId))) return writeStripePlan(admin, owner, update, stripe);
    return stripe === null ? null : "stripe";
  }
  if (stripe === undefined) return "apple";
  const shows = resolvePlan({ stripe, apple: appStoreSide(apple) });
  const { error } = await admin
    .from("profiles")
    .update(shows === "apple"
      ? { ...profileForAppStore(apple), stripe_customer_id: update.stripe_customer_id, stripe_subscription_id: stripe ? update.stripe_subscription_id : null }
      : { ...update, plan_source: "stripe" })
    .eq("id", userId);
  if (error) throw new Error(`The plan could not be written: ${error.message}`);
  return shows;
}
