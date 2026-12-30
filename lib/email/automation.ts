import { createAdminSupabase } from "@/lib/supabase/admin";
import { getMonthlyStoryLimit } from "@/lib/story-limits";
import { sendLifecycleEmail } from "./send";
import { getOrCreateReferralCode } from "@/lib/referrals";
import type { LifecycleEmailType } from "./templates";
import { getPlanByKey, normalizePlanKey } from "@/lib/plans";
import { formatDate } from "./billing";
import { createStripe } from "@/lib/stripe-client";
import { abandonedCheckoutCandidates, stillAbandoned } from "@/lib/abandoned-checkout";
import { centreTrialWords, isCentrePlan } from "@/lib/centre-offer";
import { listCoveredMemberIds } from "@/lib/centres";
import { WINBACK_CLAIM_DAYS, WINBACK_OFFER_ID, longDay } from "@/lib/offers";
import { ACTIVATION_COUPON_ID, ACTIVATION_MONTHS, ACTIVATION_PERCENT_OFF } from "@/lib/activation-offer";
import { EMAIL_CLASS, HOLDS_EVERYTHING, inFreeDecisionWindow, orderCandidates } from "./brain";
import { loadCampaignStats } from "./brain-state";
import { syncDeliveryStatus } from "./delivery-sync";
import { accountsWithStories, hasOtherStories, withoutStories } from "@/lib/story-count";
import { appStorePayers } from "@/lib/app-store-plan-server";

/**
 * Whether a trialing customer has a card on file, asked of Stripe. Only needed
 * for centres, whose free month does not ask for a card up front. Null when
 * Stripe cannot say, and the email then gives both paths instead of guessing.
 */
async function cardOnFile(customerId: string | null | undefined): Promise<boolean | null> {
  if (!customerId) return null;
  try {
    const stripe = createStripe();
    const subs = await stripe.subscriptions.list({ customer: customerId, status: "trialing", limit: 5 });
    if (subs.data.some((sub) => Boolean(sub.default_payment_method))) return true;
    const customer = await stripe.customers.retrieve(customerId);
    if ("deleted" in customer && customer.deleted) return null;
    return Boolean((customer as { invoice_settings?: { default_payment_method?: unknown } }).invoice_settings?.default_payment_method);
  } catch {
    return null;
  }
}

/** The referral coupon that makes the first month after the trial free (lib/referrals.ts). */
const REFERRAL_FIRST_MONTH_COUPON = "storyloop_referral_first_month";

/**
 * The discount on someone's trial that the trial-ending email must restate: a
 * referral's free first month (the first charge moves a month later), or the
 * early-educator offer (the first paid months are discounted). Null when there
 * is neither or Stripe cannot say; the email then states the plain terms.
 */
export async function trialDiscount(
  customerId: string | null | undefined,
  trialEndsAt: string | null | undefined,
): Promise<{ firstMonthFree: true; firstChargeOn: string } | { discountedMonths: number; discountPercent: number } | null> {
  if (!customerId || !trialEndsAt) return null;
  try {
    const subs = await createStripe().subscriptions.list({ customer: customerId, status: "trialing", limit: 5, expand: ["data.discounts"] });
    const couponIds = new Set(subs.data.flatMap((sub) => (sub.discounts ?? []).map((d) => {
      if (typeof d === "string") return null;
      const discount = d as { coupon?: { id?: string } | string; source?: { coupon?: { id?: string } | string } };
      const coupon = discount.coupon ?? discount.source?.coupon;
      return (typeof coupon === "string" ? coupon : coupon?.id) ?? null;
    })));
    if (couponIds.has(REFERRAL_FIRST_MONTH_COUPON)) {
      const d = new Date(trialEndsAt);
      const dayOfMonth = d.getUTCDate();
      d.setUTCMonth(d.getUTCMonth() + 1);
      if (d.getUTCDate() < dayOfMonth) d.setUTCDate(0);
      const currency = subs.data.find((sub) => sub.currency)?.currency ?? null;
      const firstChargeOn = formatDate(Math.floor(d.getTime() / 1000), currency);
      return firstChargeOn ? { firstMonthFree: true, firstChargeOn } : null;
    }
    if (couponIds.has(ACTIVATION_COUPON_ID)) return { discountedMonths: ACTIVATION_MONTHS, discountPercent: ACTIVATION_PERCENT_OFF };
    return null;
  } catch {
    return null;
  }
}

