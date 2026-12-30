import type { SupabaseClient } from "@supabase/supabase-js";
import { bestAppStorePlan, type AppStoreSubscription } from "@/lib/app-store-plan";
import type { SubscriptionLike } from "@/lib/mrr";
import { appStorePlanRefusal } from "@/lib/plan-source";

/** Before 20261229_app_people.sql has run nobody can have an App Store plan: the answer is none, not a fault. */
const notThereYet = (error: { code?: string }) => error.code === "PGRST205" || error.code === "42P01";

async function readPlans(query: PromiseLike<{ data: unknown[] | null; error: { code?: string; message: string } | null }>): Promise<AppStoreSubscription[]> {
  const { data, error } = await query;
  if (error && !notThereYet(error)) throw new Error(`App Store plans could not be read: ${error.message}`);
  return (data ?? []) as AppStoreSubscription[];
}

/** Every App Store subscription somebody has or has had. Throws when they could not be read. */
export const appStoreSubscriptions = (admin: SupabaseClient, userId: string): Promise<AppStoreSubscription[]> =>
  readPlans(admin.from("app_store_subscriptions").select("*").eq("user_id", userId));

/**
 * The App Store plan somebody has now, or null. Throws when it could not be
 * read, because "none" would let the site sell them a second plan.
 */
export async function liveAppStorePlan(admin: SupabaseClient, userId: string): Promise<AppStoreSubscription | null> {
  return bestAppStorePlan(await appStoreSubscriptions(admin, userId));
}

/** Accounts that got a plan from Apple's test shop since then. */
export async function testShopAccounts(admin: SupabaseClient, since: string): Promise<Set<string>> {
  const bought = await readPlans(admin.from("app_store_subscriptions").select("user_id").eq("environment", "Sandbox").not("user_id", "is", null).gte("created_at", since));
  return new Set(bought.map((row) => row.user_id as string));
}

/** The ones that should be over by their own dates and are not (lib/app-store-plan.ts hasLapsed decides). */
export const runningPastTheirEnd = (admin: SupabaseClient, before: string): Promise<AppStoreSubscription[]> =>
  readPlans(admin.from("app_store_subscriptions").select("*").in("status", ["trialing", "active", "grace", "retry"]).lt("expires_at", before));

/** Accounts that show an App Store plan although none of theirs is running. Before the migration there is no such column, and nobody. */
export async function showingAppleWithNoneRunning(admin: SupabaseClient): Promise<string[]> {
  const { data, error } = await admin.from("profiles").select("id").eq("plan_source", "apple");
  if (error) {
    if (error.code === "42703" || error.code === "PGRST204" || notThereYet(error)) return [];
    throw new Error(`App Store payers could not be read: ${error.message}`);
  }
  const running = await appStorePayers(admin);
  return (data ?? []).map((row) => row.id as string).filter((id) => !running.has(id));
}

/** Why the website must not start a plan for this person, or null when it may. */
export async function appStoreRefusalFor(admin: SupabaseClient, userId: string): Promise<string | null> {
  const plan = await liveAppStorePlan(admin, userId);
  return plan && appStorePlanRefusal({ autoRenew: plan.auto_renew, expiresAt: plan.expires_at, currency: plan.currency });
}

/** Everybody with a plan through the App Store now, for lists of accounts, and whether they have stopped it from renewing. */
export async function appStorePayers(admin: SupabaseClient): Promise<Map<string, { stopped: boolean }>> {
  const rows = await readPlans(admin.from("app_store_subscriptions").select("user_id, auto_renew").in("status", ["trialing", "active", "grace", "retry"]));
  return new Map(rows.flatMap((row) => (row.user_id ? [[row.user_id, { stopped: row.auto_renew === false }] as const] : [])));
}

const MRR_STATUS: Record<AppStoreSubscription["status"], string> = { trialing: "trialing", active: "active", grace: "past_due", retry: "unpaid", expired: "canceled", revoked: "canceled" };
const seconds = (date: string | null) => (date ? Math.floor(Date.parse(date) / 1000) : null);

/**
 * App Store subscriptions in the shape lib/mrr.ts counts Stripe's in, at the
 * price the customer pays (Apple keeps its share of it afterwards). Only real
 * ones: a tester's purchase is not money.
 */
export async function appStoreSubscriptionsForMrr(admin: SupabaseClient): Promise<SubscriptionLike[]> {
  const rows = await readPlans(admin.from("app_store_subscriptions").select("*").eq("environment", "Production").not("user_id", "is", null).limit(5000));
  return rows.map((row) => ({
    id: `apple:${row.original_transaction_id}`,
    status: MRR_STATUS[row.status],
    currency: (row.currency ?? "").toLowerCase(),
    created: seconds(row.created_at) ?? 0,
    canceled_at: MRR_STATUS[row.status] === "canceled" ? seconds(row.expires_at) : null,
    metadata: { user_id: row.user_id!, plan: row.plan },
    items: [{ unit_amount: Math.round((row.price_milliunits ?? 0) / 10), quantity: 1, interval: "month", interval_count: 1 }],
  }));
}
