import type { JWSTransactionDecodedPayload } from "@apple/app-store-server-library";
import type { SupabaseClient } from "@supabase/supabase-js";
import type Stripe from "stripe";
import { hasLiveStripeSubscription } from "@/lib/admin-guards";
import { appStoreSide, bestAppStorePlan, hasLapsed, isLive, moneyLines, profileForAppStore, supersedes, type AppStoreSubscription, type AppleNews } from "@/lib/app-store-plan";
import { appStoreSubscriptions, runningPastTheirEnd, showingAppleWithNoneRunning, testShopAccounts } from "@/lib/app-store-plan-server";
import { EMAIL_REPLY_TO } from "@/lib/email/config";
import { sendPlainEmail } from "@/lib/email/plain";
import { isAppStorePlan, resolvePlan } from "@/lib/plan-source";
import { consumeRateLimit } from "@/lib/rate-limit";
import { closePaymentPages, foundInStripe } from "@/lib/stop-website-plans";
import { updateProfileForSubscription } from "@/lib/stripe-profile-sync";

/**
 * The one way anything Apple says reaches an account (29 Dec 2026): a purchase
 * from the phone, Apple's own notices, and an end nobody told us about. Every
 * step can be made again, so a message that failed half way is simply sent again.
 */
const TABLE = "app_store_subscriptions";
type Kept = { owner: string | null; after: AppleNews["row"]; began: boolean; /** Whose it was, when it has just gone to somebody else. */ left: string | null; /** The test shop has had its day: nothing was written. */ full?: true };
type Told = { news: AppleNews; transaction: JWSTransactionDecodedPayload; /** Who brings it; null when it is Apple. */ asker: string | null; at: string; now: Date };

export async function takeAppleNews(admin: SupabaseClient, stripe: () => Stripe, told: Told): Promise<{ owner: string | null; live: boolean; /** Not kept: the test shop has had its ten people for today. */ full?: true }> {
  const { owner, after, began, left, full } = await keep(admin, told);
  if (full) return { owner, live: false, full };
  if (owner) {
    const own = await showRightPlan(admin, stripe, owner, told.now);
    // A payment page left open in a browser could still start a second plan. Theirs is running already, so this may fail.
    if (began && own?.stripe_customer_id) await closePaymentPages(stripe(), { id: owner }, own.stripe_customer_id).catch((error) => console.error("App Store: open payment pages were not closed:", error));
  }
  // The account it has just moved away from: it was over there, and this makes sure that it shows. The sweep would too, so it never stands in the way.
  if (left) await showRightPlan(admin, stripe, left, told.now).catch((error) => console.error("App Store: the account a plan moved away from was not looked at:", error));
  return { owner, live: isLive(after) };
}

