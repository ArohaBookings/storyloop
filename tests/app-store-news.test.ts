import assert from "node:assert/strict";
import test from "node:test";
import { hasLapsed, moneyLines, readNews, supersedes, type AppStoreSubscription } from "../lib/app-store-plan";
import { GROWTH, PRO, STARTER, freeWeek, purchase, renewal } from "./fixtures/apple";

/** What one message from Apple says, and whether it is news (29 Dec 2026). */
const at = (date: string) => Date.parse(date);
const NOW = new Date("2026-12-29T00:42:00Z");
const news = (tx: Record<string, unknown> = purchase(), more: Partial<Parameters<typeof readNews>[0]> = {}) => readNews({ transaction: tx, now: NOW, ...more })!;
const told = (tx: Record<string, unknown>, status: number, signed: string, renew: Record<string, unknown> = {}) => news(tx, { status, signedAt: at(signed), renewal: renewal(renew) });
const kept = (from: ReturnType<typeof news>): AppStoreSubscription => ({ ...from.row, user_id: null, created_at: "2026-12-29T00:30:06Z", updated_at: "2026-12-29T00:30:06Z" });

test("a purchase from the phone: the plan, the month it covers, and who bought it", () => {
  const { row, account } = news();
  assert.equal(account, "7d3b1c52-1111-4000-8000-000000000001", "in small letters, as we keep it");
  assert.deepEqual(row, {
    original_transaction_id: "2000000001", product_id: "space.storyloop.app.educator.monthly", plan: "educator", status: "active", purchased_at: "2026-12-29T00:30:00.000Z", expires_at: "2027-01-29T00:30:00.000Z",
    grace_expires_at: null, auto_renew: true, next_product_id: null, environment: "Production", storefront: "NZL", currency: "NZD", price_milliunits: 21_000, last_transaction_id: "2000000001",
    // Only as new as the purchase itself: a notice sent any time after it knows more.
    last_signed_at: "2026-12-29T00:30:00.000Z",
  });
  assert.equal(news(freeWeek()).row.status, "trialing");
  assert.deepEqual([PRO, STARTER, GROWTH].map((productId) => news(purchase({ productId })).row.plan), ["educator_pro", "centre_starter", "centre_growth"]);
});

test("Apple's own state wins over what we would work out, and brings the renewal with it", () => {
  const states = { 1: "active", 2: "expired", 3: "retry", 4: "grace", 5: "revoked" } as const;
  for (const [status, name] of Object.entries(states)) assert.equal(told(purchase(), Number(status), "2026-12-29T00:31:00Z").row.status, name);
  const { row } = told(freeWeek(), 1, "2026-12-29T00:31:00Z", { autoRenewStatus: 0, autoRenewProductId: PRO, gracePeriodExpiresDate: at("2027-01-21T00:30:00Z") });
  assert.deepEqual([row.status, row.auto_renew, row.next_product_id, row.grace_expires_at, row.price_milliunits, row.last_signed_at], ["trialing", false, PRO, "2027-01-21T00:30:00.000Z", 21_000, "2026-12-29T00:31:00.000Z"], "a free week costs what comes after it");
});

test("what is not one of our four plans, or not theirs to use, is not news", () => {
  for (const other of [{ productId: "space.storyloop.app.other" }, { inAppOwnershipType: "FAMILY_SHARED" }, { inAppOwnershipType: "ASSIGNED" }, { isUpgraded: true }, { originalTransactionId: undefined }, { expiresDate: undefined }]) {
    assert.equal(readNews({ transaction: purchase(other), now: NOW }), null, JSON.stringify(other));
  }
});

test("an ended month and money given back are read from the purchase itself", () => {
  assert.equal(news(purchase({ purchaseDate: at("2026-11-01T00:00:00Z"), expiresDate: at("2026-12-01T00:00:00Z") })).row.status, "expired");
  const back = news(purchase({ revocationDate: at("2026-12-29T00:35:00Z") })).row;
  assert.deepEqual([back.status, back.last_signed_at], ["revoked", "2026-12-29T00:35:00.000Z"]);
});

test("a later month always counts, and an earlier one never does, whenever it was signed", () => {
  const january = kept(told(purchase({ transactionId: "2", purchaseDate: at("2027-01-29T00:30:00Z"), expiresDate: at("2027-02-28T00:30:00Z") }), 1, "2027-01-29T00:31:00Z"));
  assert.equal(supersedes(told(purchase(), 5, "2027-02-10T00:00:00Z"), january), false, "December's money given back in February does not end February");
  assert.equal(supersedes(news(purchase({ transactionId: "3", purchaseDate: at("2027-02-28T00:30:00Z"), expiresDate: at("2027-03-28T00:30:00Z") })), january), true);
});

