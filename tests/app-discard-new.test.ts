import assert from "node:assert/strict";
import test from "node:test";
import type { User } from "@supabase/supabase-js";
import { discardNew } from "../lib/app/discard-new";
import { CENTRE, MOANA, REWA, signedInAs, told, user } from "./fixtures/app-person";
import { MemorySupabase, type Row } from "./fixtures/memory-supabase";

/**
 * "No, I already have one" (29 Dec 2026). Apple or Google has just made an empty account for somebody who has a real
 * one. It is thrown away so the sign in can be joined to the real one, and anything that has been used never is.
 */
const NOW = new Date("2026-12-29T00:42:00.000Z");
const KEPT = { status: 409, body: { error: "This account has already been used, so we kept it.", code: "not_empty" } };

const fresh = (more: Partial<User> = {}, ways: Array<"email" | "google" | "apple"> = ["apple"]) => {
  const made = user(REWA, "k4t9w2zq8m@privaterelay.appleid.com", ways, { created_at: "2026-12-29T00:40:00.000Z", ...more });
  if (!more.app_metadata) delete made.app_metadata.storyloop_onboarded_at;
  return made;
};
const world = ({ person = fresh(), profile = {} as Row, tables = {} as Record<string, Row[]> } = {}) =>
  new MemorySupabase({ users: [person, user(MOANA, "moana@example.nz")], tables: { profiles: [{ id: REWA, email: person.email, plan: "free", subscription_status: "free", ...profile }], ...tables } });
const discard = async (db: MemorySupabase, id: string | null = REWA) => told(await discardNew({ person: signedInAs(db, id), now: () => NOW }));

test("an empty account made a moment ago by Apple or Google is thrown away", async () => {
  for (const way of ["apple", "google"] as const) {
    const db = world({ person: fresh({}, [way]) });
    assert.deepEqual(await discard(db), { status: 200, body: { discarded: true } });
    assert.deepEqual([...db.users.keys()], [MOANA]);
  }
});

test("one that has been set up, used, paid for or is not new is always kept", async () => {
  const mine = [{ id: "x1", user_id: REWA }];
  const kept: Array<[string, Parameters<typeof world>[0]]> = [
    ["set up", { person: fresh({ app_metadata: { storyloop_onboarded_at: "2026-12-29T00:41:00.000Z" } }) }],
    ["an hour old", { person: fresh({ created_at: "2026-12-28T23:41:59.000Z" }) }],
    ["has a password", { person: fresh({}, ["email", "apple"]) }],
    ["a story", { tables: { stories: mine } }],
    ["a child", { tables: { child_profiles: mine } }],
    ["a moment", { tables: { daily_captures: mine } }],
    ["a centre", { tables: { centre_members: [{ centre_id: CENTRE, user_id: REWA, role: "educator", status: "removed" }] } }],
    ["has opened a payment page", { profile: { stripe_customer_id: "cus_1" } }],
    ["a plan", { profile: { plan: "educator" } }],
    ["an App Store plan, even one that ended", { tables: { app_store_subscriptions: [{ original_transaction_id: "9", user_id: REWA, plan: "educator", status: "expired" }] } }],
  ];
  for (const [why, seed] of kept) {
    const db = world(seed);
    assert.deepEqual(await discard(db), KEPT, why);
    assert.ok(db.users.has(REWA), why);
  }
});

test("somebody else's work is not theirs", async () => {
  assert.equal((await discard(world({ tables: { stories: [{ id: "x1", user_id: MOANA }] } }))).status, 200);
});

test("when we cannot tell whether it is empty, it is kept", async () => {
  for (const table of ["stories", "child_profiles", "daily_captures", "centre_members", "app_store_subscriptions"]) {
    const db = world();
    db.broken.add(table);
    assert.deepEqual(await discard(db), { status: 500, body: { error: "Something went wrong. Try again in a minute.", code: "failed" } }, table);
    assert.ok(db.users.has(REWA), table);
  }
});

test("it needs a sign in, and works five times an hour at most", async () => {
  assert.equal((await discard(world(), null)).status, 401);
  const db = world({ tables: { stories: [{ id: "x1", user_id: REWA }] } });
  for (let n = 0; n < 5; n += 1) assert.equal((await discard(db)).status, 409);
  assert.deepEqual(await discard(db), { status: 429, body: { error: "Too many tries. Wait an hour and try again.", code: "too_many" } });
});
