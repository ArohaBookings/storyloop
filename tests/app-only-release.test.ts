import { person, setClock, startServer, uuid } from "./fixtures/app-server";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import test from "node:test";
import * as switches from "../lib/build-switches";

/**
 * The iPhone app's part of the server on the live website (30 December 2026), without the January website.
 * What the app needs of January's is here; what a visitor would see of it is not.
 */
const loaded = require.cache[require.resolve("../lib/build-switches")] as NodeModule;
const set = (over: Record<string, boolean>) => { loaded.exports = { ...switches, ...over }; };

test("CHILD_THREAD_ON, EDUCATOR_THANKS_ON and TEAM_KIT_ON off: the app is told there is nothing, and nothing breaks", async () => {
  setClock("2026-12-30T07:30:00Z");
  set({ CHILD_THREAD_ON: false, EDUCATOR_THANKS_ON: false, TEAM_KIT_ON: false });
  /* eslint-disable @typescript-eslint/no-require-imports */
  const thread = require("../app/api/child-thread/route") as typeof import("../app/api/child-thread/route");
  const after = require("../app/api/after-story/route") as typeof import("../app/api/after-story/route");
  const kit = require("../lib/team-kit") as typeof import("../lib/team-kit");
  /* eslint-enable */
  const PANIA = person(1, "Pania");
  const server = startServer({ people: [PANIA] });
  assert.equal((await server.as(PANIA).post("/api/child-thread", thread.POST, { childId: uuid(1, "c"), name: "Mia" })).status, 404);
  assert.equal(kit.teamKitOn(), false);
  const { status, body } = await server.as(PANIA).get("/api/after-story", after.GET);
  assert.deepEqual([status, body.thanks ?? null], [200, null]);
});

test("the writing day is kept for the phone's own reminder, and no yes to an email nobody sends yet", async () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { POST } = require("../app/api/writing-day/route") as typeof import("../app/api/writing-day/route");
  const PANIA = person(1, "Pania");
  const server = startServer({ people: [PANIA], tables: { educator_care: [] } });
  const { status } = await server.as(PANIA).post("/api/writing-day", POST, { day: "tue", hour: 9, zone: "Pacific/Auckland", email: true });
  assert.equal(status, 200);
  const source = readFileSync("app/api/writing-day/route.ts", "utf8");
  assert.match(source, /writing_email: false/);
});

test("no page of the January website is here", () => {
  for (const file of ["app/start-team/page.tsx", "app/check/sample/page.tsx", "app/reminders/page.tsx", "app/not-found.tsx", "lib/page-folds.ts", "components/app/room/RoomSort.tsx"]) assert.equal(existsSync(file), false, file);
  assert.doesNotMatch(readFileSync("next.config.ts", "utf8"), /foldRedirects/);
});
