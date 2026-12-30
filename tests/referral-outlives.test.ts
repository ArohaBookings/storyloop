import assert from "node:assert/strict";
import test from "node:test";
import { countEarnedReferrals } from "../lib/referrals";
import { REWA, TUI } from "./fixtures/app-person";
import { MemorySupabase } from "./fixtures/memory-supabase";

// 29 Dec 2026: a colleague who deletes their account leaves the inviter's earned month behind (20261229_app_people.sql).

test("an earned month whose colleague has gone is still counted, and does not shrink anybody else's", async () => {
  new MemorySupabase({ tables: {
    referrals: [
      { id: "r1", referrer_id: REWA, referred_user_id: null, status: "earned" },
      { id: "r2", referrer_id: REWA, referred_user_id: TUI, status: "earned" },
    ],
    profiles: [{ id: TUI, plan: "centre_starter" }],
  } });
  const asked: string[] = [];
  const answer = globalThis.fetch;
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    asked.push(decodeURIComponent(String(input instanceof Request ? input.url : input)));
    return answer(input, init);
  }) as typeof fetch;
  assert.deepEqual(await countEarnedReferrals(REWA), { referrals: 2, months: 4 }, "one for the colleague who left, three for the centre");
  assert.ok(!asked.some((url) => /in\.\(.*null/.test(url)), "the database refuses a question about nobody, and would lose the centre's three months with it");
});
