import { NextRequest } from "next/server";
import type Stripe from "stripe";
import { POST as startFree } from "@/app/api/centres/start-free/route";
import { answer, failed, refuse } from "@/lib/app/answers";
import { appPerson } from "@/lib/app/guard";
import { jsonBody } from "@/lib/app/json-body";
import type { AppPlan } from "@/lib/app/plan";
import { CENTRE_START_NO_CHECKOUT } from "@/lib/build-switches";
import { createStripe } from "@/lib/stripe-client";
import { hasLiveStripeSubscription } from "@/lib/admin-guards";
import { CENTRE_TRIAL_DAYS, centreTrialEnd, isCentrePlan } from "@/lib/centre-offer";
import { hasSavedCard, isLiveStatus } from "@/lib/centre-start";
import { localDate } from "@/lib/terms";

/**
 * A centre in the iPhone app (29 December 2026): the free start for a whole
 * team, with no card, which is the website's own (app/api/centres/start-free);
 * who may be offered it; and carrying on when the free time is nearly over.
 */

/** Said in one place, for Me, the plan pages and Team: one of the two is set. */
export type CentreOffer = { freeUntil: string | null; freeDays: number | null };

/** What a centre started now would get, or null when it is not for them: a centre covers them, they have a plan, or have had a centre. The start itself looks again. Pure. */
export function centreOffer({ plan, inCentre, hadCentre, now, on = CENTRE_START_NO_CHECKOUT }: { plan: Pick<AppPlan, "source">; inCentre: boolean; hadCentre: boolean; now: Date; on?: boolean }): CentreOffer | null {
  if (!on || inCentre || hadCentre || plan.source !== "none") return null;
  const end = centreTrialEnd(now);
  return end ? { freeUntil: localDate(end.toISOString(), "NZ"), freeDays: null } : { freeUntil: null, freeDays: CENTRE_TRIAL_DAYS };
}

const LAST_DAYS = 7;
type Leader = { plan: string | null; subscription_status: string | null; stripe_subscription_id?: string | null };

/**
 * Whether their website plan is a centre's free time in its last week, with no
 * card anywhere: then it stops by itself, and the app may offer to carry on.
 * Not before the last week, because Apple would be paid for time that is free.
 * Only Stripe knows about a card, and it is asked only then. Unsure is no.
 */
export async function endsUnpaid(stripe: () => Stripe, profile: Leader, trialEndsAt: string | null, now: Date): Promise<boolean> {
  if (!isCentrePlan(profile.plan) || profile.subscription_status !== "trialing" || !profile.stripe_subscription_id || !hasLiveStripeSubscription(profile)) return false;
  const left = Date.parse(trialEndsAt ?? "") - now.getTime();
  if (!(left <= LAST_DAYS * 86_400_000)) return false;
  try {
    const plan = await stripe().subscriptions.retrieve(profile.stripe_subscription_id, { expand: ["customer"] });
    return plan.status === "trialing" && plan.trial_settings?.end_behavior?.missing_payment_method === "cancel" && !plan.default_payment_method
      && typeof plan.customer !== "string" && !hasSavedCard(plan.customer as Parameters<typeof hasSavedCard>[0]);
  } catch (error) {
    console.error("App: a centre's free time could not be looked at:", error instanceof Error ? error.message : "unknown");
    return false;
  }
}

/** The two true reasons (lib/centre-start.ts): a plan of their own that is running, or a centre plan before this. */
async function hadOne(stripe: Stripe, customer: string): Promise<boolean> {
  const plans = await stripe.subscriptions.list({ customer, status: "all", limit: 20 });
  return plans.data.some((plan) => isLiveStatus(plan.status) || isCentrePlan(plan.metadata?.plan));
}

type StartDeps = { person: typeof appPerson; start: (request: NextRequest) => Promise<Response>; stripe: () => Stripe };

/**
 * POST /api/app/centre/start { name, plan?, currency? }: the whole team free, no
 * card. The website's own route does it, so the terms, the ten founding places
 * and the owner's numbers are the same whichever way somebody came. Its "use the
 * checkout page" is said here as what it means, because the app has no such page.
 * "Use the checkout page" is also its answer to a fault, so why is looked at again: "your centre has had its free time" is
 * said only to somebody who has.
 * The app promises that nobody is charged. A card kept from an earlier plan would be, when the free time ends: then nothing is
 * started, and they are told why.
 */
export async function startCentre(request: Request, { person: who, start, stripe }: StartDeps = { person: appPerson, start: startFree, stripe: createStripe }): Promise<Response> {
  const person = await who();
  if (person instanceof Response) return person;
  const body = (await jsonBody(request)) ?? {};
  const name = typeof body.name === "string" ? body.name.trim().replace(/\s+/g, " ").slice(0, 120) : "";
  if (name.length < 2) return refuse(400, "no_name", "What is your centre called?");
  try {
    const customer = person.profile.stripe_customer_id;
    if (customer && hasSavedCard((await stripe().customers.retrieve(customer)) as Parameters<typeof hasSavedCard>[0])) {
      return refuse(409, "card_saved", "A card from an earlier plan is still with us, so it would be charged when the free time ends. Write to us and we take it off first.");
    }
    const said = await start(new NextRequest(new URL("/api/centres/start-free", request.url), {
      method: "POST",
      headers: request.headers,
      body: JSON.stringify({ centreName: name, plan: body.plan === "centre_growth" ? "centre_growth" : "centre_starter", currency: body.currency === "AUD" ? "AUD" : "NZD" }),
    }));
    const result = (await said.json()) as { centreId?: string | null; trialEndsAt?: string; code?: string; error?: string };
    // No centre yet: the free time has begun and the name did not take. The app asks for it once more (POST /api/centres).
    if (said.ok) return answer({ centre: result.centreId ? { id: result.centreId, name } : null, freeUntil: result.trialEndsAt ?? null });
    if (result.code === "already") return refuse(409, "already", "Your centre is set up already.");
    if (result.code === "app_store_plan") return refuse(409, "app_plan", "You have a plan through the App Store. Change it to a centre plan instead, so you never pay twice.");
    if (result.code === "needs_checkout" && customer && (await hadOne(stripe(), customer))) return refuse(409, "not_free", "The free start is for somebody new to a plan or a centre here. You can still start a centre plan.");
    return failed();
  } catch (error) {
    console.error("App: a centre was not started:", error instanceof Error ? error.message : "unknown");
    return failed();
  }
}
