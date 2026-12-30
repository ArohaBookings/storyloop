import { loggedBy, person, setClock, startServer, uuid, type Row } from "./fixtures/app-server";
import assert from "node:assert/strict";
import test from "node:test";
import * as switches from "../lib/build-switches";
import { MARKETING_PER_30_DAYS } from "../lib/email/brain";

// With the writing-day email and the Monday email on, whatever this release says; off is tests/app-emails-off.test.ts.
const loaded = require.cache[require.resolve("../lib/build-switches")] as NodeModule;
loaded.exports = { ...switches, WRITING_DAY_ON: true, LEADER_MONDAY_ON: true };
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { GET: read, PATCH: change } = require("../app/api/app/emails/route") as typeof import("../app/api/app/emails/route");

/** Which emails somebody gets, and which they have turned off (29 December 2026). Made-up people only. */
const NOW = "2026-12-29T07:30:00Z";
setClock(NOW);
const PANIA = person(1, "Pania");
const JOSH = person(2, "Josh");
const CENTRE = uuid(1, "d");
const profile = (who: typeof PANIA, over: Row = {}): Row => ({ id: who.id, email: who.email, full_name: who.name, ...over });
const tuesday = (who: typeof PANIA, over: Row = {}): Row => ({ user_id: who.id, writing_day: "tue", writing_hour: 9, writing_zone: "Pacific/Auckland", writing_email: true, writing_set_at: "2026-12-01T00:00:00Z", ...over });
const leads = (who: typeof PANIA, role: string): Row => ({ centre_id: CENTRE, user_id: who.id, role, status: "active" });
const off = (who: typeof PANIA, over: Row = {}): Row => ({ user_id: who.id, email: who.email, reason: "email_link", unsubscribed_at: "2026-12-10T00:00:00Z", ...over });
const world = (tables: Record<string, Row[]> = {}) => startServer({ people: [PANIA, JOSH], tables: { profiles: [profile(PANIA), profile(JOSH)], ...tables } });
type Server = ReturnType<typeof world>;
const get = async (server: Server, who = PANIA) => (await server.as(who).get("/api/app/emails", read)).body;
const patch = (server: Server, body: unknown, who = PANIA) => server.as(who).patch("/api/app/emails", change, body);
/** Which of them are on, by name. */
const on = (body: { emails: Array<{ key: string; on: boolean }> }) => Object.fromEntries(body.emails.map((one) => [one.key, one.on]));
const stops = (server: Server) => server.tables.email_unsubscribes;
const flag = (server: Server, who = PANIA) => server.tables.profiles.find((one) => one.id === who.id)?.marketing_unsubscribed_at;
const care = (server: Server, who = PANIA) => server.tables.educator_care.find((one) => one.user_id === who.id) as Row;

test("somebody who has never touched any of it: tips are on, and the writing day waits for a day", async () => {
  assert.deepEqual(await get(world()), {
    to: PANIA.email, stopped: null,
    emails: [
      { key: "tips", title: "Tips and offers", words: "How to get more from StoryLoop, and an offer now and then. Two a month at most.", on: true, needs: null },
      { key: "writing_day", title: "Your writing day", words: "A note on the morning you like to write. Pick your day first.", on: false, needs: "day" },
    ],
    always: "Receipts and sign-in codes always come.",
  });
  assert.equal(MARKETING_PER_30_DAYS, 2, "what the words say");
});

test("a day that was picked after an old stop is still theirs, also when nobody wrote down why it stopped", async () => {
  const server = world({ educator_care: [tuesday(PANIA, { writing_set_at: "2026-12-20T00:00:00Z" })], email_unsubscribes: [off(PANIA, { reason: null })] });
  assert.deepEqual(on(await get(server)), { tips: false, writing_day: true });
  assert.equal((await get(server)).stopped, null);
});

test("the writing day says which day, and only somebody who leads a team has the Monday one", async () => {
  const server = world({ educator_care: [tuesday(PANIA), tuesday(JOSH, { writing_email: false })], centre_members: [leads(PANIA, "owner"), leads(JOSH, "educator")] });
  const hers = await get(server);
  assert.deepEqual(hers.emails.slice(1), [
    { key: "writing_day", title: "Your writing day", words: "Tuesday mornings, the day you picked.", on: true, needs: null },
    { key: "monday", title: "Your team's week", words: "Monday mornings: what your team wrote, and what is waiting for you.", on: true, needs: null },
  ]);
  assert.deepEqual(on(await get(server, JOSH)), { tips: true, writing_day: false }, "an educator in the same team");
  server.tables.centre_members[1].role = "admin";
  assert.deepEqual(on(await get(server, JOSH)), { tips: true, writing_day: false, monday: true });
  server.tables.centre_members[1].status = "removed";
  assert.deepEqual(on(await get(server, JOSH)), { tips: true, writing_day: false }, "and not after they have left it");
});

