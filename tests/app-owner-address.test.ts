import "./fixtures/admin-email";
import assert from "node:assert/strict";
import test from "node:test";
import { NextRequest } from "next/server";
import { POST as signup } from "../app/api/auth/signup/route";
import { deleteAccount } from "../lib/app/delete-account";
import { discardNew } from "../lib/app/discard-new";
import { issuePass, solvePass } from "../lib/auth/human-pass";
import { ask, signedInAs, told, user } from "./fixtures/app-person";
import { MemoryStripe } from "./fixtures/memory-stripe";
import { MemorySupabase } from "./fixtures/memory-supabase";

/**
 * Whoever has the owner's address has the owner's page (30 December 2026). So nobody can take it by signing up with a
 * password, which asks for no proof, and the account that holds it cannot be thrown away from the app.
 */
for (const name of ["error", "warn"] as const) console[name] = () => {};
const NOW = new Date("2026-12-30T00:42:00.000Z");
const LEO = "7d3b1c52-0000-4000-8000-000000000000";
const NOT_FROM_HERE = { status: 409, body: { error: "This is the owner's account. It cannot be deleted from here.", code: "owner_account" } };

async function join(db: MemorySupabase, email: string) {
  const { pass: humanPass } = issuePass();
  const response = await signup(new NextRequest("https://storyloop.space/api/auth/signup", { method: "POST", body: JSON.stringify({ name: "Rewa", email, password: "a-long-made-up-one", humanPass, humanProof: solvePass(humanPass) }) }));
  return { status: response.status, body: await response.json(), made: db.log.some((line) => /^auth (create|post)/i.test(line)) || [...db.users.values()].some((one) => String(one.email).toLowerCase() === email.trim().toLowerCase()) };
}

test("the owner's address cannot be signed up with, and the answer is the one for any address that is taken", async () => {
  for (const email of ["leo@example.nz", " LEO@Example.nz "]) {
    const { status, body, made } = await join(new MemorySupabase(), email);
    assert.deepEqual([status, body, made], [409, { error: "That email already has an account. Sign in instead.", code: "email_exists" }, false]);
  }
  assert.notEqual((await join(new MemorySupabase(), "rewa@example.nz")).status, 409, "anybody else still can");
});

const world = (email: string) => new MemorySupabase({
  users: [user(LEO, email, ["apple"], { created_at: "2026-12-30T00:40:00.000Z", app_metadata: {} })],
  tables: { profiles: [{ id: LEO, email, full_name: "Leo Example", plan: "free", subscription_status: "free", is_active: true }] },
});
const remove = async (db: MemorySupabase) => told(await deleteAccount(ask("DELETE", "/api/app/account", { confirm: "delete my account" }), { person: signedInAs(db, LEO), now: () => NOW, stripe: () => new MemoryStripe([], [], [], db.log).client, revokeApple: async () => true }));
const discard = async (db: MemorySupabase) => told(await discardNew({ person: signedInAs(db, LEO), now: () => NOW }));

test("the owner's account cannot be deleted or thrown away from the app, and nothing of it is touched", async () => {
  for (const go of [remove, discard]) {
    const db = world("Leo@example.nz");
    assert.deepEqual(await go(db), NOT_FROM_HERE);
    assert.deepEqual([[...db.users.keys()], db.log.filter((line) => !/^rpc consume/.test(line))], [[LEO], []]);
  }
  const other = world("leo@example.nz.evil.test");
  assert.equal((await discard(other)).status, 200, "an address that only looks like it is anybody's");
});
