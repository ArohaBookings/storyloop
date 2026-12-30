import { hasLiveStripeSubscription } from "@/lib/admin-guards";
import type { AppStoreSubscription } from "@/lib/app-store-plan";
import { isBillingBlocked, isBillingPastDue } from "@/lib/billing-access";
import { isCentrePlan } from "@/lib/centre-offer";
import { isAppStorePlan } from "@/lib/plan-source";
import { getPlanByKey } from "@/lib/plans";
import type { AccessProfile } from "@/lib/supabase/profiles";

/**
 * The plan as the app shows it, and whether it may sell one (29 Dec 2026).
 * Asked fresh before a price is shown, so nobody pays in two places. Pure.
 */
export type AppPlan = {
  key: string;
  name: string;
  status: string;
  source: "none" | "website" | "app_store" | "centre" | "given";
  trialEndsAt: string | null;
  periodEndsAt: string | null;
  willRenew: boolean | null;
  writingOnHold: boolean;
  paymentLate: boolean;
  canBuyInApp: boolean;
  cannotBuyReason: "website_plan" | "app_plan" | "centre_covers" | "centre_plan" | "given" | null;
  manageIn: "website" | "app_store" | null;
  alsoPayingOnWebsite: boolean;
  /** Apple takes the money, so Apple moves them to another plan, and gives back what is left of this one. */
  canChangeInApp: boolean;
};

export function appPlan({ profile, apple, trialEndsAt, endsUnpaid = false }: {
  profile: AccessProfile;
  /** Their live App Store plan; undefined when it could not be read, and then nothing is sold. */
  apple: AppStoreSubscription | null | undefined;
  trialEndsAt: string | null;
  /** Their website plan is a centre's free time in its last week, with no card (lib/app/centre-start.ts). It ends by itself and never costs anything. */
  endsUnpaid?: boolean;
}): AppPlan {
  const { key, name } = getPlanByKey(profile.plan);
  const website = hasLiveStripeSubscription(profile);
  const source: AppPlan["source"] = profile.plan_via_centre ? "centre"
    : key === "free" ? "none"
      : isAppStorePlan(profile) ? "app_store"
        : website && profile.subscription_status !== "admin_override" ? "website"
          // A paid plan nobody is charged for.
          : "given";
  const cannotBuyReason: AppPlan["cannotBuyReason"] = source === "centre" ? "centre_covers"
    : source === "given" ? "given"
      : source === "website" && !endsUnpaid ? (isCentrePlan(key) ? "centre_plan" : "website_plan")
        : source === "app_store" || apple ? "app_plan"
          // The plan reads free, but Stripe may still charge for one.
          : website && !endsUnpaid ? "website_plan" : null;
  const own = source !== "none" && source !== "centre";
  return {
    key,
    name,
    status: profile.subscription_status ?? "free",
    source,
    trialEndsAt: own && profile.subscription_status === "trialing" ? trialEndsAt : null,
    periodEndsAt: own ? profile.current_period_end : null,
    willRenew: source === "app_store" ? apple?.auto_renew ?? null : null,
    writingOnHold: isBillingBlocked(profile),
    paymentLate: isBillingPastDue(profile),
    canBuyInApp: cannotBuyReason === null && apple !== undefined,
    cannotBuyReason,
    manageIn: source === "website" || source === "app_store" ? source : null,
    alsoPayingOnWebsite: Boolean(apple) && website && !endsUnpaid,
    canChangeInApp: source === "app_store" && Boolean(apple) && !website,
  };
}