/** Writes the row, unless we know better already. The phone and Apple can say the same thing in the same second, so it looks again when the row has moved. */
async function keep(admin: SupabaseClient, { news, transaction, asker, at, now }: Told): Promise<Kept> {
  const id = news.row.original_transaction_id;
  for (let tries = 0; tries < 5; tries += 1) {
    const { data, error } = await admin.from(TABLE).select("*").eq("original_transaction_id", id).maybeSingle();
    if (error) throw new Error(`An App Store plan could not be read: ${error.message}`);
    const before = data as AppStoreSubscription | null;
    const isNews = supersedes(news, before);
    const after = isNews ? news.row : before!;
    const began = isLive(after) && !(before && isLive(before));
    // Apple keeps one number for a subscription for ever, whoever starts it again. One that was over and is bought anew
    // belongs to the account that is named now. One that is running never moves.
    const movesTo = before?.user_id && began && isNews && news.account && news.account !== before.user_id && (await isThere(admin, news.account)) ? news.account : null;
    const owner = movesTo ?? before?.user_id ?? (await firstOwner(admin, news.account, asker));
    const kept: Kept = { owner, after, began, left: movesTo ? before!.user_id : null };
    // It was over before we ever heard of it.
    if (!before && !isLive(after)) return kept;

    if (after.environment === "Sandbox" && isLive(after) && owner && owner !== before?.user_id && !(await roomInTestShop(admin, owner, now))) return { ...kept, full: true };

    // Written first: if the row then fails, the same lines come again and are the same. But it is our own bookkeeping,
    // and never stands between somebody and what they paid for. A payment missed here is written with the next message.
    await writeMoney(admin, moneyLines({ before, after, transaction, at }), id, owner).catch((problem) => console.error("App Store:", problem));
    const write = { ...(isNews ? after : {}), user_id: owner, updated_at: now.toISOString() };
    if (!before) {
      const { error: refused } = await admin.from(TABLE).insert(write);
      if (!refused) return kept;
      if (refused.code !== "23505") throw new Error(`An App Store plan was not kept: ${refused.message}`);
      continue;
    }
    if (!isNews && before.user_id === owner) return kept;
    const { data: saved, error: refused } = await admin.from(TABLE).update(write).eq("original_transaction_id", id).eq("updated_at", before.updated_at).select("original_transaction_id");
    if (refused) throw new Error(`An App Store plan was not kept: ${refused.message}`);
    if (saved.length) return kept;
  }
  throw new Error("An App Store plan kept changing while it was written.");
}

const TEST_SHOP_A_DAY = 10;

/**
 * Apple's reviewers buy in the test shop with the shop build, from any account,
 * so it is open to everybody. Nobody pays there, so it opens a plan for so many
 * accounts in 24 hours and no more (30 Dec 2026). Two in the same second can both
 * have the last place: that is one plan too many, and not worth a lock.
 */
async function roomInTestShop(admin: SupabaseClient, owner: string, now: Date): Promise<boolean> {
  const had = await testShopAccounts(admin, new Date(now.getTime() - 86_400_000).toISOString());
  if (had.has(owner) || had.size < TEST_SHOP_A_DAY) return true;
  if (await consumeRateLimit({ scope: "app-test-shop-told", key: "owner", limit: 1, windowSeconds: 86_400 })) {
    await sendPlainEmail({
      to: process.env.ADMIN_EMAIL?.trim() || EMAIL_REPLY_TO,
      type: "app_test_shop_full",
      subject: "Apple's test shop has opened 10 plans in a day",
      title: "The test shop is shut for now",
      preview: "10 accounts got a plan there in 24 hours.",
      lines: [
        `${TEST_SHOP_A_DAY} accounts got a plan from Apple's test shop in the last 24 hours. Nobody pays there, so the next one got nothing.`,
        "Apple's reviewers and people with a TestFlight build buy there. If you are testing, the number can be raised (lib/app-store-plan-writer.ts). If you are not, look at who has a TestFlight build.",
        "Real purchases are not touched, and it opens again by itself.",
      ],
    }).catch((error) => console.error("App Store: the owner was not told that the test shop is full:", error instanceof Error ? error.message : "unknown"));
  }
  return false;
}

/** Nobody has it yet: it is the account the app named when buying, while that account is there. Otherwise whoever brings it. */
async function firstOwner(admin: SupabaseClient, named: string | null, asker: string | null): Promise<string | null> {
  if (!named || named === asker) return asker;
  return (await isThere(admin, named)) ? named : asker;
}

async function isThere(admin: SupabaseClient, account: string): Promise<boolean> {
  const { data, error } = await admin.from("profiles").select("id").eq("id", account).maybeSingle();
  if (error) throw new Error(`Whose purchase is this? ${error.message}`);
  return data !== null;
}

