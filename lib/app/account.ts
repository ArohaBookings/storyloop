import type Stripe from "stripe";
import { answer, refuse } from "@/lib/app/answers";
import { appPerson, type AppPerson } from "@/lib/app/guard";
import { jsonBody } from "@/lib/app/json-body";
import { isOwner } from "@/lib/app/owner";
import { centreOffer, endsUnpaid } from "@/lib/app/centre-start";
import { cleanName, knownName } from "@/lib/app/person-name";
import { appPlan, type AppPlan } from "@/lib/app/plan";
import { appSettings } from "@/lib/app/story-settings";
import { liveAppStorePlan } from "@/lib/app-store-plan-server";
import { hasHiddenEmail } from "@/lib/auth/apple-identity";
import { loadCare } from "@/lib/care-server";
import { canManageTeam, getCentre, getMembership } from "@/lib/centres";
import { getTeamContext, loadTeamQueue } from "@/lib/centre-team-server";
import { ACCOUNT_FREE_DRAFTS, freeAgainOn, freeMonthStart } from "@/lib/free-statements";
import { readFreeStatementsLeft } from "@/lib/free-statements-server";
import { isGatedFreeWeek } from "@/lib/statement-gate-server";
import { accountHasStories } from "@/lib/story-count";
import { getMonthlyStoryLimit } from "@/lib/story-limits";
import { createStripe } from "@/lib/stripe-client";
import { createAdminSupabase } from "@/lib/supabase/admin";
import { getAccessProfile } from "@/lib/supabase/profiles";
import { waitingCount } from "@/lib/team-queue";
import { parseTermSettings } from "@/lib/term-settings";
import { localDate, type Jurisdiction } from "@/lib/terms";
import { workRoleFacts } from "@/lib/work-role-server";
import { DEFAULT_HOUR } from "@/lib/writing-day";

/**
 * GET /api/app/account (29 Dec 2026): one call for Me, the plan, the Team tab
 * and every "3 left" line in the iPhone app. Several of these tables arrive with
 * migrations of their own, so each extra is read by itself and is empty when it
 * cannot be: a missing writing day never costs somebody their account.
 */
export type AccountDeps = { person: typeof appPerson; now: () => Date; stripe?: () => Stripe };
const LIVE: AccountDeps = { person: appPerson, now: () => new Date() };

const HOUR_MS = 3_600_000;

async function quietly<T, U>(read: () => PromiseLike<T>, otherwise: U): Promise<T | U> {
  try {
    return await read();
  } catch {
    return otherwise;
  }
}

export async function getAccount({ person: who, now, stripe = createStripe }: AccountDeps = LIVE): Promise<Response> {
  const person = await who({ closedAccountsToo: true });
  if (person instanceof Response) return person;
  try {
    return answer(await accountOf(person, now(), stripe));
  } catch (error) {
    console.error("App account could not be read:", error);
    return refuse(500, "failed", "Could not load your account. Try again.");
  }
}

