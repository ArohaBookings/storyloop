import type { SupabaseClient, User } from "@supabase/supabase-js";
import type Stripe from "stripe";
import { hasLiveStripeSubscription } from "@/lib/admin-guards";
import { answer, refuse } from "@/lib/app/answers";
import { counted } from "@/lib/app/count";
import { appPerson } from "@/lib/app/guard";
import { jsonBody } from "@/lib/app/json-body";
import { ownerStays } from "@/lib/app/owner";
import { liveAppStorePlan } from "@/lib/app-store-plan-server";
import { appleIdentity } from "@/lib/auth/apple-identity";
import { revokeAppleSignIn } from "@/lib/auth/apple-token";
import { getCentre, getMembership } from "@/lib/centres";
import { EMAIL_REPLY_TO } from "@/lib/email/config";
import { sendPlainEmail } from "@/lib/email/plain";
import { CHILD_MEDIA_BUCKET } from "@/lib/family-media";
import { verifiedEmailOf } from "@/lib/leader-join";
import { isAppStorePlan } from "@/lib/plan-source";
import { getPlanByKey } from "@/lib/plans";
import { consumeRateLimit } from "@/lib/rate-limit";
import { createStripe } from "@/lib/stripe-client";
import { stopWebsitePlans } from "@/lib/stop-website-plans";
import { createAdminSupabase, logAdminAction } from "@/lib/supabase/admin";
import { getOrCreateProfile, type AppProfile } from "@/lib/supabase/profiles";

/**
 * Deleting an account from inside the iPhone app (29 Dec 2026).
 *
 * The order is the point. The money stops first, and if it cannot, nothing is
 * deleted. After that every step finds its own work already done, so a try that
 * fails half way can be made again, and until the very last one they are still
 * signed in to make it. Only then are they told it is gone.
 *
 * What does not go by itself with the account is taken in one step by
 * public.forget_person() (supabase/migrations/20261229_app_people.sql).
 */
export type DeleteDeps = { person: typeof appPerson; now: () => Date; stripe: () => Stripe; revokeApple: (code: string, appleUserId: string) => Promise<boolean> };
const LIVE: DeleteDeps = { person: appPerson, now: () => new Date(), stripe: () => createStripe(), revokeApple: revokeAppleSignIn };

export const DELETE_WORDS = "delete my account";

/** GET /api/app/account/delete: what would go, read before they decide. */
export async function whatWouldGo({ person: who, now }: Pick<DeleteDeps, "person" | "now"> = LIVE): Promise<Response> {
  const person = await who({ closedAccountsToo: true });
  if (person instanceof Response) return person;
  const { user } = person;
  try {
    const admin = createAdminSupabase();
    const count = (table: string) => admin.from(table).select("id", { count: "exact", head: true }).eq("user_id", user.id);
    // Only the links that still open: one that has run out has stopped already.
    const working = (table: string) => count(table).is("revoked_at", null).gt("expires_at", now().toISOString());
    const [own, stories, children, moments, familyLinks, checks, sets, apple, centre] = await Promise.all([
      getOrCreateProfile(user),
      counted(count("stories")),
      counted(count("child_profiles")),
      counted(count("daily_captures")),
      counted(working("family_links")),
      counted(working("story_checks")),
      counted(working("leader_sets").is("purged_at", null)),
      liveAppStorePlan(admin, user.id),
      teamOf(admin, user.id),
    ]);
    return answer({
      stories,
      children,
      moments,
      familyLinks,
      openLeaderLinks: checks + sets,
      websitePlan: hasLiveStripeSubscription(own) ? websitePlan(own) : null,
      appStorePlan: apple && { name: getPlanByKey(apple.plan).name, renewsOn: apple.auto_renew === false ? null : apple.expires_at },
      centre: centre && { name: centre.name, role: centre.role, otherPeople: centre.otherPeople },
      needsApple: appleIdentity(user) !== null,
    });
  } catch (error) {
    console.error("App account deletion could not be looked up:", error);
    return refuse(500, "failed", "We could not look up your account. Try again.");
  }
}

