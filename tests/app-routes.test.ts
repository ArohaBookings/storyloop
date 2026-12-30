import assert from "node:assert/strict";
import test from "node:test";
import { call } from "./fixtures/request-scope";
import { REWA, user } from "./fixtures/app-person";
import { MemorySupabase, type Row } from "./fixtures/memory-supabase";

/**
 * The real route files, asked as Next asks them, by somebody with the app's own token (29 Dec 2026): the way in, who
 * is let through, and that nobody who pays Apple can be sold a second plan by the website.
 */
const appStore = { original_transaction_id: "9", user_id: REWA, product_id: "p", plan: "educator", status: "active", expires_at: "2027-01-14T03:00:00.000Z", auto_renew: true, environment: "Production", currency: "NZD", last_signed_at: "2026-12-14T03:00:00.000Z" };
function world(profile: Row = {}, tables: Record<string, Row[]> = {}) {
  process.env.STRIPE_SECRET_KEY = "sk_test_not_a_key";
  const db = new MemorySupabase({ users: [user(REWA, "rewa@example.nz")], tables: { profiles: [{ id: REWA, email: "rewa@example.nz", full_name: "Rewa", plan: "free", subscription_status: "free", is_active: true, ...profile }], ...tables } });
  return { db, token: db.signIn(REWA) };
}
const route = (path: string) => import(`../app/api/${path}/route`) as Promise<Record<string, unknown>>;

/** Every route that needs a sign in, and whether somebody whose account is closed may still use it. */
const SIGNED_IN: Array<[string, string, boolean, unknown?]> = [
  ["GET", "app/account", true], ["PATCH", "app/account", false, { name: "Rewa" }], ["DELETE", "app/account", true, {}], ["GET", "app/account/delete", true], ["PUT", "app/story-settings", false, { defaultFramework: "AU" }],
  ["POST", "app/auth/discard-new", true], ["POST", "app/web-link", false, { to: "/centre" }], ["GET", "app/team", false], ["POST", "app/store/transactions", false, { signedTransactions: ["x"] }],
];

test("without a sign in, or with one that has run out, every one of them says so in the same words", async () => {
  world();
  for (const [method, path] of SIGNED_IN) {
    for (const token of [undefined, "not.a.session"]) {
      const { status, body, headers } = await call((await route(path))[method], method, `/api/${path}`, { token });
      assert.deepEqual([status, body, headers.get("cache-control")], [401, { error: "Please sign in again.", code: "signed_out" }, "private, no-store"], `${method} ${path}`);
    }
  }
});

test("a closed account is turned away, except from reading about itself and leaving", async () => {
  for (const [method, path, open, body] of SIGNED_IN) {
    const { token } = world({ is_active: false });
    const { status, body: told } = await call((await route(path))[method], method, `/api/${path}`, { token, body });
    if (open) assert.notEqual(status, 403, `${method} ${path}`);
    else assert.deepEqual([status, told?.code], [403, "account_off"], `${method} ${path}`);
  }
});

test("the person is the token's, whoever the request says it is about", async () => {
  const { token } = world();
  const { status, body } = await call((await route("app/account")).GET, "GET", "/api/app/account?user_id=somebody-else", { token });
  assert.deepEqual([status, body?.user.id, body?.user.email], [200, REWA, "rewa@example.nz"]);
});

test("the website never sells a second plan to somebody who pays Apple, by any of its four ways", async () => {
  const paying = { plan: "educator", subscription_status: "active", plan_source: "apple" };
  const sell = async (path: string, method: string, body: unknown, query = "") => {
    const { token } = world(paying, { app_store_subscriptions: [appStore] });
    return call((await route(path))[method], method, `/api/${path}${query}`, { token, body });
  };
  // Stripe is not in this world (tests/fixtures/memory-supabase.ts), so reaching for it would be an error and not one of these answers.
  const checkout = await sell("stripe/checkout", "POST", { plan: "educator_pro", currency: "NZD" });
  assert.deepEqual([checkout.status, checkout.body?.reason], [409, "already_subscribed"]);
  assert.match(checkout.body?.error, /App Store.*Settings on your iPhone/);
  const centre = await sell("centres/start-free", "POST", { plan: "centre_starter" });
  assert.deepEqual([centre.status, centre.body?.code], [409, "app_store_plan"]);
  const change = await sell("stripe/change-plan", "POST", { plan: "educator_pro" });
  assert.deepEqual([change.status >= 400, change.body?.reason], [true, "app_store_plan"]);
  const wall = await sell("stripe/start-today", "GET", undefined);
  assert.deepEqual([wall.body?.eligible, /App Store/.test(wall.body?.note)], [false, true], "the wall says where to change it, and has nothing to press");
  const today = await sell("stripe/start-today", "POST", {});
  assert.deepEqual([today.status, today.body?.code], [409, "not_eligible"]);
});

test("everybody else is still sold to: the same checkout goes on to Stripe", async () => {
  const { token } = world({}, { app_store_subscriptions: [{ ...appStore, status: "expired" }] });
  const { status, body } = await call((await route("stripe/checkout")).POST, "POST", "/api/stripe/checkout", { token, body: { plan: "educator", currency: "NZD" } });
  assert.notEqual(status, 409);
  assert.notEqual(body?.reason, "already_subscribed");
});
