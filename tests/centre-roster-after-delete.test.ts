import { loggedBy, person, setClock, startServer, uuid, type Row } from "./fixtures/app-server";
import assert from "node:assert/strict";
import test from "node:test";
import { DELETE } from "../app/api/app/stories/[id]/route";
import { GET as centres } from "../app/api/centres/route";
import { getTeamContext } from "../lib/centre-team-server";

/**
 * Somebody ticked "add me to the team" when they sent one story to their leader
 * (25 Nov 2026). The leader is told only their first name, and not what they
 * write, until they turn sharing on. That used to be worked out from the story
 * they sent, so taking that story away showed their leader everything
 * (29 Dec 2026, found by a fresh reader). Made-up people only.
 */
setClock("2026-12-29T00:42:00Z");
const SAM = person(1, "Samantha Kerr");
const JO = person(2, "Jo Leader");
const CENTRE = uuid(1, "9");
const SENT = uuid(1, "5");
const story = (id: string): Row => ({ id, user_id: SAM.id, child_name: "Ari", story_text: "Ari built a tower.", created_at: "2026-12-20T00:00:00Z" });

const world = (over: Record<string, Row[]> = {}) => startServer({
  people: [SAM, JO],
  tables: {
    profiles: [
      { id: SAM.id, email: SAM.email, full_name: SAM.name, plan: "free", subscription_status: "free", total_stories: 9 },
      { id: JO.id, email: JO.email, full_name: JO.name, plan: "centre_starter", subscription_status: "active" },
    ],
    centres: [{ id: CENTRE, name: "Rimu Street Kindergarten", created_by: JO.id, plan: "centre_starter" }],
    centre_members: [
      { centre_id: CENTRE, user_id: JO.id, role: "owner", joined_at: "2026-12-01T00:00:00Z" },
      { centre_id: CENTRE, user_id: SAM.id, role: "educator", shares_stories: false, joined_at: "2026-12-01T00:00:00Z", joined_via: "leader_tick" },
    ],
    stories: [story(SENT), story(uuid(2, "5"))],
    story_checks: [{ id: uuid(1, "d"), story_id: SENT, user_id: SAM.id, token_hash: "t", status: "approved", expires_at: "2027-01-30T00:00:00Z", offer_claimed_by: JO.id, join_consent: true }],
    ...over,
  },
});
type World = ReturnType<typeof world>;
const seen = async (server: World) => (await server.as(JO).get("/api/centres", centres)).body.members.find((one: Row) => one.user_id === SAM.id);
const FIRST_NAME_ONLY = { full_name: "Samantha", email: null, stories_total: null, stories_30d: null, last_story_at: null, activity_hidden: true };
const said = (member: Row) => Object.fromEntries(Object.keys(FIRST_NAME_ONLY).map((key) => [key, member[key]]));

test("a leader sees a first name and nothing else, before and after the story that brought them is deleted", async () => {
  const server = world();
  assert.deepEqual(said(await seen(server)), FIRST_NAME_ONLY);
  assert.deepEqual((await getTeamContext(JO.id)).scope?.privateMemberIds, []);
  assert.equal((await server.as(SAM).delete(`/api/app/stories/${SENT}`, DELETE, { params: { id: SENT } })).status, 200);
  assert.equal(server.tables.story_checks.length, 0, "the check goes with its story");
  assert.deepEqual(said(await seen(server)), FIRST_NAME_ONLY);
  assert.deepEqual((await getTeamContext(JO.id)).scope?.privateMemberIds, [], "and they are not counted in the private total either");
});

test("somebody who took an invitation is on the list as before", async () => {
  const server = world({ story_checks: [], centre_members: [{ centre_id: CENTRE, user_id: JO.id, role: "owner" }, { centre_id: CENTRE, user_id: SAM.id, role: "educator" }] });
  const member = await seen(server);
  assert.deepEqual([member.full_name, member.email, member.stories_total], ["Samantha Kerr", SAM.email, 9]);
});

test("if who came how cannot be read, the leader is not shown more: the page says it could not load", async () => {
  for (const table of ["story_checks", "leader_sets", "centre_invites"]) {
    const server = world();
    server.fail(table);
    const { result } = await loggedBy(() => server.as(JO).get("/api/centres", centres));
    assert.equal(result.status, 500, table);
    assert.doesNotMatch(result.text, /Kerr|Samantha/);
  }
});