/** When the profile shows another plan, the website's own name for theirs is not known here: "Your website plan stops today." */
function websitePlan(own: AppProfile) {
  if (isAppStorePlan(own) || getPlanByKey(own.plan).key === "free") return { name: "website", paidUntil: null };
  return { name: getPlanByKey(own.plan).name, paidUntil: own.subscription_status === "trialing" ? null : own.current_period_end };
}

/** The team they are in. `closes` when they set it up, so that it ends with their account. */
async function teamOf(admin: SupabaseClient, userId: string) {
  const { data, error } = await admin.from("centres").select("id, name").eq("created_by", userId).order("created_at");
  if (error && error.code !== "PGRST205") throw new Error(`The team could not be read: ${error.message}`);
  const others = (ids: string[]) => counted(admin.from("centre_members").select("user_id", { count: "exact", head: true }).in("centre_id", ids).eq("status", "active").neq("user_id", userId));
  if (data?.length) return { name: data[0].name as string, role: "owner", otherPeople: await others(data.map((row) => row.id as string)), closes: true };
  const membership = await getMembership(userId);
  const centre = membership && (await getCentre(membership.centreId));
  return centre && { name: centre.name, role: membership.role as string, otherPeople: await others([centre.id]), closes: false };
}

/** DELETE /api/app/account */
export async function deleteAccount(request: Request, { person: who, stripe, revokeApple }: DeleteDeps = LIVE): Promise<Response> {
  const person = await who({ closedAccountsToo: true });
  if (person instanceof Response) return person;
  const { user } = person;
  const body = (await jsonBody(request)) ?? {};
  if (body.confirm !== DELETE_WORDS) return refuse(400, "not_confirmed", "Nothing was deleted.");
  const kept = ownerStays(user);
  if (kept) return kept;

  let stopped = false;
  try {
    const admin = createAdminSupabase();
    const [own, team, apple] = await Promise.all([getOrCreateProfile(user), teamOf(admin, user.id), liveAppStorePlan(admin, user.id)]);
    if (team?.closes && team.otherPeople > 0 && body.closeCentre !== true) {
      return refuse(409, "centre_has_people", "Other people are in your team. Closing your account closes the team.", { centre: { name: team.name, otherPeople: team.otherPeople } });
    }
    const appleGoesOn = apple !== null && apple.auto_renew !== false;
    if (appleGoesOn && body.appStoreAcknowledged !== true) return refuse(409, "app_store_plan", "Apple keeps charging until you stop your subscription.");
    if (!(await consumeRateLimit({ scope: "app-delete-account", key: user.id, limit: 3, windowSeconds: 3600 }))) {
      return refuse(429, "too_many", `Too many tries. Wait an hour, or write to ${EMAIL_REPLY_TO}.`);
    }
    await readyToForget(admin);

    let customerId: string | null = null;
    if (own.stripe_customer_id || own.stripe_subscription_id) {
      try {
        ({ stopped, customerId } = await stopWebsitePlans(stripe(), user, own));
      } catch (error) {
        console.error("App account deletion: the website plan could not be stopped:", error);
        return refuse(502, "billing_failed", "We could not stop your website plan, so nothing was deleted. Try again in a minute.");
      }
    }

    // The id and nothing else, so one that stopped half way can be found and finished.
    await logAdminAction("account_delete_started", "user", user.id);
    const appleRevoked = await letGoOfApple(user, body.appleCode, revokeApple);
    await removeFiles(admin, user.id);
    await forget(admin, user);
    const customerLeft = customerId ? await deleteCustomer(stripe(), customerId) : null;
    const { error } = await admin.auth.admin.deleteUser(user.id);
    if (error && error.status !== 404) throw new Error(`The login was not deleted: ${error.message}`);

    // They are gone. Nothing below may say otherwise.
    // Stripe's own message about the plan can have written them an email while we worked.
    await forget(admin, user).catch((problem) => console.error("App account deletion: the last look failed:", problem));
    await sayGoodbye(user, { stopped, appleGoesOn }).catch((problem) => console.error("App account deletion: the goodbye was not sent:", problem));
    await logAdminAction("account_deleted", "user", user.id, customerLeft ? { stripe_customer_left: customerLeft } : {});
    return answer({ deleted: true, appleRevoked });
  } catch (error) {
    console.error("App account deletion stopped half way:", error);
    return refuse(500, "failed", `We could not finish. ${stopped ? "Your plan is stopped. " : ""}Try again, or write to ${EMAIL_REPLY_TO} and we will finish it.`);
  }
}