async function accountOf({ user, profile }: AppPerson, now: Date, stripe: () => Stripe) {
  const admin = createAdminSupabase();
  const column = async (name: string) => {
    const { data } = await admin.from("profiles").select(name).eq("id", user.id).maybeSingle();
    return (data as unknown as Record<string, unknown> | null) ?? {};
  };
  const [dates, termRow, apple, care, role, centre, written] = await Promise.all([
    column("trial_ends_at, last_reset_at") as Promise<{ trial_ends_at?: string | null; last_reset_at?: string | null }>,
    column("term_settings"),
    quietly(() => liveAppStorePlan(admin, user.id), undefined),
    loadCare(user.id),
    quietly(async () => (await workRoleFacts(user.id)).role, null),
    centreOf(user.id),
    accountHasStories(admin, user.id, profile.total_stories),
    noteTheyAreHere(admin, user.id, profile.last_seen_at, now),
  ]);

  const trialEndsAt = dates.trial_ends_at ?? null;
  const plan = appPlan({ profile, apple, trialEndsAt, endsUnpaid: await endsUnpaid(stripe, profile, trialEndsAt, now) });
  const hadCentre = !centre && plan.source === "none" ? await quietly(() => madeACentre(admin, user.id), true) : true;
  const limit = getMonthlyStoryLimit(profile);
  // The monthly reset is a job, so for the first hours of a month the count can still be last month's.
  const stale = dates.last_reset_at && Date.parse(dates.last_reset_at) < freeMonthStart(now).getTime();
  const used = stale ? 0 : profile.stories_this_month ?? 0;
  const statementsCounted = plan.source !== "centre" && (plan.key === "free" || (await quietly(() => isGatedFreeWeek(user.id, profile), false)));
  const settings = appSettings(profile.story_preferences);
  const terms = parseTermSettings(termRow.term_settings, settings.defaultFramework);
  const left = limit === null ? null : Math.max(limit - used, 0);
  const full = plan.key === "free" && limit !== null && left === 0 ? await quietly(() => fullMonths(admin, user.id, limit, terms.jurisdiction, now), null) : null;

  return {
    user: {
      id: user.id,
      email: user.email ?? "",
      emailHidden: hasHiddenEmail(user),
      ...knownName(profile.full_name, [user.email, profile.email]),
      signedUpAt: user.created_at,
      signInWith: (user.identities ?? []).map((identity) => identity.provider),
    },
    active: profile.is_active !== false,
    plan,
    stories: {
      limit,
      used,
      left,
      freeAgainOn: limit === null ? null : freeAgainOn(now).toISOString().slice(0, 10),
      total: profile.total_stories || (written ? 1 : 0),
      ...(full === null ? {} : { fullMonths: full }),
    },
    statements: statementsCounted ? { limit: ACCOUNT_FREE_DRAFTS, left: await readFreeStatementsLeft(user.id, now) } : { limit: null, left: null },
    settings,
    writingDay: care?.writing_day && care.writing_zone
      ? { day: care.writing_day, hour: care.writing_hour ?? DEFAULT_HOUR, zone: care.writing_zone, email: care.writing_email }
      : null,
    terms,
    role,
    centre,
    centreOffer: centreOffer({ plan, inCentre: centre !== null, hadCentre, now }),
    // Somebody else's centre is theirs to pay for.
    canBuyCentre: (plan.canBuyInApp || plan.canChangeInApp) && (!centre || centre.role === "owner"),
    // Said to one person only: nobody else's answer even has the word in it.
    ...(isOwner(user) ? { owner: true } : {}),
    aiConsentAt: (user.app_metadata?.storyloop_ai_consent_at as string | undefined) ?? null,
    serverTime: now.toISOString(),
  };
}

const A_YEAR = 12;
/**
 * For somebody with no free story left: how many months in a row they have used them all, this one with them. That this
 * one is full is known from the count, also when a story was deleted since. The months before it are counted from what
 * they wrote, by the day it was where they are.
 */
async function fullMonths(admin: ReturnType<typeof createAdminSupabase>, userId: string, all: number, where: Jurisdiction, now: Date): Promise<number> {
  const first = (back: number) => new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - back, 1));
  // From a day before the first of them began in London: it had begun already in New Zealand.
  const since = new Date(first(A_YEAR - 1).getTime() - 24 * HOUR_MS);
  const { data, error } = await admin.from("stories").select("created_at").eq("user_id", userId).gte("created_at", since.toISOString()).order("created_at", { ascending: false }).limit(1000);
  if (error) throw new Error(error.message);
  const months = (data ?? []).map((one) => localDate(one.created_at as string, where)?.slice(0, 7));
  let full = 1;
  while (full < A_YEAR && months.filter((month) => month === first(full).toISOString().slice(0, 7)).length >= all) full += 1;
  return full;
}