test("tips off is off everywhere the website looks, and the writing day somebody asked for goes on", async () => {
  const server = world({ educator_care: [tuesday(PANIA)] });
  const { status, body } = await patch(server, { tips: false });
  assert.deepEqual([status, on(body)], [200, { tips: false, writing_day: true }]);
  assert.deepEqual(stops(server).map(({ user_id, email, reason, metadata, unsubscribed_at }) => [user_id, email, reason, metadata, unsubscribed_at]), [[PANIA.id, PANIA.email, "app", { source: "app" }, "2026-12-29T07:30:00.000000+00:00"]]);
  assert.equal(flag(server), "2026-12-29T07:30:00.000000+00:00");
  // The writing day is sent unless they stopped our emails after they asked for it (lib/email/asked-for.ts).
  assert.equal(Date.parse(String(care(server).writing_set_at)) >= Date.parse(String(stops(server)[0].unsubscribed_at)), true);
  assert.deepEqual(await get(server), body, "and it says the same when it is asked again");
});

test("a leader reads that the Monday one stops with the tips, and it comes back with them", async () => {
  const server = world({ centre_members: [leads(PANIA, "owner")] });
  const { body } = await patch(server, { tips: false });
  assert.deepEqual(body.emails[2], { key: "monday", title: "Your team's week", words: "Comes back when tips and offers are on.", on: false, needs: "tips" });
  const refused = await patch(server, { monday: true });
  assert.deepEqual([refused.status, refused.body], [409, { error: "This one only comes while tips and offers are on.", code: "needs_tips" }]);
  assert.deepEqual(on((await patch(server, { tips: true })).body), { tips: true, writing_day: false, monday: true });
  assert.deepEqual([stops(server).length, flag(server)], [0, null]);
  assert.deepEqual(on((await patch(server, { monday: false })).body), { tips: true, writing_day: false, monday: false });
  assert.deepEqual(on((await patch(server, { tips: false })).body), { tips: false, writing_day: false, monday: false });
  assert.deepEqual(on((await patch(server, { tips: true })).body), { tips: true, writing_day: false, monday: false }, "one they turned off themselves stays off");
  assert.deepEqual(on((await patch(server, { tips: true, monday: true })).body), { tips: true, writing_day: false, monday: true });
});

test("somebody who pressed the link under one of our emails sees that everything stopped, and can have only their writing day back", async () => {
  const server = world({ profiles: [profile(PANIA, { marketing_unsubscribed_at: "2026-12-10T00:00:00Z" }), profile(JOSH)], educator_care: [tuesday(PANIA, { writing_unanswered: 4, writing_rested_at: "2026-12-08T00:00:00Z" })], email_unsubscribes: [off(PANIA)] });
  assert.deepEqual(on(await get(server)), { tips: false, writing_day: false });
  assert.deepEqual(on((await patch(server, { writing_day: true })).body), { tips: false, writing_day: true });
  assert.deepEqual([care(server).writing_email, care(server).writing_unanswered, care(server).writing_rested_at, care(server).writing_day], [true, 0, null, "tue"]);
  assert.equal(stops(server).length, 1, "tips stay stopped");
  assert.deepEqual(on((await patch(server, { writing_day: false })).body), { tips: false, writing_day: false });
  assert.deepEqual([care(server).writing_email, care(server).writing_day], [false, "tue"], "the day itself is still theirs, for the phone's own reminder");
});

test("both at once: tips off and the writing day off is what it says", async () => {
  const server = world({ educator_care: [tuesday(PANIA)] });
  assert.deepEqual(on((await patch(server, { tips: false, writing_day: false })).body), { tips: false, writing_day: false });
  assert.equal(care(server).writing_email, false);
});

test("an address that sends our emails back, or called one spam, is told so and nothing can be turned on from the phone", async () => {
  for (const [reason, words] of [["bounced", /came back/], ["complained", /marked as spam/], ["leader_stop", /asked us to stop/]] as const) {
    const server = world({ educator_care: [tuesday(PANIA, { writing_set_at: "2026-12-20T00:00:00Z" })], centre_members: [leads(PANIA, "owner")], email_unsubscribes: [off(PANIA, { reason })] });
    const body = await get(server);
    assert.deepEqual(on(body), { tips: false, writing_day: false, monday: false });
    assert.match(body.stopped, words);
    assert.match(body.stopped, /ariacareapp@gmail\.com/);
    for (const wish of [{ tips: true }, { writing_day: true }, { monday: true }]) {
      const refused = await patch(server, wish);
      assert.deepEqual([refused.status, refused.body], [409, { error: body.stopped, code: "address_stopped" }]);
    }
    assert.deepEqual((await patch(server, { tips: false })).status, 200);
    assert.deepEqual(stops(server).map((one) => one.reason), [reason], "and why it stopped is still known");
  }
});

