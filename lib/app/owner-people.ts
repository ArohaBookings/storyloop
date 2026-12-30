import { revalidateTag } from "next/cache";
import { accountSignals, weeklyBuckets } from "@/lib/admin-activity";
import { guardAdminAction, isChargedWhileComped, sanitizeAdminSearch } from "@/lib/admin-guards";
import { answer, refuse } from "@/lib/app/answers";
import { asOwner, LIVE_OWNER, type OwnerDeps } from "@/lib/app/owner";
import { ownerPage, type AppFacts } from "@/lib/app/owner-page";
import { howMany, row, rows } from "@/lib/app/reading";
import { isLive } from "@/lib/app-store-plan";
import { appStoreSubscriptions } from "@/lib/app-store-plan-server";
import { isStoryId } from "@/lib/following-on-server";
import { loadOwnerHome } from "@/lib/owner-home/load";
import { sourceName, whatTheyDo, type NumbersFacts } from "@/lib/owner-home/numbers";
import { OWNER_TAG } from "@/lib/owner-home/tag";
import { day, moment } from "@/lib/owner-home/words";
import { isAppStorePlan } from "@/lib/plan-source";
import { getPlanByKey, normalizePlanKey } from "@/lib/plans";
import { createAdminSupabase, logAdminAction } from "@/lib/supabase/admin";

/**
 * The owner's addresses in the app (29 December 2026): the page, somebody by
 * name, and one person. Everything here reads with the server's own key, so
 * every one of them comes in through asOwner() first. No story, no note and no
 * child's name is ever read, only dates and counts.
 */

const NO_NAME = "Somebody with no account";
const firstNameOf = (name: string | null | undefined) => name?.trim().split(/\s+/)[0] || null;

// ---- The page. ----

/** What people said to us, newest first: an idea, a problem, a word of thanks. In their own words. */
async function whatTheySaid(now: number) {
  const admin = createAdminSupabase();
  const said = await rows<{ user_id: string | null; category: string | null; message: string; created_at: string }>(
    admin.from("feedback_submissions").select("user_id, category, message, created_at").order("created_at", { ascending: false }).limit(15));
  const ids = [...new Set(said.flatMap((one) => (one.user_id ? [one.user_id] : [])))];
  const names = new Map(ids.length ? (await rows<{ id: string; full_name: string | null }>(admin.from("profiles").select("id, full_name").in("id", ids))).map((one) => [one.id, firstNameOf(one.full_name)]) : []);
  return said.map((one) => ({
    at: one.created_at, when: moment(one.created_at, now), name: one.user_id ? names.get(one.user_id) ?? "Somebody" : NO_NAME,
    // In the two words the app draws. The form itself says "feature_request" and "bug".
    kind: one.category === "feature_request" ? "idea" : one.category === "bug" ? "report" : one.category ?? "message", words: one.message.slice(0, 1200), personId: one.user_id,
  }));
}

export async function loadAppFacts(): Promise<AppFacts | null> {
  const { data, error } = await createAdminSupabase().rpc("owner_app");
  if (error) console.error("[owner-app] could not be read:", error.message);
  return error ? null : (data as AppFacts);
}

type PageDeps = OwnerDeps & { load: typeof loadOwnerHome; app: () => Promise<AppFacts | null>; drop: () => void };
const LIVE_PAGE: PageDeps = { ...LIVE_OWNER, load: loadOwnerHome, app: loadAppFacts, drop: () => revalidateTag(OWNER_TAG) };

/** GET /api/app/owner, and with ?fresh=1 after a pull: the numbers are kept five minutes otherwise. */
export const readOwner = (deps: PageDeps = LIVE_PAGE, fresh = false) => asOwner(deps, async () => {
  if (fresh) deps.drop();
  const [home, app] = await Promise.all([deps.load(), deps.app()]);
  const said = await whatTheySaid(home.now).catch(() => null);
  const page = ownerPage(home, app);
  return answer({ ...page, said: said ?? [], missing: said ? page.missing : [...page.missing, "what people told us"] });
});

// ---- Finding somebody. ----

type PersonRow = { id: string; email: string | null; full_name: string | null; plan: string | null; total_stories: number | null; created_at: string; last_seen_at: string | null };