/** The step that forgets them comes with the same migration as this table. Without it the plan would stop and the account would stay. */
async function readyToForget(admin: SupabaseClient): Promise<void> {
  const { error } = await admin.from("app_store_subscriptions").select("original_transaction_id").limit(1);
  if (error) throw new Error(`20261229_app_people.sql is not in this database: ${error.message}`);
}

async function letGoOfApple(user: User, code: unknown, revoke: DeleteDeps["revokeApple"]): Promise<boolean> {
  const identity = appleIdentity(user);
  if (!identity || typeof code !== "string" || !code) return false;
  try {
    return await revoke(code, String(identity.identity_data?.sub ?? identity.id));
  } catch (error) {
    console.error("App account deletion: Apple was not told:", error);
    return false;
  }
}

/** Somebody who still owns a file cannot be deleted, so the files go first. A store that was never made holds none. */
async function removeFiles(admin: SupabaseClient, userId: string): Promise<void> {
  const store = admin.storage.from(CHILD_MEDIA_BUCKET);
  const inFolder = async (folder: string): Promise<string[]> => {
    const files: string[] = [];
    for (let offset = 0; ; offset += 100) {
      const { data, error } = await store.list(folder, { limit: 100, offset });
      if (error && /not found/i.test(error.message)) return files;
      if (error) throw new Error(`Files could not be listed: ${error.message}`);
      // A folder has no id of its own.
      for (const item of data) files.push(...(item.id ? [`${folder}/${item.name}`] : await inFolder(`${folder}/${item.name}`)));
      if (data.length < 100) return files;
    }
  };
  const files = await inFolder(userId);
  for (let from = 0; from < files.length; from += 100) {
    const { error } = await store.remove(files.slice(from, from + 100));
    if (error) throw new Error(`Files could not be removed: ${error.message}`);
  }
}

/**
 * Only ever the address they sign in with: the one on the profile is theirs to
 * change, and could be somebody else's. So could this one while nobody has proved
 * it, and then what is still open at it is left for its owner.
 */
async function forget(admin: SupabaseClient, user: User): Promise<void> {
  const { error } = await admin.rpc("forget_person", { p_user_id: user.id, p_email: user.email ?? "", p_proved: verifiedEmailOf(user) !== null });
  if (error) throw new Error(`forget_person failed: ${error.message}`);
}

/** The customer's id when it is still there, so the owner can finish by hand. */
async function deleteCustomer(stripe: Stripe, customerId: string): Promise<string | null> {
  try {
    await stripe.customers.del(customerId);
    return null;
  } catch (error) {
    console.error("App account deletion: the Stripe customer is still there:", error);
    return customerId;
  }
}

async function sayGoodbye(user: User, { stopped, appleGoesOn }: { stopped: boolean; appleGoesOn: boolean }): Promise<void> {
  if (!user.email) return;
  await sendPlainEmail({
    to: user.email,
    type: "account_deleted",
    subject: "Your StoryLoop account is gone",
    title: "Your account is gone",
    preview: "Your account, your stories and the children you added have been deleted.",
    lines: [
      "Kia ora,",
      "Your StoryLoop account has been deleted, with your stories, the children you added and everything else you saved. Links you sent no longer work. It cannot be undone.",
      ...(stopped ? ["Your website plan has stopped, and you will not be charged again."] : []),
      ...(appleGoesOn ? ["You had a plan through the App Store. Apple keeps charging until you stop it: open Settings on your iPhone, tap your name, then Subscriptions."] : []),
      "If you did not ask for this, reply to this email straight away.",
    ],
  });
}
