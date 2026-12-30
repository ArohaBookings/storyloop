import { answer, failed, refuse } from "@/lib/app/answers";
import { counted } from "@/lib/app/count";
import { appPerson, type AppPerson } from "@/lib/app/guard";
import { ownerStays } from "@/lib/app/owner";
import { consumeRateLimit } from "@/lib/rate-limit";
import { createAdminSupabase } from "@/lib/supabase/admin";

/**
 * POST /api/app/auth/discard-new (29 Dec 2026).
 *
 * Somebody with an account taps Continue with Apple and hides their address, or
 * uses an Apple ID with another one. Supabase makes them a new, empty account at
 * once, and it holds their Apple sign in until it is gone. When they say "No, I
 * already have one", it is thrown away here and the sign in joins the real one.
 *
 * Every line of isEmpty() has to hold, and anything we cannot read counts as used.
 */
type Deps = { person: typeof appPerson; now: () => Date };
const LIVE: Deps = { person: appPerson, now: () => new Date() };

const HOUR_MS = 3_600_000;

export async function discardNew({ person: who, now }: Deps = LIVE): Promise<Response> {
  const person = await who({ closedAccountsToo: true });
  if (person instanceof Response) return person;
  const { id } = person.user;
  const kept = ownerStays(person.user);
  if (kept) return kept;
  if (!(await consumeRateLimit({ scope: "app-discard-new", key: id, limit: 5, windowSeconds: 3600 }))) {
    return refuse(429, "too_many", "Too many tries. Wait an hour and try again.");
  }
  try {
    if (!(await isEmpty(person, now()))) return refuse(409, "not_empty", "This account has already been used, so we kept it.");
    const { error } = await createAdminSupabase().auth.admin.deleteUser(id);
    if (error) throw new Error(error.message);
    return answer({ discarded: true });
  } catch (error) {
    console.error("App: a new account was not thrown away:", error);
    return failed();
  }
}

async function isEmpty({ user, profile }: AppPerson, now: Date): Promise<boolean> {
  if (user.app_metadata?.storyloop_onboarded_at) return false;
  if (now.getTime() - Date.parse(user.created_at) >= HOUR_MS) return false;
  if ((user.identities ?? []).some((identity) => identity.provider === "email")) return false;
  if (profile.plan !== "free" || profile.stripe_customer_id || profile.stripe_subscription_id) return false;
  const admin = createAdminSupabase();
  const theirs = (table: string) => counted(admin.from(table).select("user_id", { count: "exact", head: true }).eq("user_id", user.id));
  const used = await Promise.all(["stories", "child_profiles", "daily_captures", "centre_members", "app_store_subscriptions"].map(theirs));
  return used.every((count) => count === 0);
}