/** GET /api/app/owner/people?find=: the newest fifty, or those whose name or address has these letters in it. */
export const readOwnerPeople = (deps: OwnerDeps = LIVE_OWNER, asked: string | null = "") => asOwner(deps, async ({ user }) => {
  const find = sanitizeAdminSearch(asked);
  let query = createAdminSupabase().from("profiles").select("id, email, full_name, plan, total_stories, created_at, last_seen_at").neq("id", user.id).order("created_at", { ascending: false }).limit(50);
  if (find) query = query.or(`email.ilike.%${find}%,full_name.ilike.%${find}%`);
  return answer({
    people: (await rows<PersonRow>(query)).map((one) => ({
      id: one.id, name: one.full_name?.trim() || one.email || "No name", plan: getPlanByKey(normalizePlanKey(one.plan)).name, stories: one.total_stories ?? 0, joinedAt: one.created_at, lastHereAt: one.last_seen_at,
    })),
  });
});

// ---- One person. ----

type Line = { at: string; words: string; tone: "good" | "bad" | "plain"; n?: number };
const HOUR_MS = 3_600_000;
/** The website's own words for something a person did, or null for what is not worth a line (a scroll, a page). */
const didWords = (event: string) => { const { does, trouble } = whatTheyDo({ uses: [{ e: event, people: 1, payers: 0, times: 1 }] } as unknown as NumbersFacts); return does[0]?.name ?? trouble[0]?.name ?? null; };

/** One line for a run of the same thing within a few hours: "Wrote 3 stories". Pure. */
function inRuns(lines: Line[], many: (words: string, n: number) => string): Line[] {
  const runs: Array<Line & { n: number; last: number }> = [];
  for (const line of [...lines].sort((a, b) => Date.parse(b.at) - Date.parse(a.at))) {
    const run = runs.find((one) => one.words === line.words && one.last - Date.parse(line.at) < 3 * HOUR_MS);
    if (run) { run.n += 1; run.last = Date.parse(line.at); } else runs.push({ ...line, n: 1, last: Date.parse(line.at) });
  }
  return runs.map(({ at, words, tone, n }) => ({ at, tone, words: n > 1 ? many(words, n) : words }));
}

type Profile = PersonRow & {
  plan_source: string | null; subscription_status: string | null; stripe_subscription_id: string | null; current_period_end: string | null; trial_ends_at: string | null;
  is_active: boolean | null; is_internal: boolean | null; last_story_at: string | null; signup_source: string | null; signup_referrer_host: string | null;
};
const PROFILE = "id, email, full_name, plan, plan_source, subscription_status, stripe_subscription_id, current_period_end, trial_ends_at, total_stories, created_at, last_seen_at, last_story_at, is_active, is_internal, signup_source, signup_referrer_host";

function planWords(profile: Profile, fromTestShop: boolean): string {
  const status = profile.subscription_status ?? "free";
  if (normalizePlanKey(profile.plan) === "free") return "On the free plan";
  if (status === "admin_override") return "Given by us, nobody is charged";
  if (fromTestShop) return "From Apple's test shop, nobody is charged";
  const where = isAppStorePlan(profile) ? "in the App Store" : "on the website";
  if (status === "trialing") return `In a free time ${where}${profile.trial_ends_at ? ` until ${day(profile.trial_ends_at)}` : ""}`;
  if (status === "past_due" || status === "payment_required") return `The last payment ${where} did not go through`;
  return `Pays ${where}${profile.current_period_end ? `, renews ${day(profile.current_period_end)}` : ""}`;
}