test("about the same month, the later message counts, and the phone knows less than a notice", () => {
  const stopped = kept(told(purchase(), 1, "2026-12-30T00:00:00Z", { autoRenewStatus: 0 }));
  assert.equal(supersedes(told(purchase(), 1, "2026-12-29T12:00:00Z"), stopped), false, "a notice that comes late");
  assert.equal(supersedes(told(purchase(), 1, "2026-12-31T00:00:00Z"), stopped), true);
  assert.equal(supersedes(news(), stopped), false, "the phone sends the same purchase at every start, and must not undo a stop");
  const grace = kept(told(purchase(), 4, "2027-01-29T00:31:00Z"));
  assert.equal(supersedes(news(purchase(), { now: new Date("2027-01-30T00:00:00Z") }), grace), false, "nor end a plan Apple is keeping open");
  assert.equal(supersedes(news(purchase({ revocationDate: at("2026-12-31T00:00:00Z") })), stopped), true, "but money given back is news");
  assert.equal(supersedes(news(), kept(news())), false, "the same thing twice is not");
});

test("a purchase in the sandbox never touches a real one", () => {
  assert.equal(supersedes(news(purchase({ environment: "Sandbox", purchaseDate: at("2027-02-01T00:00:00Z") })), kept(news())), false);
});

test("a plan whose end nobody told us about is over a week later, or once Apple has stopped trying the card", () => {
  const row = (more: Partial<AppStoreSubscription>) => ({ ...kept(news()), ...more });
  const after = (days: number) => new Date(at("2027-01-29T00:30:00Z") + days * 86_400_000 + 1);
  assert.deepEqual([hasLapsed(row({}), after(6)), hasLapsed(row({}), after(7))], [false, true]);
  assert.equal(hasLapsed(row({ status: "grace", grace_expires_at: "2027-02-14T00:30:00Z" }), after(10)), false, "counted from the end of the days Apple gave");
  assert.deepEqual([hasLapsed(row({ status: "retry" }), after(60)), hasLapsed(row({ status: "retry" }), after(67))], [false, true], "it may still be paid, so a second plan is not sold beside it");
  assert.equal(hasLapsed(row({ status: "expired" }), after(400)), false, "it is over already");
});

const lines = (before: ReturnType<typeof news> | null, after: ReturnType<typeof news>, tx: Record<string, unknown> = purchase()) => moneyLines({ before: before && kept(before), after: after.row, transaction: tx, at: "2027-01-01T00:00:00.000Z" }).map(({ type, amount, summary }) => [type, amount, summary]);

test("the owner's money log, in the words the owner's pages already look for", () => {
  assert.deepEqual(lines(null, news(freeWeek()), freeWeek()), [["customer.subscription.created", 0, "Started an Educator free week in the App Store, ends Tuesday 5 January"]]);
  assert.deepEqual(lines(null, news()), [["customer.subscription.created", 2100, "Subscribed to Educator in the App Store"], ["invoice.paid", 2100, "Paid NZ$21.00 through the App Store"]]);
  const running = told(purchase(), 1, "2026-12-29T00:31:00Z");
  const stopped = told(purchase(), 1, "2026-12-30T00:00:00Z", { autoRenewStatus: 0 });
  assert.deepEqual(lines(running, stopped)[0], ["customer.subscription.updated", 2100, "Cancelled Educator in the App Store, keeps access until Friday 29 January"]);
  assert.deepEqual(lines(stopped, told(purchase(), 1, "2026-12-31T00:00:00Z"))[0], ["customer.subscription.updated", 2100, "Changed their mind and kept Educator in the App Store"]);
  assert.deepEqual(lines(running, told(purchase(), 4, "2027-01-29T00:31:00Z"))[0], ["invoice.payment_failed", 2100, "Apple could not take NZ$21.00"]);
  assert.deepEqual(lines(running, told(purchase(), 2, "2027-01-29T00:31:00Z"))[0], ["customer.subscription.deleted", 2100, "Educator in the App Store ended"]);
  const back = purchase({ revocationDate: at("2027-01-01T00:00:00Z") });
  assert.deepEqual(lines(running, told(back, 5, "2027-01-01T00:00:00Z"), back), [["customer.subscription.deleted", 2100, "Educator in the App Store ended"], ["charge.refunded", 2100, "Refunded NZ$21.00 by Apple"]]);
  const pro = purchase({ transactionId: "9", productId: PRO, price: 33_000, purchaseDate: at("2027-01-02T00:00:00Z") });
  assert.deepEqual(lines(running, told(pro, 1, "2027-01-02T00:01:00Z"), pro), [["customer.subscription.updated", 3300, "Changed plan from Educator to Educator Pro in the App Store"], ["invoice.paid", 3300, "Paid NZ$33.00 through the App Store"]]);
});

test("each line has one id for ever, so a message that comes twice is counted once, and a tester is never counted", () => {
  const ids = (before: ReturnType<typeof news> | null, after: ReturnType<typeof news>, tx = purchase()) => moneyLines({ before: before && kept(before), after: after.row, transaction: tx, at: "2027-01-01T00:00:00.000Z" }).map((line) => line.event_id);
  assert.deepEqual(ids(null, news()), ["apple:began:2000000001", "apple:paid:2000000001"]);
  assert.deepEqual(ids(null, news(purchase({ environment: "Sandbox" })), purchase({ environment: "Sandbox" })), []);
});
