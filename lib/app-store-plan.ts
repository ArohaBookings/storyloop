import type { JWSRenewalInfoDecodedPayload, JWSTransactionDecodedPayload } from "@apple/app-store-server-library";
import { billingDay } from "@/lib/billing-dates";
import { comparePlans, type PlanSide } from "@/lib/plan-source";
import { getPlanByKey } from "@/lib/plans";
import { formatMoney } from "@/lib/stripe-events";

/**
 * A subscription bought in the iPhone app, as Apple describes it (one row of
 * public.app_store_subscriptions, 29 Dec 2026), and what it means for a plan.
 * Pure; the reading and writing are in lib/app-store-plan-server.ts.
 */
export type AppStoreStatus = "trialing" | "active" | "grace" | "retry" | "expired" | "revoked";

export type AppStoreSubscription = {
  original_transaction_id: string;
  user_id: string | null;
  product_id: string;
  plan: "educator" | "educator_pro" | "centre_starter" | "centre_growth";
  status: AppStoreStatus;
  purchased_at: string | null;
  expires_at: string | null;
  grace_expires_at: string | null;
  auto_renew: boolean | null;
  next_product_id: string | null;
  environment: "Production" | "Sandbox";
  storefront: string | null;
  currency: string | null;
  price_milliunits: number | null;
  last_transaction_id: string | null;
  last_signed_at: string;
  created_at: string;
  updated_at: string;
};

/**
 * Apple's state in the words the rest of StoryLoop reads. In the grace period
 * everything stays open while Apple tries again; after it, new stories wait.
 */
const PROFILE_STATUS: Record<AppStoreStatus, "trialing" | "active" | "past_due" | "payment_required" | "cancelled"> = {
  trialing: "trialing",
  active: "active",
  grace: "past_due",
  retry: "payment_required",
  expired: "cancelled",
  revoked: "cancelled",
};

export const appStoreSide = (row: Pick<AppStoreSubscription, "plan" | "status">): PlanSide => ({ plan: row.plan, status: PROFILE_STATUS[row.status] });

/** What a live App Store plan says about the account it belongs to, in the columns the whole site reads. */
export function profileForAppStore(row: Pick<AppStoreSubscription, "plan" | "status" | "expires_at" | "grace_expires_at">) {
  return {
    plan: row.plan,
    subscription_status: PROFILE_STATUS[row.status],
    plan_source: "apple" as const,
    current_period_end: row.status === "grace" ? row.grace_expires_at ?? row.expires_at : row.expires_at,
    ...(row.status === "trialing" ? { trial_ends_at: row.expires_at } : {}),
  };
}

/** The one that serves them best of those that have not ended, or null. */
export function bestAppStorePlan<T extends Pick<AppStoreSubscription, "plan" | "status">>(rows: readonly T[]): T | null {
  return rows.filter(isLive).sort((a, b) => comparePlans(appStoreSide(b), appStoreSide(a)))[0] ?? null;
}

/** Not over: running, or waiting for a payment Apple may still get. */
export const isLive = (row: Pick<AppStoreSubscription, "status">) => PROFILE_STATUS[row.status] !== "cancelled";

// ---------------------------------------------------------------------------
// What a message from Apple says.
// ---------------------------------------------------------------------------

/** The four plans the app sells, by their names in App Store Connect: two for one person, and two for a team (Leo, 29 Dec 2026). */
const PRODUCTS: Record<string, AppStoreSubscription["plan"]> = {
  "space.storyloop.app.educator.monthly": "educator",
  "space.storyloop.app.pro.monthly": "educator_pro",
  "space.storyloop.app.centre.starter.monthly": "centre_starter",
  "space.storyloop.app.centre.growth.monthly": "centre_growth",
};
const UUID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
/** Apple's data.status. */
const NOTICE_STATUS: Record<number, AppStoreStatus> = { 2: "expired", 3: "retry", 4: "grace", 5: "revoked" };

export type AppleNews = {
  /** The subscription as this message leaves it. Whose it is, is decided where it is kept. */
  row: Omit<AppStoreSubscription, "user_id" | "created_at" | "updated_at">;
  /** The StoryLoop account the app named when buying, in small letters. */
  account: string | null;
};

/**
 * One signed message, read. From a notice: Apple's own status, its renewal block
 * and when it was signed. From the phone there is only the purchase, which says
 * less, so it counts as no newer than the purchase itself. Null when it is not
 * one of our plans, or not theirs to use.
 */
export function readNews({ transaction: tx, renewal, status, signedAt, now }: {
  transaction: JWSTransactionDecodedPayload;
  renewal?: JWSRenewalInfoDecodedPayload | null;
  status?: number;
  signedAt?: number;
  now: Date;
}): AppleNews | null {
  const plan = PRODUCTS[tx.productId ?? ""];
  // isUpgraded: they moved to the other plan, and that purchase speaks for both.
  if (!plan || tx.inAppOwnershipType !== "PURCHASED" || tx.isUpgraded || !tx.originalTransactionId || !tx.transactionId || !tx.purchaseDate || !tx.expiresDate) return null;
  const given = tx.offerDiscountType === "FREE_TRIAL" ? "trialing" : "active";
  const state: AppStoreStatus = status !== undefined ? NOTICE_STATUS[status] ?? given : tx.revocationDate ? "revoked" : tx.expiresDate <= now.getTime() ? "expired" : given;
  const next = renewal?.autoRenewProductId;
  const account = (tx.appAccountToken ?? renewal?.appAccountToken ?? "").toLowerCase();
  return {
    account: UUID.test(account) ? account : null,
    row: {
      original_transaction_id: tx.originalTransactionId,
      product_id: tx.productId!,
      plan,
      status: state,
      purchased_at: date(tx.purchaseDate),
      expires_at: date(tx.expiresDate),
      grace_expires_at: date(renewal?.gracePeriodExpiresDate),
      // Every purchase starts by renewing. Only a notice can say that it has been stopped.
      auto_renew: renewal ? renewal.autoRenewStatus === 1 : true,
      next_product_id: next && next !== tx.productId ? next : null,
      environment: tx.environment === "Production" ? "Production" : "Sandbox",
      storefront: tx.storefront ?? null,
      currency: tx.currency ?? null,
      // A free week costs what comes after it.
      price_milliunits: (state === "trialing" ? renewal?.renewalPrice : null) ?? tx.price ?? null,
      last_transaction_id: tx.transactionId,
      last_signed_at: date(signedAt ?? tx.revocationDate ?? tx.purchaseDate)!,
    },
  };
}