test("a wish that cannot be met is refused, and nothing is changed by half", async () => {
  const server = world({ educator_care: [tuesday(JOSH)] });
  const say = async (body: unknown) => { const { status, body: said } = await patch(server, body); return [status, said.code, said.error]; };
  assert.deepEqual(await say({ tips: false, writing_day: true }), [409, "no_day", "Pick your writing day first."]);
  assert.deepEqual(await say({ tips: false, monday: false }), [403, "leader_only", "This one is for whoever leads a team."]);
  for (const body of [null, {}, [], { tips: "no" }, { tips: null }, { receipts: false }, { tips: false, receipts: false }, { writing_day: "tue" }]) assert.deepEqual((await say(body)).slice(0, 2), [400, "invalid"], JSON.stringify(body));
  assert.deepEqual([stops(server).length, flag(server), server.tables.educator_care.length], [0, null, 1]);
  assert.deepEqual(on(await get(server)), { tips: true, writing_day: false });
});

test("only their own: somebody else's address, day and team are never read or changed", async () => {
  const server = world({ educator_care: [tuesday(JOSH)], centre_members: [leads(JOSH, "owner")], email_unsubscribes: [off(JOSH)] });
  assert.deepEqual(on(await get(server)), { tips: true, writing_day: false });
  await patch(server, { tips: false });
  await patch(server, { tips: true });
  assert.deepEqual(stops(server).map((one) => one.email), [JOSH.email]);
  assert.equal(care(server, JOSH).writing_set_at, "2026-12-01T00:00:00.000000+00:00");
});

test("an address somebody wrote on their own profile is not theirs: it is the one they sign in with, and only that", async () => {
  for (const [stopped, tips] of [[[], false], [[off(JOSH)], true]] as const) {
    const server = world({ profiles: [profile(PANIA, { email: JOSH.email }), profile(JOSH)], email_unsubscribes: [...stopped] });
    assert.deepEqual([(await get(server)).to, on(await get(server)).tips], [PANIA.email, true], "and it is not said whether Josh stopped his");
    assert.equal((await patch(server, { tips })).status, 200);
    assert.deepEqual(stops(server).filter((one) => one.email === JOSH.email).length, stopped.length, "Josh's own choice is as he left it");
    assert.equal(flag(server, JOSH), null);
  }
});

test("an address is one address, whatever its capitals", async () => {
  const loud = { ...PANIA, email: " Pania@Example.TEST " };
  const server = startServer({ people: [loud], tables: { profiles: [profile(PANIA)], email_unsubscribes: [off(PANIA)] } });
  const body = await get(server);
  assert.deepEqual([body.to, on(body)], [PANIA.email, { tips: false, writing_day: false }]);
  assert.deepEqual(on((await patch(server, { tips: true })).body), { tips: true, writing_day: false });
});

test("pressed twice at once it is off once", async () => {
  const server = world();
  const answers = await Promise.all([patch(server, { tips: false }), patch(server, { tips: false })]);
  assert.deepEqual(answers.map((one) => [one.status, on(one.body)]), Array(2).fill([200, { tips: false, writing_day: false }]));
  assert.equal(stops(server).length, 1);
});

test("signed out, and when something cannot be read or saved, it says so and never that all is well", async () => {
  const server = world({ educator_care: [tuesday(PANIA)] });
  assert.deepEqual((await server.signedOut.get("/api/app/emails", read)).body.code, "signed_out");
  assert.deepEqual((await server.signedOut.patch("/api/app/emails", change, { tips: false })).status, 401);
  const { log } = await loggedBy(async () => {
    for (const table of ["educator_care", "email_unsubscribes", "centre_members"]) {
      server.fail(table);
      const { status, body } = await server.as(PANIA).get("/api/app/emails", read);
      assert.deepEqual([status, body.code], [500, "failed"], table);
      server.mend();
    }
    server.fail("email_unsubscribes", (ask) => ask.method === "POST");
    assert.deepEqual((await patch(server, { tips: false })).status, 500);
    server.mend();
  });
  assert.deepEqual(on(await get(server)), { tips: true, writing_day: true }, "it did not save, and it says so");
  assert.doesNotMatch(log, /example\.test|Pania/);
});

test("before the writing day is in the database there are only the tips", async () => {
  const server = world({ centre_members: [leads(PANIA, "owner")] });
  server.without("educator_care");
  assert.deepEqual(on(await get(server)), { tips: true });
  assert.deepEqual(on((await patch(server, { tips: false })).body), { tips: false });
  const { status, body } = await patch(server, { writing_day: true });
  assert.deepEqual([status, body.code], [409, "no_day"]);
});

test("a finger that never stops is asked to wait", async () => {
  const server = world();
  let last = 200;
  for (let i = 0; i < 80 && last === 200; i += 1) last = (await patch(server, { tips: i % 2 === 0 })).status;
  assert.equal(last, 429);
});
