import { person, setClock, startServer, uuid, type Person, type Row } from "./fixtures/app-server";
import assert from "node:assert/strict";
import test from "node:test";
import { PATCH as roleRoute } from "../app/api/app/centre/members/route";
import { POST as accept } from "../app/api/centres/invites/accept/route";
import { POST as invite } from "../app/api/centres/invites/route";
import { POST as leave } from "../app/api/centres/leave/route";
import { DELETE as takeOff } from "../app/api/centres/members/route";

/** Somebody who is taken off a team, or leads it no longer, has no way back in by an invitation of their own (30 December 2026). Made-up people only. */
setClock("2026-12-30T00:42:00Z");
for (const name of ["error", "warn"] as const) console[name] = () => {};
const [OWNER, LEADER, OTHER, SECOND] = [person(1, "Marama Owner"), person(2, "Hoani Leader"), person(3, "Pania Leader"), person(4, "Second Address")];
const [OURS, THEIRS] = [uuid(1, "9"), uuid(2, "9")];
const member = (who: Person, role: string): Row => ({ centre_id: OURS, user_id: who.id, role });
const open = (token: string, by: Person, over: Row = {}): Row => ({ centre_id: OURS, email: `${token}@example.test`, role: "admin", token, invited_by: by.id, expires_at: "2027-01-10T00:00:00Z", ...over });
const team = () => startServer({
  people: [OWNER, LEADER, OTHER, SECOND],
  tables: {
    profiles: [{ id: OWNER.id, email: OWNER.email, plan: "centre_starter", subscription_status: "active", stripe_subscription_id: "sub_1" }, ...[LEADER, OTHER, SECOND].map((who) => ({ id: who.id, email: who.email }))],
    centres: [{ id: OURS, name: "Rimu Street", created_by: OWNER.id }, { id: THEIRS, name: "Next Door", created_by: null }],
    centre_members: [member(OWNER, "owner"), member(LEADER, "admin"), member(OTHER, "admin")],
    centre_invites: [open("theirs", LEADER), open("used", LEADER, { accepted_at: "2026-12-20T00:00:00Z" }), open("others", OTHER), open("owners", OWNER), open("next-door", LEADER, { centre_id: THEIRS })],
  },
});
type Team = ReturnType<typeof team>;
const stillOpen = (server: Team) => server.tables.centre_invites.filter((one) => !one.accepted_at && !one.revoked_at).map((one) => one.token);
const comeBack = async (server: Team) => (await server.as(SECOND).post("/api/centres/invites/accept", accept, { token: "theirs" })).status;

test("an open invitation lets its holder in, which is what has to stop", async () => {
  assert.equal(await comeBack(team()), 200);
});

test("taken off the team, made an educator again, or gone by themselves: what they sent out stops working, and nobody else's", async () => {
  for (const [what, go] of [
    ["taken off", (server: Team) => server.as(OWNER).delete("/api/centres/members", takeOff, { body: { userId: LEADER.id } })],
    ["an educator again", (server: Team) => server.as(OWNER).patch("/api/app/centre/members", roleRoute, { userId: LEADER.id, role: "educator" })],
    ["left", (server: Team) => server.as(LEADER).post("/api/centres/leave", leave)],
  ] as const) {
    const server = team();
    assert.equal((await go(server)).status, 200, what);
    assert.deepEqual(stillOpen(server), ["others", "owners", "next-door"], what);
    assert.equal(server.tables.centre_invites.find((one) => one.token === "used")?.revoked_at, null, "one that was used is a record, and stays as it is");
    assert.equal(await comeBack(server), 409, what);
    assert.ok(!server.tables.centre_members.some((one) => one.user_id === SECOND.id), what);
  }
});

test("when their invitations cannot be stopped they stay on the team, so it can be pressed again", async () => {
  for (const go of [(server: Team) => server.as(OWNER).delete("/api/centres/members", takeOff, { body: { userId: LEADER.id } }), (server: Team) => server.as(LEADER).post("/api/centres/leave", leave), (server: Team) => server.as(OWNER).patch("/api/app/centre/members", roleRoute, { userId: LEADER.id, role: "educator" })]) {
    const server = team();
    server.fail("centre_invites", (ask) => ask.method === "PATCH");
    assert.equal((await go(server)).status, 500);
    assert.equal(server.tables.centre_members.find((one) => one.user_id === LEADER.id)?.role, "admin");
  }
});

test("a press that is refused stops nobody's invitations", async () => {
  const server = team();
  assert.equal((await server.as(OTHER).patch("/api/app/centre/members", roleRoute, { userId: LEADER.id, role: "educator" })).status, 403);
  assert.equal((await server.as(OWNER).patch("/api/app/centre/members", roleRoute, { userId: LEADER.id, role: "admin" })).status, 200, "a leader they stay");
  assert.equal(stillOpen(server).length, 4);
});

test("only the person who set up the centre can invite another leader; every leader can invite an educator", async () => {
  const ask = (server: Team, who: Person, role?: string) => server.as(who).post("/api/centres/invites", invite, { email: "new@example.test", role });
  const server = team();
  const no = await ask(server, LEADER, "admin");
  assert.deepEqual([no.status, no.body, server.tables.centre_invites.length], [403, { error: "Only the person who set up the centre can invite another leader." }, 5]);
  assert.deepEqual([(await ask(server, OWNER, "admin")).body.invite.role, (await ask(server, LEADER)).body.invite.role], ["admin", "educator"]);
});
