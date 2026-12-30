import { loggedBy, person, setClock, startServer, uuid, type Row } from "./fixtures/app-server";
import assert from "node:assert/strict";
import test from "node:test";
import { GET as library } from "../app/api/app/library/route";
import { GET as radar } from "../app/api/app/radar/route";

/** Who has not been noticed lately (29 December 2026): counted in working days, knowing the holidays, and never a judgement. Made-up people only. */
const NOW = "2026-12-29T00:42:00Z"; // 1:42 pm on Tuesday 29 December in New Zealand
setClock(NOW);
const PANIA = person(1, "Pania");
const JOSH = person(2, "Josh");
const LEADER = person(3, "Marama Leader");
const [HEMI, ISLA, WREN, JOSHS] = [1, 2, 3, 9].map((n) => uuid(n, "c"));

let count = 0;
const story = (childId: string | null, name: string | null, at: string, over: Row = {}): Row => ({ id: uuid(count += 1, "5"), user_id: PANIA.id, child_id: childId, child_name: name, story_text: "A den.", created_at: at, ...over });
const child = (childId: string, name: string, over: Row = {}): Row => ({ id: childId, user_id: PANIA.id, name, ...over });
const caught = (childId: string | null, name: string | null, at: string, over: Row = {}): Row => ({ user_id: PANIA.id, child_id: childId, child_name: name, note: "Made a den under the table.", observed_at: at, ...over });
const HERE = { term_settings: { jurisdiction: "NZ", followsSchoolTerms: false } };

const room = (over: Record<string, Row[]> = {}, profile: Row = {}) => startServer({
  people: [PANIA, JOSH, LEADER],
  tables: {
    profiles: [{ id: PANIA.id, email: PANIA.email, full_name: "Pania", plan: "educator_pro", subscription_status: "active", story_preferences: { defaultFramework: "NZ" }, ...HERE, ...profile }],
    child_profiles: [child(HEMI, "Hēmi"), child(ISLA, "Isla"), child(WREN, "Wren"), child(JOSHS, "Hēmi", { user_id: JOSH.id })],
    stories: [story(HEMI, "Hēmi", "2026-12-27T20:00:00Z"), story(ISLA, "Isla", "2026-12-07T01:00:00Z"), story(null, "Mia", "2026-12-01T01:00:00Z")],
    ...over,
  },
});
type Room = ReturnType<typeof room>;
const ask = async (server: Room, query = "", who = PANIA) => { const { status, body } = await server.as(who).get(`/api/app/radar${query}`, radar); assert.equal(status, 200, JSON.stringify(body)); return body; };
const names = (list: Array<{ childName: string }>) => list.map((one) => one.childName);

test("who has gone quiet, by name, with the one true thing about each, and no number for anybody else", async () => {
  assert.deepEqual(await ask(room()), {
    scope: "mine", scopes: [], settings: { jurisdiction: "NZ", place: "Aotearoa New Zealand", followsSchoolTerms: false, configured: true },
    today: "2026-12-29", onHoliday: false, threshold: 8, termLabel: "Term 4 2026",
    worthNoticing: [
      { childId: ISLA, childName: "Isla", lastMomentDate: "2026-12-07", workingDaysQuiet: 16, sentence: "No captured moments in 16 working days." },
      { childId: null, childName: "Mia", lastMomentDate: "2026-12-01", workingDaysQuiet: 20, sentence: "No captured moments in 20 working days." },
      { childId: WREN, childName: "Wren", lastMomentDate: null, workingDaysQuiet: null, sentence: "No moments captured yet." },
    ],
    noticedRecently: [{ childId: HEMI, childName: "Hēmi" }],
  });
});

test("a caught note is a moment too, and a story that only has the name on it is about the child with that name", async () => {
  const server = room({ daily_captures: [caught(ISLA, "Isla", "2026-12-28T01:00:00Z"), caught(null, "wren", "2026-12-22T01:00:00Z")], stories: [story(null, "Hemi", "2026-12-27T20:00:00Z")] });
  const body = await ask(server);
  assert.deepEqual([names(body.worthNoticing), names(body.noticedRecently)], [[], ["Hēmi", "Isla", "Wren"]]);
});

