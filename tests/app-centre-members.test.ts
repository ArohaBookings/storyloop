import { loggedBy, person, setClock, startServer, uuid, type Person, type Row } from "./fixtures/app-server";
import assert from "node:assert/strict";
import test from "node:test";
import { PATCH as members } from "../app/api/app/centre/members/route";

/** Who helps to lead a team: the person who set the centre up says so, and nobody else. Made-up people only. */
setClock("2026-12-29T00:42:00Z");
const [OWNER, LEADER, PANIA, GONE, NEXT_DOOR, NOBODY, NEIGHBOUR] = [person(1, "Marama Owner"), person(2, "Hoani Leader"), person(3, "Pania"), person(4, "Rua"), person(5, "Next Door"), person(6, "On Their Own"), person(7, "Neighbour")];
const [OURS, THEIRS] = [uuid(1, "9"), uuid(2, "9")];
const member = (who: Person, role: string, over: Row = {}): Row => ({ centre_id: OURS, user_id: who.id, role, ...over });
const team = () => startServer({
  people: [OWNER, LEADER, PANIA, GONE, NEXT_DOOR, NOBODY, NEIGHBOUR],
  tables: {
    centres: [{ id: OURS, name: "Rimu Street", created_by: OWNER.id }, { id: THEIRS, name: "Next Door", created_by: NEXT_DOOR.id }],
    centre_members: [member(OWNER, "owner"), member(LEADER, "admin"), member(PANIA, "educator"), member(GONE, "educator", { status: "removed" }), member(NEXT_DOOR, "owner", { centre_id: THEIRS }), member(NEIGHBOUR, "educator", { centre_id: THEIRS })],
  },
});
type Team = ReturnType<typeof team>;
const make = (server: Team, who: Person, body: unknown) => server.as(who).patch("/api/app/centre/members", members, body);
const roles = (server: Team) => server.tables.centre_members.map((one) => one.role);
const BEFORE = ["owner", "admin", "educator", "educator", "owner", "educator"];

test("the person who set up the centre makes somebody a leader, and an educator again", async () => {
  const server = team();
  const up = await make(server, OWNER, { userId: PANIA.id, role: "admin" });
  assert.deepEqual([up.status, up.body, roles(server)], [200, { userId: PANIA.id, role: "admin" }, ["owner", "admin", "admin", "educator", "owner", "educator"]]);
  const down = await make(server, OWNER, { userId: LEADER.id, role: "educator" });
  assert.deepEqual([down.status, down.body, roles(server)], [200, { userId: LEADER.id, role: "educator" }, ["owner", "educator", "admin", "educator", "owner", "educator"]]);
  assert.deepEqual((await make(server, OWNER, { userId: LEADER.id, role: "educator" })).body, { userId: LEADER.id, role: "educator" }, "asked twice it is the same answer");
});

test("nobody else may, not even another leader, and it is not said who is in a team", async () => {
  for (const who of [LEADER, PANIA, GONE, NOBODY]) for (const target of [PANIA, NEXT_DOOR]) {
    const server = team();
    const { status, body } = await make(server, who, { userId: target.id, role: "admin" });
    assert.deepEqual([status, body, roles(server)], [403, { error: "Only the person who set up the centre can change this.", code: "owner_only" }, BEFORE], who.name);
  }
  assert.equal((await team().signedOut.patch("/api/app/centre/members", members, { userId: PANIA.id, role: "admin" })).status, 401);
});

test("only somebody who is in this team now: not one who left, not next door's, not a stranger", async () => {
  for (const userId of [GONE.id, NEXT_DOOR.id, NEIGHBOUR.id, NOBODY.id, uuid(77, "a")]) {
    const server = team();
    const { status, body } = await make(server, OWNER, { userId, role: "admin" });
    assert.deepEqual([status, body, roles(server)], [404, { error: "They are not in your team.", code: "not_in_team" }, BEFORE]);
  }
});

test("there is one owner, always: they cannot change themselves, and nobody can be made another", async () => {
  for (const body of [{ userId: OWNER.id, role: "educator" }, { userId: PANIA.id, role: "owner" }, { userId: PANIA.id }, { userId: "Pania", role: "admin" }, { role: "admin" }, {}, null]) {
    const server = team();
    const said = await make(server, OWNER, body);
    assert.deepEqual([said.status, said.body.code, roles(server)], [400, "invalid", BEFORE], JSON.stringify(body));
    assert.match(said.body.error, /^[A-Z].+\.$/);
  }
});

test("when it cannot be read or saved it is an error, and never \"you may not\"", async () => {
  for (const method of ["GET", "PATCH"]) {
    const server = team();
    server.fail("centre_members", (ask) => ask.method === method);
    const { result, log } = await loggedBy(() => make(server, OWNER, { userId: PANIA.id, role: "admin" }));
    assert.deepEqual([result.status, result.body.code, roles(server)], [500, "failed", BEFORE], method);
    assert.doesNotMatch(log, /Pania|Marama/);
  }
});