const date = (at: number | null | undefined) => (at ? new Date(at).toISOString() : null);

/**
 * Whether this message changes what we have. Apple repeats messages, they cross,
 * and the phone sends the same purchase at every start. A later month always
 * counts and an earlier one never does: money given back in February for December
 * does not end February. About the same month, the later message counts.
 */
export function supersedes(news: AppleNews, row: AppStoreSubscription | null): boolean {
  if (!row) return true;
  if (row.environment === "Production" && news.row.environment === "Sandbox") return false;
  const month = Date.parse(news.row.purchased_at!) - Date.parse(row.purchased_at ?? "1970-01-01T00:00:00Z");
  return month !== 0 ? month > 0 : Date.parse(news.row.last_signed_at) > Date.parse(row.last_signed_at);
}

const DAY_MS = 86_400_000;

/**
 * Whether a plan is over although nobody told us. Apple repeats a notice for six
 * days, and tries a card that failed for sixty: until then it may still be paid,
 * and a second plan must not be sold beside it.
 */
export function hasLapsed(row: Pick<AppStoreSubscription, "status" | "expires_at" | "grace_expires_at">, now: Date): boolean {
  if (!isLive(row)) return false;
  const end = Date.parse(row.grace_expires_at ?? row.expires_at ?? "");
  return now.getTime() - end > (row.status === "retry" ? 67 : 7) * DAY_MS;
}

// ---------------------------------------------------------------------------
// The owner's money log.
// ---------------------------------------------------------------------------

export type MoneyLine = { event_id: string; type: string; amount: number; currency: string; plan: string; summary: string; stripe_created_at: string };

/**
 * What to write in public.stripe_webhook_events, the log every page of the
 * owner's reads, under the types and first words those pages already look for.
 * One id for each thing that can happen, so a repeat is counted once. Nothing for
 * the sandbox: a tester's purchase is not money.
 */
export function moneyLines({ before, after, transaction: tx, at }: {
  before: AppStoreSubscription | null;
  after: AppleNews["row"];
  transaction: JWSTransactionDecodedPayload;
  /** When a stop, an end or a failure was told. A purchase and money given back carry their own moment. */
  at: string;
}): MoneyLine[] {
  if (after.environment !== "Production") return [];
  const plan = getPlanByKey(after.plan).name;
  const cents = Math.round((after.price_milliunits ?? 0) / 10);
  const paid = Math.round((tx.price ?? 0) / 10);
  const currency = (after.currency ?? "nzd").toLowerCase();
  const until = after.expires_at ? billingDay(after.expires_at, after.currency) : "later";
  const lines: MoneyLine[] = [];
  const line = (id: string, type: string, summary: string, { amount = cents, when = at }: { amount?: number; when?: string | null } = {}) =>
    lines.push({ event_id: `apple:${id}:${tx.transactionId}`, type, amount, currency, plan: after.plan, summary, stripe_created_at: when ?? at });
  const bought = date(tx.purchaseDate);
  const wasLive = before !== null && isLive(before);

  if (!wasLive && isLive(after)) {
    line("began", "customer.subscription.created", after.status === "trialing" ? `Started an ${plan} free week in the App Store, ends ${until}` : `Subscribed to ${plan} in the App Store`, { when: bought });
  } else if (wasLive && !isLive(after)) {
    line("ended", "customer.subscription.deleted", `${plan} in the App Store ended`);
  } else if (wasLive && before.plan !== after.plan) {
    line("changed", "customer.subscription.updated", `Changed plan from ${getPlanByKey(before.plan).name} to ${plan} in the App Store`, { when: bought });
  } else if (wasLive && after.auto_renew !== null && (before.auto_renew !== false) !== after.auto_renew) {
    line(`${after.auto_renew ? "kept" : "stopped"}:${Date.parse(after.last_signed_at)}`, "customer.subscription.updated", after.auto_renew ? `Changed their mind and kept ${plan} in the App Store` : `Cancelled ${plan} in the App Store, keeps access until ${until}`);
  }
  if ((after.status === "grace" || after.status === "retry") && before?.status !== "grace" && before?.status !== "retry") line("failed", "invoice.payment_failed", `Apple could not take ${formatMoney(cents, currency)}`);
  if (paid > 0 && after.status === "active" && after.last_transaction_id === tx.transactionId) line("paid", "invoice.paid", `Paid ${formatMoney(paid, currency)} through the App Store`, { amount: paid, when: bought });
  if (paid > 0 && tx.revocationDate) line("refunded", "charge.refunded", `Refunded ${formatMoney(paid, currency)} by Apple`, { amount: paid, when: date(tx.revocationDate) });
  return lines;
}