test("it goes by the day it happened, as the class list does", async () => {
  const server = room({ stories: [story(HEMI, "Hēmi", "2026-12-28T20:00:00Z", { metadata: { observedAt: "2026-12-07T01:00:00Z" } })] });
  const body = await ask(server);
  const quiet = body.worthNoticing.find((one: Row) => one.childId === HEMI);
  assert.deepEqual([quiet.lastMomentDate, quiet.workingDaysQuiet], ["2026-12-07", 16]);
  assert.equal((await server.as(PANIA).get("/api/app/library", library)).body.children.find((one: Row) => one.id === HEMI).days[0], quiet.lastMomentDate);
});

test("in the school holidays nobody is quiet when the service closes for them, and those days are not counted afterwards", async (t) => {
  const closes = { term_settings: { jurisdiction: "NZ", followsSchoolTerms: true } };
  const now = await ask(room({}, closes));
  assert.deepEqual([now.onHoliday, now.worthNoticing, names(now.noticedRecently)], [true, [], ["Hēmi", "Isla", "Mia", "Wren"]]);
  t.after(() => setClock(NOW));
  setClock("2027-02-05T00:42:00Z"); // the third day of Term 1
  const back = await ask(room({}, closes));
  assert.deepEqual([back.onHoliday, back.termLabel], [false, "Term 1 2027"]);
  assert.deepEqual(back.worthNoticing.find((one: Row) => one.childId === ISLA), { childId: ISLA, childName: "Isla", lastMomentDate: "2026-12-07", workingDaysQuiet: 12, sentence: "No captured moments in 12 working days. None yet in Term 1 2027." });
  assert.deepEqual(names(back.noticedRecently), ["Hēmi"], "three days at work since, not five weeks");
});

test("when nobody has said where they are, it says so, and does not know it for them", async () => {
  const { settings } = await ask(room({}, { term_settings: null, story_preferences: { defaultFramework: "AU" } }));
  assert.equal(settings.configured, false);
});

test("a child from long ago was written about once, and is never told as somebody nobody has noticed", async () => {
  const server = room({ stories: [story(WREN, "Wren", "2025-12-10T01:00:00Z"), story(null, "Ari", "2026-06-10T01:00:00Z"), story(null, "Mia", "2026-08-20T01:00:00Z")] });
  const { worthNoticing, noticedRecently } = await ask(server);
  const wren = worthNoticing.find((one: Row) => one.childName === "Wren");
  assert.equal(wren.lastMomentDate, "2025-12-10");
  assert.match(wren.sentence, /^No captured moments in \d{3} working days\. None yet in Term 4 2026\.$/);
  assert.ok(names(worthNoticing).includes("Mia"));
  // Only a name, and five months with nothing: they have most likely left, and there is no page to take them off.
  assert.ok(![...names(worthNoticing), ...names(noticedRecently)].includes("Ari"));
});

test("somebody else's stories and notes about a child of the same name change nothing", async () => {
  const server = room({ stories: [story(JOSHS, "Hēmi", "2026-12-28T01:00:00Z", { user_id: JOSH.id })], daily_captures: [caught(JOSHS, "Hēmi", "2026-12-28T01:00:00Z", { user_id: JOSH.id })] });
  const { worthNoticing } = await ask(server);
  assert.deepEqual(worthNoticing.map((one: Row) => [one.childId, one.lastMomentDate]), [[HEMI, null], [ISLA, null], [WREN, null]]);
});

test("nobody written about yet is two empty lists", async () => {
  const { worthNoticing, noticedRecently } = await ask(room({ child_profiles: [], stories: [] }));
  assert.deepEqual([worthNoticing, noticedRecently], [[], []]);
});

// ---- A leader and their team. ----

const CENTRE = uuid(1, "9");
/** Marama leads. Pania shares from 1 December; Josh keeps his to himself. */
const team = (over: Record<string, Row[]> = {}) => room({
  profiles: [{ id: LEADER.id, email: LEADER.email, full_name: "Marama Leader", plan: "centre_starter", subscription_status: "active", ...HERE }, { id: PANIA.id, full_name: "Pania", plan: "free" }, { id: JOSH.id, full_name: "Josh", plan: "free" }],
  centres: [{ id: CENTRE, name: "Rimu Street", created_by: LEADER.id }],
  centre_members: [
    { centre_id: CENTRE, user_id: LEADER.id, role: "owner", joined_at: "2026-10-01T00:00:00Z" },
    { centre_id: CENTRE, user_id: PANIA.id, shares_stories: true, joined_at: "2026-10-01T00:00:00Z", shares_stories_since: "2026-12-01T00:00:00Z" },
    { centre_id: CENTRE, user_id: JOSH.id, joined_at: "2026-10-01T00:00:00Z" },
  ],
  child_profiles: [child(HEMI, "Hēmi"), child(ISLA, "Isla"), child(WREN, "Wren", { user_id: LEADER.id }), child(JOSHS, "Kai", { user_id: JOSH.id })],
  stories: [
    story(HEMI, "Hēmi", "2026-12-20T01:00:00Z"), story(ISLA, "Isla", "2026-11-28T01:00:00Z"), story(WREN, "Wren", "2026-12-02T01:00:00Z", { user_id: LEADER.id }),
    story(JOSHS, "Kai", "2026-12-28T01:00:00Z", { user_id: JOSH.id }),
  ],
  ...over,
});

