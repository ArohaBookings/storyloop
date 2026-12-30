import { person, setClock, startServer, uuid } from "./fixtures/app-server";
import assert from "node:assert/strict";
import test from "node:test";
import * as switches from "../lib/build-switches";

/** WRITING_DAY_ON and LEADER_MONDAY_ON off: neither email goes to anybody, so the app does not offer a switch for one. In its own file: they are off for everything here. */
const loaded = require.cache[require.resolve("../lib/build-switches")] as NodeModule;
loaded.exports = { ...switches, WRITING_DAY_ON: false, LEADER_MONDAY_ON: false };

test("off: somebody who leads a team and has a writing day is shown the tips and nothing else", async () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { GET, PATCH } = require("../app/api/app/emails/route") as typeof import("../app/api/app/emails/route");
  setClock("2026-12-29T07:30:00Z");
  const PANIA = person(1, "Pania");
  const server = startServer({ people: [PANIA], tables: {
    educator_care: [{ user_id: PANIA.id, writing_day: "tue", writing_zone: "Pacific/Auckland", writing_email: true, writing_set_at: "2026-12-01T00:00:00Z" }],
    centre_members: [{ centre_id: uuid(1, "d"), user_id: PANIA.id, role: "owner", status: "active" }],
  } });
  const { status, body } = await server.as(PANIA).get("/api/app/emails", GET);
  assert.deepEqual([status, body.emails.map((one: { key: string }) => one.key)], [200, ["tips"]]);
  const off = await server.as(PANIA).patch("/api/app/emails", PATCH, { tips: false });
  assert.deepEqual(off.body.emails.map((one: { key: string; on: boolean }) => [one.key, one.on]), [["tips", false]]);
});