type ProfileEmailRow = {
  id: string;
  email: string | null;
  full_name: string | null;
  plan: string | null;
  subscription_status: string | null;
  total_stories: number | null;
  stories_this_month: number | null;
  monthly_story_limit_override?: number | null;
  applied_access_code?: string | null;
  created_at?: string | null;
  upgraded_at?: string | null;
  last_story_at?: string | null;
  marketing_unsubscribed_at?: string | null;
  is_internal?: boolean | null;
  trial_ends_at?: string | null;
  stripe_customer_id?: string | null;
  story_preferences?: { defaultFramework?: string | null } | null;
};

const ACTIVE_PAID_STATUSES = new Set(["active", "trialing", "admin_override"]);

/** The weekly tip starts after an account's first week. */
export const WEEKLY_VALUE_MIN_AGE_DAYS = 7;

// Plan keys as stored on profiles. These rules used to filter on
// ["educator", "centre"], the plan names before Educator Pro and the two centre
// tiers existed, so every Educator Pro and centre customer was silently skipped.
// "centre" stays for any profile still holding the old value.
export const PAID_PLAN_KEYS = ["educator", "educator_pro", "centre_starter", "centre_growth", "centre"];
export const CENTRE_PLAN_KEYS = ["centre_starter", "centre_growth", "centre"];

function hoursAgo(hours: number) {
  return new Date(Date.now() - hours * 60 * 60 * 1000).toISOString();
}

function daysAgo(days: number) {
  return new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString();
}

async function sentRecently(userId: string, emailType: LifecycleEmailType, since?: string) {
  let query = createAdminSupabase()
    .from("email_events")
    .select("id")
    .eq("user_id", userId)
    .eq("email_type", emailType)
    .in("delivery_status", ["sent", "skipped_unconfigured"])
    .limit(1);

  if (since) query = query.gte("sent_at", since);

  const { data } = await query.maybeSingle();
  return Boolean(data);
}

async function sendIfNeeded(
  row: ProfileEmailRow,
  type: LifecycleEmailType,
  since?: string,
  context?: Parameters<typeof sendLifecycleEmail>[0]["context"],
  metadata: Record<string, unknown> = {},
  prepare?: Parameters<typeof sendLifecycleEmail>[0]["prepare"],
): Promise<{ type: LifecycleEmailType; status: string; reason?: string; detail?: string }> {
  if (!row.email) return { type, status: "missing_email" };
  // Founder/staff/comp accounts are real accounts, but lifecycle nudges aimed at
  // customers should not go to them.
  if (row.is_internal) return { type, status: "skipped_internal" };
  if (await sentRecently(row.id, type, since)) return { type, status: "already_sent" };
  const result = await sendLifecycleEmail({
    type,
    userId: row.id,
    recipient: row.email,
    name: row.full_name,
    // A rule with a window (went_quiet every 21 days) repeats on that window.
    dedupeSince: since,
    metadata: { automation: true, ...metadata },
    context,
    prepare,
    defaultFramework: row.story_preferences?.defaultFramework ?? null,
  });
  return { type, ...result };
}

/**
 * Which trialing accounts get the "your trial ends" notice, and what it says.
 *
 * Keyed on the trial end Stripe recorded, not on when the profile was created:
 * someone who signed up months ago and starts a trial today must not be told on
 * day one that their trial ends in two days.
 */
export const TRIAL_NOTICE_HOURS = 72;

/**
 * The currency of a customer's trialing subscription, so the trial's end is
 * named in her own part of the world (lib/billing-dates.ts). Null when Stripe
 * cannot say; the date is then named in Perth time, which is never later.
 */