test("a leader sees their own children, and with ?team=1 everybody's who shares, from the day they did", async () => {
  const own = await ask(team(), "", LEADER);
  assert.deepEqual([own.scope, own.scopes, names(own.worthNoticing), own.noticedRecently], ["mine", ["team", "mine"], ["Wren"], []]);
  for (const query of ["?team=1", "?scope=team"]) {
    const body = await ask(team(), query, LEADER);
    assert.deepEqual([body.scope, names(body.noticedRecently)], ["team", ["Hēmi"]]);
    assert.deepEqual(body.worthNoticing.map(({ childId, childName, lastMomentDate, sentence }: Row) => [childId, childName, lastMomentDate, sentence]), [
      // Pania's story about Isla is from before she shared, so all that is known is that there is none to read. And Isla has no page of the leader's to open.
      [null, "Isla", null, "No captured moments in the last five months."], [WREN, "Wren", "2026-12-02", "No captured moments in 19 working days."],
    ]);
    assert.doesNotMatch(JSON.stringify(body), /Kai/, "Josh keeps his to himself");
  }
  const noted = await ask(team({ daily_captures: [caught(ISLA, "Isla", "2026-12-28T01:00:00Z"), caught(JOSHS, "Kai", "2026-12-28T01:00:00Z", { user_id: JOSH.id })] }), "?team=1", LEADER);
  assert.deepEqual([names(noted.noticedRecently), names(noted.worthNoticing)], [["Hēmi", "Isla"], ["Wren"]], "a caught note counts for the team as well");
});

test("an educator in the team asks for the team's and gets their own", async () => {
  const body = await ask(team(), "?team=1", PANIA);
  assert.deepEqual([body.scope, body.scopes, names([...body.worthNoticing, ...body.noticedRecently])], ["mine", [], ["Isla", "Hēmi"]]);
});

test("a name nobody in the team has written about for five months is left out of the team's as well", async () => {
  const body = await ask(team({ stories: [story(null, "Ari", "2026-06-10T01:00:00Z", { user_id: LEADER.id }), story(null, "Mia", "2026-12-01T01:00:00Z", { user_id: LEADER.id })] }), "?team=1", LEADER);
  assert.deepEqual(names([...body.worthNoticing, ...body.noticedRecently]).sort(), ["Hēmi", "Isla", "Mia", "Wren"]);
  assert.equal(body.worthNoticing.find((one: Row) => one.childName === "Mia").childId, null);
});

test("a very busy team: the one child nobody wrote about lately is still found behind a thousand stories about others", async () => {
  const many = Array.from({ length: 1100 }, (_, n) => story(WREN, "Wren", new Date(Date.parse("2026-12-21T01:00:00Z") + n * 60_000).toISOString(), { user_id: LEADER.id }));
  const { worthNoticing } = await ask(team({ stories: [...many, story(ISLA, "Isla", "2026-12-08T01:00:00Z")] }), "?team=1", LEADER);
  assert.deepEqual(worthNoticing.map((one: Row) => [one.childName, one.lastMomentDate]), [["Hēmi", null], ["Isla", "2026-12-08"]]);
});

test("a team that cannot be read is an error, and never a list of children nobody has noticed", async () => {
  for (const table of ["stories", "child_profiles", "daily_captures"]) {
    const server = team();
    server.fail(table);
    const { result, log } = await loggedBy(() => server.as(LEADER).get("/api/app/radar?team=1", radar));
    assert.deepEqual([table, result.status, result.body.code], [table, 500, "failed"]);
    assert.doesNotMatch(log, /H[ēe]mi|Isla|Wren/);
  }
});
