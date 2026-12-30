import type Stripe from "stripe";
import { readPlan } from "@/lib/app/account";
import { answer, failed, refuse } from "@/lib/app/answers";
import { AppleUnsure, liveAppleReader, type AppleReader } from "@/lib/app/apple-signed";
import { appPerson } from "@/lib/app/guard";
import { jsonBody } from "@/lib/app/json-body";
import { readNews } from "@/lib/app-store-plan";
import { takeAppleNews } from "@/lib/app-store-plan-writer";
import { consumeRateLimit } from "@/lib/rate-limit";
import { createStripe } from "@/lib/stripe-client";
import { createAdminSupabase } from "@/lib/supabase/admin";

/**
 * Paying through Apple (29 Dec 2026). The phone never says that somebody has
 * paid: it hands over what Apple signed, and Apple also tells us itself. Both end
 * in lib/app-store-plan-writer.ts. A signed purchase is never written to a log.
 */
export type StoreDeps = { person: typeof appPerson; now: () => Date; apple: () => AppleReader; stripe: () => Stripe };
const LIVE: StoreDeps = { person: appPerson, now: () => new Date(), apple: liveAppleReader, stripe: () => createStripe() };

const AT_ONCE = 10;
/** Far longer than anything Apple sends. */
const LONGEST = 100_000;

/**
 * POST /api/app/store/transactions: after buying, on Restore, and for every
 * purchase not finished yet at each start. The app may tell Apple "finished" on
 * 200 and 409 only; after anything else StoreKit offers the purchase again.
 */
export async function postTransactions(request: Request, { person: who, now, apple, stripe }: StoreDeps = LIVE): Promise<Response> {
  const person = await who();
  if (person instanceof Response) return person;
  const { user } = person;
  const notVerified = () => refuse(400, "not_verified", "We could not check that purchase with Apple. Try Restore in a minute.");
  const signed: unknown = (await jsonBody(request))?.signedTransactions;
  if (!Array.isArray(signed) || !signed.length || signed.length > AT_ONCE || !signed.every((one) => typeof one === "string" && one && one.length < LONGEST)) return notVerified();
  if (!(await consumeRateLimit({ scope: "app-store-transactions", key: user.id, limit: 60, windowSeconds: 600 }))) return refuse(429, "too_many", "Too many tries. Wait a minute and try again.");

  let purchases;
  try {
    const reader = apple();
    // All of them first: one that is not real stops the list before anything is opened.
    purchases = await Promise.all((signed as string[]).map((one) => reader.transaction(one)));
  } catch (error) {
    if (!(error instanceof AppleUnsure)) return notVerified();
    console.error("App Store: a purchase could not be checked:", error.message);
    return refuse(503, "apple_unreachable", "Apple is not answering just now. Your purchase is safe. We will try again.");
  }

  try {
    const admin = createAdminSupabase();
    let applied = 0;
    let others = 0;
    for (const transaction of purchases) {
      const news = readNews({ transaction, now: now() });
      if (!news) continue;
      const { owner, live, full } = await takeAppleNews(admin, stripe, { news, transaction, asker: user.id, at: now().toISOString(), now: now() });
      // Nothing was opened, so the phone may not tell Apple "finished": it is offered again tomorrow. Apple's test shop only.
      if (full) return refuse(503, "test_shop_full", "The test shop is full for today. Try again tomorrow.");
      if (owner !== user.id) others += 1;
      else if (live) applied += 1;
    }
    if (others && !applied) return refuse(409, "other_account", "You bought this with a different StoryLoop account. Sign out, then sign in the way you did when you bought it.");
    return answer({ plan: await readPlan(user, stripe), applied });
  } catch (error) {
    console.error("App Store: a purchase was not applied:", error);
    return failed();
  }
}

/**
 * POST /api/app/store/notifications: Apple calls this, for the real shop and the
 * sandbox. Nobody signs in; the signature is the proof. Anything handled, seen
 * before or not ours is a 200; anything else and Apple sends it again, for six
 * days. What to do is read from Apple's own state and never from the name of the
 * notice, which is only written down.
 */
export async function postNotification(request: Request, { now, apple, stripe }: Omit<StoreDeps, "person"> = LIVE): Promise<Response> {
  const payload: unknown = (await jsonBody(request))?.signedPayload;
  const received = () => answer({ received: true });
  const notApple = () => refuse(400, "not_verified", "That was not signed by Apple.");
  if (typeof payload !== "string" || !payload || payload.length >= LONGEST) return notApple();

  let notice, transaction, renewal;
  try {
    const reader = apple();
    notice = await reader.notice(payload);
    transaction = notice.data?.signedTransactionInfo ? await reader.transaction(notice.data.signedTransactionInfo) : null;
    renewal = notice.data?.signedRenewalInfo ? await reader.renewal(notice.data.signedRenewalInfo) : null;
  } catch (error) {
    if (!(error instanceof AppleUnsure)) return notApple();
    console.error("App Store: a notice could not be checked:", error.message);
    return failed();
  }

  const admin = createAdminSupabase();
  const events = () => admin.from("app_store_events");
  const uuid = notice.notificationUUID;
  if (!uuid) return received();
  try {
    const { data: seen, error } = await events().select("processed_at").eq("notification_uuid", uuid).maybeSingle();
    if (error) throw new Error(error.message);
    if (seen?.processed_at) return received();
    const signedAt = new Date(notice.signedDate ?? now()).toISOString();
    const { error: unwritten } = await events().upsert(
      { notification_uuid: uuid, original_transaction_id: transaction?.originalTransactionId ?? null, type: notice.notificationType ?? "unknown", subtype: notice.subtype ?? null, environment: notice.data?.environment ?? null, signed_at: signedAt },
      { onConflict: "notification_uuid" },
    );
    if (unwritten) throw new Error(unwritten.message);

    const news = transaction && readNews({ transaction, renewal, status: notice.data?.status, signedAt: Date.parse(signedAt), now: now() });
    if (news) await takeAppleNews(admin, stripe, { news, transaction: transaction!, asker: null, at: signedAt, now: now() });
    await events().update({ processed_at: now().toISOString(), error: null }).eq("notification_uuid", uuid);
    return received();
  } catch (error) {
    console.error("App Store: a notice was not handled:", error);
    await events().update({ error: (error instanceof Error ? error.message : "unknown").slice(0, 300) }).eq("notification_uuid", uuid);
    return failed();
  }
}