/** GET /api/app/owner/people/[id] */
export const readOwnerPerson = (deps: OwnerDeps & { now: () => Date } = { ...LIVE_OWNER, now: () => new Date() }, id = "") => asOwner(deps, async () => {
  const notHere = () => refuse(404, "not_found", "We could not find that person.");
  if (!isStoryId(id)) return notHere();
  const admin = createAdminSupabase();
  const profile = await row<Profile>(admin.from("profiles").select(PROFILE).eq("id", id).maybeSingle());
  if (!profile) return notHere();
  const now = deps.now();
  const bought = isAppStorePlan(profile) ? (await appStoreSubscriptions(admin, id)).filter(isLive) : [];
  const fromTestShop = bought.length > 0 && bought.every((one) => one.environment === "Sandbox");
  const [written, stories, events, money, emails, member] = await Promise.all([
    rows<{ created_at: string }>(admin.from("stories").select("created_at").eq("user_id", id).order("created_at", { ascending: false }).limit(1000)),
    howMany(admin.from("stories").select("id", { count: "exact", head: true }).eq("user_id", id)),
    rows<{ event_type: string; created_at: string }>(admin.from("page_events").select("event_type, created_at").eq("user_id", id).order("created_at", { ascending: false }).limit(400)),
    // Stripe says every payment twice, under two names. The totals count invoice.paid, and so does this.
    rows<{ type: string | null; summary: string | null; stripe_created_at: string | null; received_at: string | null }>(admin.from("stripe_webhook_events").select("type, summary, stripe_created_at, received_at").eq("user_id", id).neq("type", "invoice.payment_succeeded").order("received_at", { ascending: false }).limit(60)),
    // The log keeps the ones that were held back as well, with a time.
    rows<{ email_type: string; sent_at: string }>(admin.from("email_events").select("email_type, sent_at").eq("user_id", id).eq("delivery_status", "sent").order("sent_at", { ascending: false }).limit(60)),
    row<{ centre_id: string; role: string }>(admin.from("centre_members").select("centre_id, role").eq("user_id", id).eq("status", "active").maybeSingle()),
  ]);
  const centre = member && (await row<{ name: string }>(admin.from("centres").select("name").eq("id", member.centre_id).maybeSingle()));

  const paid = /^invoice\.paid$/, bad = /failed|refunded|deleted/;
  const lines = [
    ...inRuns(written.map((one) => ({ at: one.created_at, words: "Wrote a story", tone: "plain" })), (_, n) => `Wrote ${n} stories`),
    // A story is counted from the stories themselves.
    ...inRuns(events.flatMap((one) => { const words = one.event_type === "story_created" ? null : didWords(one.event_type); return words ? [{ at: one.created_at, words, tone: "plain" as const }] : []; }), (words, n) => `${words} ${n} times`),
    ...money.flatMap((one): Line[] => { const at = one.stripe_created_at ?? one.received_at; return one.summary && at ? [{ at, words: one.summary, tone: paid.test(one.type ?? "") ? "good" : bad.test(one.type ?? "") ? "bad" : "plain" }] : []; }),
    ...emails.map((one): Line => ({ at: one.sent_at, words: `We emailed them: ${one.email_type.replaceAll("_", " ")}`, tone: "plain" })),
    { at: profile.created_at, words: "Made an account", tone: "good" as const },
  ].sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
  const from = sourceName(profile.signup_referrer_host, profile.signup_source);

  return answer({
    id: profile.id, name: profile.full_name?.trim() || profile.email || "No name", firstName: firstNameOf(profile.full_name), email: profile.email,
    plan: { name: getPlanByKey(normalizePlanKey(profile.plan)).name, words: planWords(profile, fromTestShop) },
    signals: accountSignals({ plan: profile.plan, subscriptionStatus: profile.subscription_status, isActive: profile.is_active, chargedWhileComped: isChargedWhileComped(profile), storyCount: stories, lastStoryAt: written[0]?.created_at ?? profile.last_story_at, now })
      .map(({ tone, text }) => ({ tone, words: text })),
    joinedAt: profile.created_at, from: from === "No source given" ? null : from, lastHereAt: profile.last_seen_at, lastStoryAt: written[0]?.created_at ?? null,
    stories, weeks: weeklyBuckets(written.map((one) => one.created_at), 26, now),
    centre: member && centre ? { name: centre.name, role: member.role } : null,
    ours: profile.is_internal === true,
    closed: profile.is_active === false,
    timeline: lines.slice(0, 60).map((line) => ({ at: line.at, when: moment(line.at, now.getTime()), words: line.words, tone: line.tone })),
  });
});

/** POST /api/app/owner/people/[id] { do: "open" }: a closed account is opened again. The one thing about a person that can be changed from the phone. */
export const reopenPerson = (deps: OwnerDeps = LIVE_OWNER, id = "") => asOwner(deps, async () => {
  const admin = createAdminSupabase();
  const profile = isStoryId(id) ? await row<Profile>(admin.from("profiles").select(PROFILE).eq("id", id).maybeSingle()) : null;
  if (!profile) return refuse(404, "not_found", "We could not find that person.");
  if (profile.is_active !== false) return refuse(409, "not_closed", "Their account is open already.");
  const verdict = guardAdminAction("enable", profile);
  if (!verdict.allowed) return refuse(409, "not_allowed", verdict.reason);
  const { error } = await admin.auth.admin.updateUserById(id, { ban_duration: "none" });
  if (error) throw new Error(error.message);
  await rows(admin.from("profiles").update({ is_active: true }).eq("id", id).select("id"));
  await logAdminAction("enable_user", "user", id, { from: "the app" });
  return answer({ closed: false });
});