async function writeMoney(admin: SupabaseClient, lines: ReturnType<typeof moneyLines>, subscription: string, owner: string | null): Promise<void> {
  const customer_id = `apple:${subscription}`;
  if (lines.length) {
    const rows = lines.map((line) => ({ ...line, customer_id, user_id: owner, status: "processed", completed_at: line.stripe_created_at }));
    const { error } = await admin.from("stripe_webhook_events").upsert(rows, { onConflict: "event_id", ignoreDuplicates: true });
    if (error) throw new Error(`An App Store payment was not written down: ${error.message}`);
  }
  // Paid before we knew who it was.
  if (owner) await admin.from("stripe_webhook_events").update({ user_id: owner }).eq("customer_id", customer_id).is("user_id", null);
}

type Own = { plan: string | null; subscription_status: string | null; plan_source?: string | null; stripe_subscription_id: string | null; stripe_customer_id: string | null };

/**
 * Writes onto the profile the plan somebody has now, whoever takes the money for
 * it. While it shows Apple's, only Stripe knows what a website plan beside it has
 * become, so Stripe is asked. Throws when it could not be sure: nothing is taken
 * away on a guess.
 */
async function showRightPlan(admin: SupabaseClient, stripe: () => Stripe, userId: string, now: Date): Promise<Own | null> {
  const [bought, { data, error }] = await Promise.all([appStoreSubscriptions(admin, userId), admin.from("profiles").select("*").eq("id", userId).maybeSingle()]);
  if (error) throw new Error(`The profile could not be read: ${error.message}`);
  const own = data as Own | null;
  if (!own) return null;
  const apple = bestAppStorePlan(bought);
  const showsApple = isAppStorePlan(own);

  if (showsApple && own.stripe_subscription_id) {
    const website = await foundInStripe(stripe().subscriptions.retrieve(own.stripe_subscription_id));
    if (website && website.status !== "canceled" && website.status !== "incomplete_expired") {
      await updateProfileForSubscription(admin, website, { userId });
      return own;
    }
  }
  let next: Record<string, unknown> | null = null;
  if (apple) {
    // A website plan or a gift that is as good stays where it is, and Apple's runs beside it.
    const other = !showsApple && (hasLiveStripeSubscription(own) || own.subscription_status === "admin_override") ? { plan: own.plan, status: own.subscription_status } : null;
    if (resolvePlan({ stripe: other, apple: appStoreSide(apple) }) === "stripe") return own;
    // An access code's number of stories does not cap somebody who pays.
    next = { ...profileForAppStore(apple), ...(showsApple ? {} : { upgraded_at: now.toISOString(), monthly_story_limit_override: null }) };
  } else if (showsApple) {
    const ends = bought.map((row) => row.expires_at ?? "").sort().at(-1);
    next = { plan: "free", subscription_status: "cancelled", plan_source: null, stripe_subscription_id: null, trial_ends_at: null, current_period_end: ends || null };
  }
  if (next) {
    const { error: refused } = await admin.from("profiles").update(next).eq("id", userId);
    if (refused) throw new Error(`The plan was not written: ${refused.message}`);
  }
  return own;
}

/**
 * Ends the plans whose end Apple never managed to tell us, so that nobody keeps
 * one for ever. Run with the six-hourly emails. Answers how many.
 */
export async function endLapsedAppStorePlans(admin: SupabaseClient, stripe: () => Stripe, now: Date): Promise<number> {
  const lapsed = (await runningPastTheirEnd(admin, now.toISOString())).filter((row) => hasLapsed(row, now));
  let ended = 0;
  for (const row of lapsed) {
    const { data } = await admin.from(TABLE).update({ status: "expired", updated_at: now.toISOString() }).eq("original_transaction_id", row.original_transaction_id).eq("updated_at", row.updated_at).select("user_id");
    if (!data?.length) continue;
    ended += 1;
    if (row.user_id) await showRightPlan(admin, stripe, row.user_id, now);
  }
  // Marked as over an earlier time, and then the account could not be written: nothing above looks at those again.
  for (const id of await showingAppleWithNoneRunning(admin)) await showRightPlan(admin, stripe, id, now);
  return ended;
}
