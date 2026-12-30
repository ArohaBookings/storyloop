import { isPaidPlan } from "@/lib/billing-access";
import { appStoreNote, isAppStorePlan } from "@/lib/plan-source";

/**
 * Keep the payer (proposal M, 18 Nov 2026): when the card behind a paid plan
 * fails, the app says so in one calm banner with one tap to fix the card on
 * Billing. Until now only the dashboard said it, and most educators never open
 * the dashboard: they go straight to writing.
 *
 * Shown only to the person whose own card it is. A free educator covered by
 * her centre's plan sees nothing (her leader pays), and nothing here mentions
 * pausing or cancelling: those live on Billing only.
 */

/** The apple_ ones are App Store plans: there is no card of ours to update, so the banner says where to go and has no button. */
export type CardBannerStatus = "past_due" | "unpaid" | "apple_past_due" | "apple_unpaid";

type BannerProfile = {
  plan?: string | null;
  subscription_status?: string | null;
  /** Set when the plan comes from her centre (lib/supabase/profiles.ts getAccessProfile). */
  plan_via_centre?: unknown;
  plan_source?: string | null;
};

/** Which banner, if any (pure). past_due: Stripe is still retrying. unpaid: retries are over and new stories wait. */
export function cardBannerStatus(profile: BannerProfile | null | undefined): CardBannerStatus | null {
  if (!profile || profile.plan_via_centre) return null;
  if (!isPaidPlan(profile.plan)) return null;
  if (isAppStorePlan(profile)) {
    return profile.subscription_status === "past_due" ? "apple_past_due" : profile.subscription_status === "payment_required" ? "apple_unpaid" : null;
  }
  if (profile.subscription_status === "past_due") return "past_due";
  // The webhook files unpaid, incomplete and incomplete_expired as payment_required.
  if (profile.subscription_status === "payment_required" || profile.subscription_status === "unpaid") return "unpaid";
  return null;
}

/** Pages that already carry their own payment notice. */
export const CARD_BANNER_HIDDEN_ON = ["/billing", "/dashboard"] as const;

export function cardBannerHiddenOn(pathname: string | null | undefined): boolean {
  if (!pathname) return false;
  return CARD_BANNER_HIDDEN_ON.some((path) => pathname === path || pathname.startsWith(`${path}/`));
}

/** The words (pure). Calm, short, and nothing about pausing or cancelling. */
export function cardBannerCopy(status: CardBannerStatus): { line: string; button: string | null } {
  if (status === "apple_past_due" || status === "apple_unpaid") {
    const { title, body } = appStoreNote(status === "apple_past_due" ? "past_due" : "payment_required");
    return { line: `${title} ${body}`, button: null };
  }
  return status === "past_due"
    ? { line: "Your last card payment didn't go through. Everything keeps working while we try again.", button: "Update card" }
    : { line: "Your card payment didn't go through, so new stories are on hold. Your saved stories are all here.", button: "Update card" };
}

/** Where the button goes: Billing, which opens the card page straight away. */
export const CARD_FIX_HREF = "/billing?fix=card";
