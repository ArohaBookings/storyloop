import { NextRequest, NextResponse } from "next/server";
import { withChild } from "@/lib/app/children";
import { appPlatform } from "@/lib/supabase/app-token";
import { createClient } from "@/lib/supabase/server";
import { createAdminSupabase } from "@/lib/supabase/admin";
import { getAccessProfile } from "@/lib/supabase/profiles";
import { getMonthlyStoryLimit } from "@/lib/story-limits";
import { hasFeatureAccess, normalizePlanKey } from "@/lib/plans";
import { verifiedEmailOf } from "@/lib/leader-join";
import { buildNotifications, inviteTokenFor, LEADER_ANSWER_DAYS, mergeSeen, unseenCount, type NotificationFacts } from "@/lib/notifications";
import { parseTermSettings } from "@/lib/term-settings";
import { buildQuietChildRadar } from "@/lib/quiet-radar";
import { currentOrNextTerm, localDate } from "@/lib/terms";
import { isCentrePlan } from "@/lib/centre-offer";
import { isAppStorePlan } from "@/lib/plan-source";
import { createStripe } from "@/lib/stripe-client";
import { unseenFamilyReplies } from "@/lib/family-link-server";

export const dynamic = "force-dynamic";

/**
 * The bell. GET works out what is worth telling this educator right now; POST
 * records which of those they have seen.
 *
 * Every fact below is read on its own and every read is allowed to fail. Several
 * of these tables and columns arrive with migrations that may not have been
 * applied yet (centre invites, wall cards, term settings, notification state),
 * and a missing one must mean "nothing to say about that", never a broken bell,
 * and never a broken page around it.
 */

type SettledRows<T> = { data: T[] | null; error: unknown };

async function settle<T>(query: PromiseLike<SettledRows<T>>): Promise<T[]> {
  try {
    const { data, error } = await query;
    return error ? [] : data ?? [];
  } catch {
    return [];
  }
}