export async function trialCurrency(customerId: string | null | undefined): Promise<string | null> {
  if (!customerId) return null;
  try {
    const subs = await createStripe().subscriptions.list({ customer: customerId, status: "trialing", limit: 5 });
    return subs.data.find((sub) => sub.currency)?.currency ?? null;
  } catch {
    return null;
  }
}

export function trialEndingContext(row: Pick<ProfileEmailRow, "plan" | "trial_ends_at">, currency?: string | null) {
  const endsAt = row.trial_ends_at ? Date.parse(row.trial_ends_at) : Number.NaN;
  const plan = normalizePlanKey(row.plan);
  return {
    trialEndsOn: Number.isFinite(endsAt) ? (formatDate(Math.floor(endsAt / 1000), currency) ?? undefined) : undefined,
    planLabel: plan === "free" ? undefined : getPlanByKey(plan).name,
  };
}

export async function sendStoryMilestoneEmails({
  profile,
  storyId,
  storiesUsedThisMonth,
}: {
  profile: ProfileEmailRow;
  storyId: string | null | undefined;
  storiesUsedThisMonth: number;
}) {
  const results = [];
  const limit = getMonthlyStoryLimit(profile);

  // The first-story feedback ask is a tip: a free educator who has just used one
  // of three free stories is deciding whether to pay, so it would only take the
  // slot "one story left" and "out of free stories" need (lib/email/brain.ts).
  const freeDeciding = inFreeDecisionWindow({ plan: profile.plan, storiesThisMonth: storiesUsedThisMonth, monthlyLimit: limit });
  // A zero counter is checked against the stories table (fault P11): accounts
  // from May 2026 read 0 with stories saved, and "your first story" is never
  // said to them. Unsure (the table could not be read) is no email.
  const firstStory = (profile.total_stories ?? 0) === 0 && !freeDeciding
    ? (await hasOtherStories(createAdminSupabase(), profile.id, storyId)) === false
    : false;
  if (firstStory) {
    results.push(
      await sendLifecycleEmail({
        type: "first_story_created",
        userId: profile.id,
        recipient: profile.email,
        name: profile.full_name,
        relatedStoryId: storyId,
        metadata: { trigger: "first_story" },
        triggeredByUser: true,
        defaultFramework: profile.story_preferences?.defaultFramework ?? null,
      })
    );
  }

  if ((profile.plan ?? "free") === "free" && limit === 3 && !profile.applied_access_code) {
    if (storiesUsedThisMonth === 2) {
      results.push(
        await sendLifecycleEmail({
          type: "two_free_stories_used",
          userId: profile.id,
          recipient: profile.email,
          name: profile.full_name,
          relatedStoryId: storyId,
          metadata: { trigger: "two_free_stories_used" },
          triggeredByUser: true,
          defaultFramework: profile.story_preferences?.defaultFramework ?? null,
        })
      );
    }
    if (storiesUsedThisMonth >= 3) {
      results.push(
        await sendLifecycleEmail({
          type: "free_limit_reached",
          userId: profile.id,
          recipient: profile.email,
          name: profile.full_name,
          relatedStoryId: storyId,
          metadata: { trigger: "free_limit_reached" },
          triggeredByUser: true,
          defaultFramework: profile.story_preferences?.defaultFramework ?? null,
        })
      );
    }
  }

  return results;
}

/**
 * Grants (or renews, if it lapsed unused) this account's welcome-back offer and
 * returns its claim-by date. Null if they already used it or the grant failed.
 */
async function grantWinback(userId: string): Promise<string | null> {
  const sb = createAdminSupabase();
  const { data: existing } = await sb.from("offer_grants").select("expires_at, redeemed_at").eq("user_id", userId).eq("offer_id", WINBACK_OFFER_ID).maybeSingle();
  if (existing?.redeemed_at) return null;
  const keep = existing && Date.parse(existing.expires_at) > Date.now() + 3 * 86_400_000;
  const expiresAt = keep ? existing.expires_at : new Date(Date.now() + WINBACK_CLAIM_DAYS * 86_400_000).toISOString();
  const { error } = await sb.from("offer_grants").upsert(
    { user_id: userId, offer_id: WINBACK_OFFER_ID, expires_at: expiresAt, email_sent_at: new Date().toISOString(), email_status: "sending" },
    { onConflict: "user_id,offer_id" },
  );
  return error ? null : expiresAt;
}

