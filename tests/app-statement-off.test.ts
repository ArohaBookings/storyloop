import { person, setClock, startServer } from "./fixtures/app-server";
import assert from "node:assert/strict";
import test from "node:test";
import * as switches from "../lib/build-switches";

/** ONE_FREE_STATEMENT_ON off: the month's count is not in use, so the app is told of none. In its own file: the switch is off for everything here. */
const loaded = require.cache[require.resolve("../lib/build-switches")] as NodeModule;
loaded.exports = { ...switches, ONE_FREE_STATEMENT_ON: false };

test("off: no count is read and none is said, on a free account or in a free week", async () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { GET } = require("../app/api/app/statement/route") as typeof import("../app/api/app/statement/route");
  setClock("2026-12-29T00:42:00Z");
  const PANIA = person(1, "Pania");
  for (const profile of [{}, { plan: "educator", subscription_status: "trialing", stripe_subscription_id: "sub_made_up", trial_ends_at: "2027-01-02T00:00:00Z" }]) {
    const server = startServer({ people: [PANIA], tables: { profiles: [{ id: PANIA.id, ...profile }] } });
    const counted: string[] = [];
    server.waits.push((ask) => { if ("rpc" in ask) counted.push(ask.rpc); });
    const { status, body } = await server.as(PANIA).get("/api/app/statement", GET);
    assert.deepEqual([status, body.free, body.kinds.length, counted], [200, null, 2, []]);
  }
});