/** One free start for a centre. Somebody who has made one before has had theirs. */
async function madeACentre(admin: ReturnType<typeof createAdminSupabase>, userId: string): Promise<boolean> {
  const { count, error } = await admin.from("centres").select("id", { count: "exact", head: true }).eq("created_by", userId);
  if (error) throw new Error(error.message);
  return (count ?? 0) > 0;
}

/** The plan alone, read fresh: what a purchase is answered with (lib/app/store.ts). */
export async function readPlan(user: AppPerson["user"], stripe: () => Stripe = createStripe): Promise<AppPlan> {
  const admin = createAdminSupabase();
  const [profile, apple, { data: dates }] = await Promise.all([
    getAccessProfile(user),
    quietly(() => liveAppStorePlan(admin, user.id), undefined),
    admin.from("profiles").select("trial_ends_at").eq("id", user.id).maybeSingle(),
  ]);
  const trialEndsAt = (dates?.trial_ends_at as string | null | undefined) ?? null;
  return appPlan({ profile, apple, trialEndsAt, endsUnpaid: await endsUnpaid(stripe, profile, trialEndsAt, new Date()) });
}

async function centreOf(userId: string) {
  const membership = await getMembership(userId);
  const centre = membership && (await getCentre(membership.centreId));
  if (!centre) return null;
  const isLeader = canManageTeam(membership);
  return {
    id: centre.id,
    name: centre.name,
    role: membership.role,
    isLeader,
    sharesStories: membership.sharesStories,
    planRunning: centre.plan !== null,
    waiting: isLeader ? waitingCount(await loadTeamQueue(await getTeamContext(userId))) : null,
  };
}

/**
 * PATCH /api/app/account: what they want to be called, and their yes to the AI.
 * The yes lives on the login (app_metadata), where only the server can write it,
 * and keeps the date it was first given until it is taken back.
 */
export async function patchAccount(request: Request, { person: who, now }: AccountDeps = LIVE): Promise<Response> {
  const person = await who();
  if (person instanceof Response) return person;
  const { user, profile } = person;
  const body = (await jsonBody(request)) ?? {};
  const naming = "name" in body;
  const consenting = typeof body.aiConsent === "boolean";
  if (!naming && !consenting) return refuse(400, "nothing_sent", "There was nothing to save.");
  const name = naming ? cleanName(body.name) : profile.full_name;
  if (naming && !name) return refuse(400, "bad_name", "Please add your name.");

  const already = (user.app_metadata?.storyloop_ai_consent_at as string | undefined) ?? null;
  const aiConsentAt = !consenting ? already : body.aiConsent ? already ?? now().toISOString() : null;
  try {
    const admin = createAdminSupabase();
    if (naming) {
      const { error } = await admin.from("profiles").update({ full_name: name }).eq("id", user.id);
      if (error) throw new Error(error.message);
    }
    const { error } = await admin.auth.admin.updateUserById(user.id, {
      ...(naming ? { user_metadata: { full_name: name } } : {}),
      // Supabase keeps the other keys, and drops one that is set to null.
      ...(consenting ? { app_metadata: { storyloop_ai_consent_at: aiConsentAt } } : {}),
    });
    if (error) throw new Error(error.message);
    return answer({ ok: true, ...knownName(name, [user.email, profile.email]), aiConsentAt });
  } catch (error) {
    console.error("App account was not saved:", error);
    return refuse(500, "failed", "That didn't save. Try again.");
  }
}

/** The app asks for the account often; once an hour is enough to know somebody is still with us. */
async function noteTheyAreHere(admin: ReturnType<typeof createAdminSupabase>, userId: string, last: string | null, now: Date): Promise<void> {
  if (last && now.getTime() - Date.parse(last) < HOUR_MS) return;
  await admin.from("profiles").update({ last_seen_at: now.toISOString() }).eq("id", userId);
}