/** At most this many of a campaign per six-hourly run (others wait for the next run). */
const PER_RUN_LIMIT: Partial<Record<LifecycleEmailType, number>> = { usage_tips: 8 };

/** One email a rule thinks this person should get; the brain decides which (if any) goes. */
type Candidate = {
  row: ProfileEmailRow;
  type: LifecycleEmailType;
  since?: string;
  context?: Parameters<typeof sendLifecycleEmail>[0]["context"];
  /** Work only worth doing once this one is cleared to go (a referral code, an offer grant). */
  prepare?: Parameters<typeof sendLifecycleEmail>[0]["prepare"];
  metadata?: Record<string, unknown>;
};

export async function runLifecycleAutomation() {
  const sb = createAdminSupabase();
  const sent: Array<{ type: LifecycleEmailType; status: string; reason?: string }> = [];
  const errors: string[] = [];
  const candidates: Candidate[] = [];
  // Educators whose centre covers their plan are on the free plan in their own
  // row. They are never asked to pay or sent a discount (lib/centres.ts centreCover).
  const coveredByCentre = await listCoveredMemberIds();
  // Paid for in the iPhone app: Apple's words about their free week, and no offer of a month off a bill we do not send.
  const throughAppStore = await appStorePayers(sb).catch((error) => {
    errors.push(error instanceof Error ? error.message : "App Store plans could not be read");
    return new Map<string, { stopped: boolean }>();
  });
  const consider = (row: ProfileEmailRow, type: LifecycleEmailType, since?: string, extra: Partial<Candidate> = {}) => {
    if (coveredByCentre.has(row.id) && (EMAIL_CLASS[type] === "moment" || EMAIL_CLASS[type] === "offer")) return;
    // Tips wait while a free educator is deciding whether to pay (lib/email/brain.ts).
    if (EMAIL_CLASS[type] === "engagement" && inFreeDecisionWindow({ plan: row.plan, storiesThisMonth: row.stories_this_month, monthlyLimit: getMonthlyStoryLimit(row) })) return;
    candidates.push({ row, type, since, ...extra });
  };

  // First, what Resend says happened to the last few days' emails: bounces and
  // complaints are suppressed before anything new is decided (lib/email/delivery-sync.ts).
  let delivery: Awaited<ReturnType<typeof syncDeliveryStatus>> | { error: string };
  try {
    delivery = await syncDeliveryStatus();
  } catch (error) {
    delivery = { error: error instanceof Error ? error.message : "delivery sync failed" };
  }

  const baseSelect =
    "id, email, full_name, plan, subscription_status, total_stories, stories_this_month, monthly_story_limit_override, applied_access_code, created_at, upgraded_at, last_story_at, marketing_unsubscribed_at, is_internal, story_preferences";

  const { data: noStoryUsers, error: noStoryError } = await sb
    .from("profiles")
    .select(baseSelect)
    .lte("created_at", hoursAgo(24))
    .eq("total_stories", 0)
    .is("marketing_unsubscribed_at", null)
    // Newest first (20 Oct 2026). Unordered, the 75 slots could fill with
    // accounts that were already nudged, and once there are more than 75 such
    // accounts a new signup would never get this email. Production had 44.
    .order("created_at", { ascending: false })
    .limit(75);

  if (noStoryError) errors.push(noStoryError.message);
  // "No story yet" is asked of the stories table, not the counter alone (fault
  // P11: four accounts from May 2026 read 0 with stories saved, and each was
  // told on 17 June 2026 it had not written one). Unsure means nobody is told.
  const zeroCounter = async (rows: ProfileEmailRow[] | null | undefined) => {
    const list = (rows ?? []) as ProfileEmailRow[];
    return withoutStories(list, await accountsWithStories(sb, list.map((row) => row.id)));
  };
  for (const row of await zeroCounter(noStoryUsers as ProfileEmailRow[] | null)) {
    consider(row, "no_first_story");
  }

  const { data: paidNoUsageUsers, error: paidNoUsageError } = await sb
    .from("profiles")
    .select(baseSelect)
    .in("plan", PAID_PLAN_KEYS)
    .in("subscription_status", Array.from(ACTIVE_PAID_STATUSES))
    .lte("upgraded_at", hoursAgo(48))
    .eq("total_stories", 0)
    // Newest paying customers first, for the same reason as above.
    .order("upgraded_at", { ascending: false })
    .limit(75);

  if (paidNoUsageError) errors.push(paidNoUsageError.message);
  for (const row of await zeroCounter(paidNoUsageUsers as ProfileEmailRow[] | null)) {
    consider(row, "paid_no_usage_checkin");
  }

  // Not in someone's first week. A weekly tip sent hours after signup used up
  // the weekly cap and held back the "one story left" and "out of free
  // stories" emails that mattered (a free educator, 6 Oct 2026). WEEKLY_VALUE_MIN_AGE_DAYS.
  const { data: weeklyUsers, error: weeklyError } = await sb
    .from("profiles")
    .select(baseSelect)
    .gt("total_stories", 0)
    .lte("created_at", daysAgo(WEEKLY_VALUE_MIN_AGE_DAYS))
    .gte("last_story_at", daysAgo(30))
    .is("marketing_unsubscribed_at", null)
    .limit(120);

  if (weeklyError) errors.push(weeklyError.message);
  for (const row of (weeklyUsers ?? []) as ProfileEmailRow[]) {
    consider(row, "weekly_value", daysAgo(7));
  }

  const { data: feedbackUsers, error: feedbackError } = await sb
    .from("profiles")
    .select(baseSelect)
    .gt("total_stories", 0)
    .lte("last_story_at", hoursAgo(12))
    .is("marketing_unsubscribed_at", null)
    .limit(75);

  if (feedbackError) errors.push(feedbackError.message);
  for (const row of (feedbackUsers ?? []) as ProfileEmailRow[]) {
    consider(row, "feedback_request");
  }

  const { data: familyPackUsers, error: familyPackError } = await sb
    .from("profiles")
    .select(baseSelect)
    .in("plan", PAID_PLAN_KEYS)
    .in("subscription_status", Array.from(ACTIVE_PAID_STATUSES))
    .gte("total_stories", 2)
    .is("marketing_unsubscribed_at", null)
    .limit(75);

  if (familyPackError) errors.push(familyPackError.message);
  for (const row of (familyPackUsers ?? []) as ProfileEmailRow[]) {
    consider(row, "family_pack_prompt");
  }

  const { data: centrePlanningUsers, error: centrePlanningError } = await sb
    .from("profiles")
    .select(baseSelect)
    .in("plan", CENTRE_PLAN_KEYS)
    .in("subscription_status", Array.from(ACTIVE_PAID_STATUSES))
    .gte("total_stories", 3)
    .is("marketing_unsubscribed_at", null)
    .limit(75);

  if (centrePlanningError) errors.push(centrePlanningError.message);
  for (const row of (centrePlanningUsers ?? []) as ProfileEmailRow[]) {
    consider(row, "centre_planning_prompt");
  }

  // --- Retention triggers -------------------------------------------------
  // These exist because the most active user the product ever had wrote 18
  // stories in four days, went silent, and cancelled without us contacting her
  // once. Each one targets a specific moment where a customer is quietly lost.

  // 1. Trial ending. Nobody should be charged without warning. Stripe trials
  //    are 7 days; this catches the last three, using the trial end Stripe
  //    recorded on the profile.
  const { data: trialEndingUsers, error: trialEndingError } = await sb
    .from("profiles")
    .select(`${baseSelect}, trial_ends_at, stripe_customer_id`)
    .eq("subscription_status", "trialing")
    .gte("trial_ends_at", new Date().toISOString())
    .lte("trial_ends_at", new Date(Date.now() + TRIAL_NOTICE_HOURS * 60 * 60 * 1000).toISOString())
    .limit(75);

  if (trialEndingError) errors.push(trialEndingError.message);
  for (const row of (trialEndingUsers ?? []) as ProfileEmailRow[]) {
    // Transactional: sent even to people unsubscribed from product tips.
    const apple = throughAppStore.get(row.id);
    if (apple) {
      // Apple charges for it: its own words, and none for somebody who has already stopped it.
      if (!apple.stopped) sent.push(await sendIfNeeded(row, "trial_ending", daysAgo(14), { ...trialEndingContext(row), appStore: true }));
      continue;
    }
    // A centre's free month may have no card behind it, and "your first
    // payment will be taken" would then be untrue, so ask Stripe.
    const centre = isCentrePlan(row.plan);
    // A referred educator's first month after the trial is free, and the
    // early-educator offer halves the first months: "your first payment of
    // the plan price will be taken then" would be untrue for either.
    const discount = centre ? null : await trialDiscount(row.stripe_customer_id, row.trial_ends_at);
    const context = {
      ...trialEndingContext(row, await trialCurrency(row.stripe_customer_id)),
      ...(centre ? { centreTrial: true, cardOnFile: await cardOnFile(row.stripe_customer_id) } : {}),
      ...(discount ?? {}),
    };
    sent.push(await sendIfNeeded(row, "trial_ending", daysAgo(14), context));
  }

  // 2. Went quiet. A paying customer who was clearly getting value (3+ stories)
  //    and has now not written one for a week is the single strongest churn
  //    signal we have.
  const { data: quietUsers, error: quietError } = await sb
    .from("profiles")
    .select(baseSelect)
    .in("subscription_status", Array.from(ACTIVE_PAID_STATUSES))
    .gte("total_stories", 3)
    .lte("last_story_at", daysAgo(7))
    .gte("last_story_at", daysAgo(45))
    .is("marketing_unsubscribed_at", null)
    .limit(75);

  if (quietError) errors.push(quietError.message);
  for (const row of (quietUsers ?? []) as ProfileEmailRow[]) {
    consider(row, "went_quiet", daysAgo(21));
  }

  // 2b. Not using it at all (3 Nov 2026, Leo: "give them some tips"): wrote a
  //     story and then nothing for three weeks, or signed up over ten days ago
  //     and never wrote one. Three practical tips, at most once in 60 days.
  //     A payer who was busy until recently gets "Still there?" instead.
  const usageTipsWindow = [daysAgo(90), daysAgo(21), daysAgo(10)] as const;
  const [{ data: stoppedUsers, error: stoppedError }, { data: neverUsers, error: neverError }] = await Promise.all([
    sb.from("profiles").select(baseSelect)
      .gt("total_stories", 0)
      .gte("last_story_at", usageTipsWindow[0])
      .lte("last_story_at", usageTipsWindow[1])
      .is("marketing_unsubscribed_at", null)
      .order("last_story_at", { ascending: false })
      .limit(75),
    sb.from("profiles").select(baseSelect)
      .eq("total_stories", 0)
      .gte("created_at", usageTipsWindow[0])
      .lte("created_at", usageTipsWindow[2])
      .is("marketing_unsubscribed_at", null)
      .order("created_at", { ascending: false })
      .limit(75),
  ]);
  if (stoppedError) errors.push(stoppedError.message);
  if (neverError) errors.push(neverError.message);
  for (const row of [...((stoppedUsers ?? []) as ProfileEmailRow[]), ...(await zeroCounter(neverUsers as ProfileEmailRow[] | null))]) {
    const payingRegular = ACTIVE_PAID_STATUSES.has(row.subscription_status ?? "") && (row.total_stories ?? 0) >= 3;
    const wentQuietCovers = payingRegular && Boolean(row.last_story_at) && Date.parse(row.last_story_at as string) >= Date.parse(daysAgo(45));
    if (wentQuietCovers) continue;
    consider(row, "usage_tips", daysAgo(60));
  }

  // 3. Win-back. Sent a fortnight after cancelling, when the next block of
  //    documentation is starting to bite rather than while they still feel
  //    caught up. Only to people who actually used the product.
  const { data: winbackUsers, error: winbackError } = await sb
    .from("profiles")
    .select(baseSelect)
    .eq("subscription_status", "cancelled")
    .gte("total_stories", 1)
    .lte("last_story_at", daysAgo(14))
    .gte("last_story_at", daysAgo(90))
    .is("marketing_unsubscribed_at", null)
    .limit(75);

  if (winbackError) errors.push(winbackError.message);
  for (const row of (winbackUsers ?? []) as ProfileEmailRow[]) {
    // Once per quarter at most. A win-back that nags is just spam.
    // The offer is granted to this account just before the email goes, so the
    // email can never promise a discount checkout would not give (lib/offers.ts).
    consider(row, "winback_offer", daysAgo(90), {
      prepare: async () => {
        const expiresAt = await grantWinback(row.id);
        return expiresAt ? { offerExpires: longDay(new Date(expiresAt)) } : null;
      },
    });
  }

  // 4. Monthly referral reminder. Once a month, remind active members who have
  //    not yet earned all five free months that they can. Only to people
  //    getting value (they have written something), so it never lands as a cold
  //    ask. The weekly marketing cap still applies, so it will not stack on top
  //    of another nudge in the same week.
  const { data: referralUsers, error: referralError } = await sb
    .from("profiles")
    .select(baseSelect)
    .in("subscription_status", Array.from(ACTIVE_PAID_STATUSES))
    .gte("total_stories", 1)
    .is("marketing_unsubscribed_at", null)
    .limit(200);

  if (referralError) errors.push(referralError.message);
  for (const row of (referralUsers ?? []) as ProfileEmailRow[]) {
    if (row.is_internal) { sent.push({ type: "referral_invite" as const, status: "skipped_internal" }); continue; }
    if (throughAppStore.has(row.id)) { sent.push({ type: "referral_invite" as const, status: "skipped_app_store" }); continue; }
    // Skip anyone who has already maxed out their five referral credits.
    const { count: earned } = await sb
      .from("referrals")
      .select("id", { count: "exact", head: true })
      .eq("referrer_id", row.id)
      .eq("status", "credited");
    if ((earned ?? 0) >= 5) { sent.push({ type: "referral_invite" as const, status: "already_maxed" }); continue; }
    if (await sentRecently(row.id, "referral_invite", daysAgo(30))) { sent.push({ type: "referral_invite" as const, status: "already_sent" }); continue; }

    // Put the real code and a working link in the email itself, so the reader
    // does not have to go hunting for it. Made only if this is the email chosen.
    consider(row, "referral_invite", daysAgo(30), {
      prepare: async () => {
        const code = await getOrCreateReferralCode(row.id);
        // No code, no invite: an invite without a working link is worse than none.
        return code ? { referralCode: code, referralsEarned: earned ?? 0 } : null;
      },
    });
  }

  // 5. Abandoned checkout. Someone chose a plan, reached Stripe Checkout and
  //    left. Checkout sessions expire after 24 hours, so this finds them a day
  //    or so later. Once per person ever. It skips the weekly marketing cap
  //    (it answers something they just did) but still respects unsubscribes.
  try {
    const stripeKey = process.env.STRIPE_SECRET_KEY;
    if (stripeKey) {
      const stripe = createStripe(stripeKey);
      const sinceSeconds = Math.floor(Date.now() / 1000) - 3 * 24 * 60 * 60;
      const sessions = [];
      for await (const session of stripe.checkout.sessions.list({ status: "expired", created: { gte: sinceSeconds }, limit: 100 })) {
        sessions.push({ id: session.id, status: session.status, created: session.created, metadata: session.metadata });
        if (sessions.length >= 500) break;
      }
      for (const candidate of abandonedCheckoutCandidates(sessions, sinceSeconds).slice(0, 50)) {
        const { data: row } = await sb.from("profiles").select(baseSelect).eq("id", candidate.userId).maybeSingle();
        const profile = row as ProfileEmailRow | null;
        if (!profile || !stillAbandoned(profile)) {
          sent.push({ type: "checkout_abandoned" as const, status: "skipped_not_abandoned" });
          continue;
        }
        if (await sentRecently(profile.id, "checkout_abandoned")) {
          sent.push({ type: "checkout_abandoned" as const, status: "already_sent" });
          continue;
        }
        // Once per person ever (checked above). It used to skip every cap; it
        // now counts toward Leo's two a month like everything else, first in line.
        consider(profile, "checkout_abandoned", undefined, {
          metadata: { checkout_session: candidate.sessionId, plan: candidate.plan },
          context: {
            planLabel: getPlanByKey(candidate.plan).name,
            // Older sessions carry no terms; individual plans were 7 days then.
            trialDays: candidate.trialDays ?? (candidate.plan.startsWith("centre") ? undefined : 7),
            centreTrial: candidate.noCard,
            ...(candidate.noCard ? { centreTrialWords: centreTrialWords(new Date()) } : {}),
            offerCode: candidate.offer ?? undefined,
          },
        });
      }
    }
  } catch (error) {
    errors.push(`abandoned checkout: ${error instanceof Error ? error.message : "failed"}`);
  }

  // The brain: each person gets at most the single most valuable email they
  // qualify for this run, and only if it may go (lib/email/brain.ts).
  const { stats } = await loadCampaignStats();
  const byUser = new Map<string, Candidate[]>();
  for (const c of candidates) byUser.set(c.row.id, [...(byUser.get(c.row.id) ?? []), c]);
  const sentThisRun = new Map<LifecycleEmailType, number>();
  for (const list of byUser.values()) {
    for (const c of orderCandidates(list, stats)) {
      // A new campaign to a quiet list goes out a few at a time, so a bad
      // address list shows up in bounces before it reaches everyone.
      const limit = PER_RUN_LIMIT[c.type];
      if (limit !== undefined && (sentThisRun.get(c.type) ?? 0) >= limit) continue;
      try {
        const result = await sendIfNeeded(c.row, c.type, c.since, c.context, c.metadata, c.prepare);
        sent.push({ type: c.type, status: result.status, ...(result.reason ? { reason: result.reason } : {}) });
        if (result.status === "sent" || result.status === "skipped_unconfigured") {
          sentThisRun.set(c.type, (sentThisRun.get(c.type) ?? 0) + 1);
          break;
        }
        if (result.status === "skipped_frequency_cap" && result.reason && HOLDS_EVERYTHING.has(result.reason as never)) break;
      } catch (error) {
        errors.push(`${c.type}: ${error instanceof Error ? error.message : "failed"}`);
      }
    }
  }

  const summary: Record<string, number> = {};
  for (const r of sent) {
    const key = r.reason ? `${r.status}:${r.reason}` : r.status;
    summary[key] = (summary[key] ?? 0) + 1;
  }
  return { success: errors.length === 0, summary, sent, errors, delivery };
}

export async function sendManualLifecycleEmail(userId: string, emailType: LifecycleEmailType) {
  const { data: profile, error } = await createAdminSupabase()
    .from("profiles")
    .select("id, email, full_name, plan, subscription_status, total_stories, stories_this_month, monthly_story_limit_override, applied_access_code, created_at, upgraded_at, last_story_at, marketing_unsubscribed_at, is_internal")
    .eq("id", userId)
    .single();

  if (error) throw error;

  return sendLifecycleEmail({
    type: emailType,
    userId,
    recipient: profile.email,
    name: profile.full_name,
    force: true,
    metadata: { manual: true },
  });
}
