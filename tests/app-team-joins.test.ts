import assert from "node:assert/strict";
import test from "node:test";
import { NextRequest } from "next/server";
import { POST as signup } from "../app/api/auth/signup/route";
import { MemorySupabase } from "./fixtures/memory-supabase";

/**
 * A leader with a centre plan invites the team, and in the staff room they all open the app (30 December 2026). On the live site
 * every phone on that wifi comes from one address, and the website lets eight join from one address in an hour: the ninth was
 * told to come back later. The largest team is 25.
 */
for (const name of ["error", "warn"] as const) console[name] = () => {};

/** How far each of these gets. Nothing is filled in, so whoever is let in at the door is asked for a name. */
async function knock(times: number, from: string, app: boolean): Promise<number[]> {
  const all: number[] = [];
  for (let n = 0; n < times; n++) all.push((await signup(new NextRequest("https://storyloop.space/api/auth/signup", { method: "POST", headers: { "x-forwarded-for": from, ...(app ? { "x-storyloop-app": "ios" } : {}) }, body: "{}" }))).status);
  return all;
}
const letIn = (all: number[]) => all.filter((status) => status === 400).length;

test("a whole team can join in the app from one wifi, and a machine that goes on and on cannot", async () => {
  void new MemorySupabase();
  const all = await knock(30, "203.0.113.7", true);
  assert.deepEqual([letIn(all), all.slice(25)], [25, [429, 429, 429, 429, 429]]);
});

test("the website's eight an hour is as it was, and neither count uses up the other", async () => {
  void new MemorySupabase();
  assert.equal(letIn(await knock(12, "203.0.113.7", false)), 8);
  assert.equal(letIn(await knock(12, "203.0.113.7", true)), 12);
  assert.equal(letIn(await knock(3, "203.0.113.8", false)), 3, "next door has a count of its own");
});