export async function GET(request: NextRequest) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Sign in" }, { status: 401 });

  const admin = createAdminSupabase();
  const profile = await getAccessProfile(user);
  const plan = normalizePlanKey(profile.plan);
  const now = new Date();

  // Columns that may not exist yet are read separately, so their absence
  // cannot take the rest of the profile down with them.
  const [stateRow, termRow, resetRow] = await Promise.all([
    settle(admin.from("profiles").select("notification_state").eq("id", user.id).limit(1)),
    settle(admin.from("profiles").select("term_settings").eq("id", user.id).limit(1)),
    settle(admin.from("profiles").select("last_reset_at, trial_ends_at").eq("id", user.id).limit(1)),
  ]);
  const seen = mergeSeen((stateRow[0] as { notification_state?: { seen?: unknown } } | undefined)?.notification_state?.seen, []);
  const extra = (resetRow[0] ?? {}) as { last_reset_at?: string | null; trial_ends_at?: string | null };

  const email = (user.email ?? "").trim().toLowerCase();
  const [referrals, wallCards, invites, children, tickJoins] = await Promise.all([
    settle(
      admin
        .from("referrals")
        .select("id, status, qualified_at, credited_at")
        .eq("referrer_id", user.id)
        .in("status", ["credited", "earned"])
        .order("created_at", { ascending: false })
        .limit(20),
    ),
    settle(admin.from("wall_cards").select("scan_count, last_scanned_at").eq("user_id", user.id).limit(500)),
    email
      ? settle(
          admin
            .from("centre_invites")
            .select("id, token, created_at, centre_id, centres(name)")
            .eq("email", email)
            .is("accepted_at", null)
            .is("revoked_at", null)
            .gt("expires_at", now.toISOString())
            .limit(5),
        )
      : Promise.resolve([]),
    settle(admin.from("child_profiles").select("id, name").eq("user_id", user.id).limit(500)),
    // Added to a centre by her own tick (MERGE2 2c). joined_via arrives with 20261126: missing means nothing to say.
    settle(admin.from("centre_members").select("centre_id, joined_at, centres(name)").eq("user_id", user.id).eq("status", "active").eq("joined_via", "leader_tick").limit(3)),
  ]);

  // Quiet children and the end of term. The term note is only given when the
  // calendar is known to be theirs: New Zealand has one, and an Australian
  // educator has to have chosen their state, because a wrong term date is
  // worse than no reminder.
  let quiet: NotificationFacts["quiet"] = null;
  let term: NotificationFacts["term"] = null;
  try {
    const defaultFramework = (profile.story_preferences as { defaultFramework?: string } | null)?.defaultFramework ?? null;
    const settings = parseTermSettings((termRow[0] as { term_settings?: unknown } | undefined)?.term_settings, defaultFramework);
    const calendarKnown = settings.configured || settings.jurisdiction === "NZ";
    const today = localDate(now, settings.jurisdiction) ?? now.toISOString().slice(0, 10);
    const currentTerm = calendarKnown ? currentOrNextTerm(today, settings.jurisdiction) : null;
    const inTerm = currentTerm && currentTerm.start <= today && today <= currentTerm.end ? currentTerm : null;
    const hasRadar = hasFeatureAccess(plan, "quietChildRadar");

    let childrenWithNoMomentThisTerm: number | null = null;
    if (hasRadar && children.length > 0) {
      const since = new Date(now.getTime() - 120 * 86_400_000).toISOString();
      const [stories, captures] = await Promise.all([
        settle(admin.from("stories").select("child_id, child_name, created_at").eq("user_id", user.id).gte("created_at", since).limit(5000)),
        settle(admin.from("daily_captures").select("child_id, child_name, observed_at").eq("user_id", user.id).gte("observed_at", since).limit(5000)),
      ]);
      // In the app a story from before the child was saved is still theirs, on every page. Here too, or a child with nine stories is "quiet".
      type Named = { child_id: string | null; child_name: string | null };
      const theirs = <T extends Named>(all: T[]): T[] => (appPlatform(request.headers) === "ios" ? withChild(all, children as Array<{ id: string; name: string }>) : all);
      const radar = buildQuietChildRadar(
        (children as Array<{ id: string; name: string }>).map((child) => ({ id: child.id, name: child.name })),
        [
          ...theirs(stories as Array<Named & { created_at: string }>).map((row) => ({ childId: row.child_id, createdAt: row.created_at })),
          ...theirs(captures as Array<Named & { observed_at: string }>).map((row) => ({ childId: row.child_id, createdAt: row.observed_at })),
        ],
        { today: now, jurisdiction: settings.jurisdiction, followsSchoolTerms: settings.followsSchoolTerms },
      );
      quiet = { count: radar.worthNoticing.length, onHoliday: radar.onHoliday };
      childrenWithNoMomentThisTerm = [...radar.worthNoticing, ...radar.noticedRecently].filter((entry) => entry.momentsThisTerm === 0).length;
    }
    if (inTerm && children.length > 0) {
      term = { number: inTerm.term, end: inTerm.end, childrenWithNoMomentThisTerm };
    }
  } catch (error) {
    console.error("Notifications: term and radar facts skipped:", error);
  }

  const wallRows = wallCards as Array<{ scan_count: number | null; last_scanned_at: string | null }>;
  const wallScans = wallRows.reduce((sum, row) => sum + (row.scan_count ?? 0), 0);
  const lastScannedAt = wallRows.map((row) => row.last_scanned_at).filter(Boolean).sort().pop() ?? null;

  // In the last days of a trial, Stripe is asked two things: the currency, so
  // the end is named in the customer's own part of the world
  // (lib/billing-dates.ts), and, for a centre's free month (which asks for no
  // card up front, so "nothing to do" would be untrue without one), whether a
  // card is on file now.
  // An App Store plan is Apple's to ask about, and a Stripe answer from an older plan would be about the wrong one.
  const appStore = isAppStorePlan(profile);
  let trialCardOnFile: boolean | null | undefined;
  let billingCurrency: string | null = null;
  const trialEnds = extra.trial_ends_at ? Date.parse(extra.trial_ends_at) : Number.NaN;
  if (
    !appStore &&
    profile.subscription_status === "trialing" &&
    Number.isFinite(trialEnds) &&
    trialEnds - now.getTime() <= 3 * 86_400_000 &&
    profile.stripe_customer_id
  ) {
    const centre = isCentrePlan(plan);
    try {
      const stripe = createStripe();
      const subs = await stripe.subscriptions.list({ customer: profile.stripe_customer_id, status: "trialing", limit: 5 });
      billingCurrency = subs.data.find((sub) => sub.currency)?.currency ?? null;
      if (centre) {
        trialCardOnFile = subs.data.some((sub) => Boolean(sub.default_payment_method));
        if (!trialCardOnFile) {
          const customer = await stripe.customers.retrieve(profile.stripe_customer_id);
          trialCardOnFile = !("deleted" in customer && customer.deleted) && Boolean((customer as { invoice_settings?: { default_payment_method?: unknown } }).invoice_settings?.default_payment_method);
        }
      }
    } catch {
      if (centre) trialCardOnFile = null;
    }
  }

  // What a leader answered: a story sent by link, or a team story they read. The iPhone app says it there. The website's
  // bell says it from the January release on.
  let leaderAnswers: NonNullable<NotificationFacts["leaderAnswers"]> = [];
  if (appPlatform(request.headers) === "ios") {
    const since = new Date(now.getTime() - LEADER_ANSWER_DAYS * 86_400_000).toISOString();
    const [checks, reviews, sets] = await Promise.all([
      // The newest of each story, answered or not: sent again, the old answer is not beside the story any more. A link lives for two weeks.
      settle(admin.from("story_checks").select("id, story_id, status, decided_at").eq("user_id", user.id).gte("created_at", new Date(Date.parse(since) - 14 * 86_400_000).toISOString()).order("created_at", { ascending: false }).limit(200)),
      settle(admin.from("centre_story_reviews").select("id, story_id, updated_at").eq("author_id", user.id).is("author_seen_at", null).gte("updated_at", since).order("updated_at", { ascending: false }).limit(5)),
      // A set of statements has no day of its own for this: it is the day of its last answer. A link lives for two weeks.
      settle(admin.from("leader_sets").select("id").eq("user_id", user.id).eq("status", "answered").gte("created_at", new Date(Date.parse(since) - 14 * 86_400_000).toISOString()).order("created_at", { ascending: false }).limit(5)),
    ]);
    const setIds = (sets as Array<{ id: string }>).map((set) => set.id);
    const answers = setIds.length ? await settle(admin.from("leader_set_items").select("set_id, decided_at").in("set_id", setIds).gte("decided_at", since)) : [];
    const newest = new Map<string, string>();
    for (const one of answers as Array<{ set_id: string; decided_at: string }>) if (one.decided_at > (newest.get(one.set_id) ?? "")) newest.set(one.set_id, one.decided_at);
    type Check = { id: string; story_id: string; status: string; decided_at: string | null };
    const last = new Map<string, Check>();
    for (const row of checks as Check[]) if (!last.has(row.story_id)) last.set(row.story_id, row);
    const answered = [...last.values()].flatMap((row) => ((row.status === "approved" || row.status === "changes") && row.decided_at && Date.parse(row.decided_at) >= Date.parse(since) ? [{ ...row, decided_at: row.decided_at }] : []))
      .sort((a, b) => b.decided_at.localeCompare(a.decided_at)).slice(0, 5);
    leaderAnswers = [
      ...answered.map((row) => ({ id: `${row.id}:${row.decided_at}`, storyId: row.story_id, at: row.decided_at })),
      ...(reviews as Array<{ id: string; story_id: string | null; updated_at: string }>).map((row) => ({ id: `${row.id}:${row.updated_at}`, storyId: row.story_id, at: row.updated_at })),
      ...[...newest].map(([id, at]) => ({ id: `set:${id}:${at}`, storyId: null, at, statements: true })),
    ];
  }

  const items = buildNotifications({
    leaderAnswers,
    trialCardOnFile,
    billingCurrency,
    now,
    plan,
    subscriptionStatus: profile.subscription_status ?? null,
    appStore,
    trialEndsAt: extra.trial_ends_at ?? null,
    storiesThisMonth: profile.stories_this_month ?? 0,
    usageResetAt: extra.last_reset_at ?? null,
    monthlyLimit: getMonthlyStoryLimit(profile),
    referrals: (referrals as Array<{ id: string; status: string; qualified_at: string | null; credited_at: string | null }>).map((row) => ({
      id: row.id,
      status: row.status,
      qualifiedAt: row.qualified_at,
      creditedAt: row.credited_at,
    })),
    quiet,
    wall: wallRows.length ? { scans: wallScans, lastScannedAt } : null,
    familyReplies: await unseenFamilyReplies(user.id),
    term,
    tickJoins: (tickJoins as Array<{ centre_id: string; joined_at: string | null; centres: { name?: string } | Array<{ name?: string }> | null }>).map((row) => {
      const centre = Array.isArray(row.centres) ? row.centres[0] : row.centres;
      return { centreId: row.centre_id, centreName: centre?.name?.trim() || "your centre", joinedAt: row.joined_at ?? now.toISOString() };
    }),
    invites: (invites as Array<{ id: string; token: string; created_at: string; centres: { name?: string } | Array<{ name?: string }> | null }>).map((row) => {
      const centre = Array.isArray(row.centres) ? row.centres[0] : row.centres;
      const token = inviteTokenFor({ token: row.token, createdAt: row.created_at }, { createdAt: user.created_at, providers: (user.identities ?? []).map((one) => one.provider), verifiedEmail: verifiedEmailOf(user) });
      return { id: row.id, token, createdAt: row.created_at, centreName: centre?.name?.trim() || "A centre" };
    }),
  });

  return NextResponse.json(
    { items, seen: seen.filter((id) => items.some((item) => item.id === id)), unseen: unseenCount(items, seen) },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}

/** Record that the educator opened the bell and saw these. */
export async function POST(request: NextRequest) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Sign in" }, { status: 401 });

  const body = await request.json().catch(() => ({}));
  if (body?.action !== "seen" || !Array.isArray(body.ids)) {
    return NextResponse.json({ error: "Unknown action" }, { status: 400 });
  }
  const ids = (body.ids as unknown[]).filter((id): id is string => typeof id === "string" && id.length > 0 && id.length <= 200).slice(0, 50);

  const admin = createAdminSupabase();
  const { data: row, error: readError } = await admin
    .from("profiles")
    .select("notification_state")
    .eq("id", user.id)
    .maybeSingle();
  if (readError) {
    // Most likely the column is not there yet. The browser keeps its own copy,
    // so the count still clears; say so rather than pretend.
    return NextResponse.json({ ok: false, stored: "browser" });
  }

  const state = (row?.notification_state ?? {}) as { seen?: unknown };
  const { error } = await admin
    .from("profiles")
    .update({ notification_state: { ...state, seen: mergeSeen(state.seen, ids) } })
    .eq("id", user.id);
  if (error) return NextResponse.json({ ok: false, stored: "browser" });

  return NextResponse.json({ ok: true });
}
