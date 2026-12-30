import { dbTime, loggedBy, person, setClock, startServer, uuid, type Row } from "./fixtures/app-server";
import assert from "node:assert/strict";
import test from "node:test";
import { GET as evidence } from "../app/api/app/evidence/route";
import { GET as pickup } from "../app/api/app/pickup/route";
import { GET as planning } from "../app/api/app/planning/route";
import { GET as practice } from "../app/api/app/practice/route";
import { GET as radar } from "../app/api/app/radar/route";
import { GET as reliever } from "../app/api/app/reliever/route";
import { GET as threads } from "../app/api/app/threads/route";
import { GET as value } from "../app/api/app/value/route";
import { GET as year } from "../app/api/app/year/route";

/** The tool pages: counted and copied from what was saved, never written by a model. Made-up people only. */
setClock("2026-12-29T00:42:00Z"); // 1:42 pm on Tuesday 29 December in New Zealand, 8:42 am in Perth
const PANIA = person(1, "Pania");
const JOSH = person(2, "Josh");
const LEADER = person(3, "Marama Leader");
const [HEMI, ISLA, WREN, JOSHS] = [1, 2, 3, 9].map((n) => uuid(n, "c"));
const id = (n: number) => uuid(n, "5");

const story = (n: number, childId: string | null, name: string | null, at: string, more: Row = {}, over: Row = {}): Row => ({
  id: id(n), user_id: PANIA.id, child_id: childId, child_name: name, location: "NZ", story_text: `Under the table ${n}\n\nLearning Story\n${name} made a den.`,
  outcomes: ["Mana aotūroa | Exploration"], next_steps: ["Leave the blankets out by the table"], created_at: at,
  metadata: { storyTitle: `Under the table ${n}`, learningSummary: `${name} worked out what holds a blanket up.`, learningDispositions: ["Curiosity"], followUpStatus: "open", curriculumLinks: ["Mana aotūroa | Exploration"], familyQuestion: "Any dens at home?", ...more }, ...over,
});
const child = (childId: string, name: string, over: Row = {}): Row => ({ id: childId, user_id: PANIA.id, name, ...over });
const PLAN = { plan: "centre_growth", subscription_status: "active", story_preferences: { defaultFramework: "NZ" } };

const room = (over: Record<string, Row[]> = {}, profile: Row = {}) => startServer({
  people: [PANIA, JOSH, LEADER],
  tables: {
    profiles: [{ id: PANIA.id, email: PANIA.email, full_name: "Pania", ...PLAN, ...profile }],
    child_profiles: [child(HEMI, "Hēmi", { age_group: "4-5 years", interests: ["dens"], home_languages: ["Te reo Māori"], notes: "Knows where the torch is." }), child(ISLA, "Isla"), child(WREN, "Wren"), child(JOSHS, "Hēmi", { user_id: JOSH.id })],
    stories: [
      story(1, HEMI, "Hēmi", "2026-12-28T20:00:00Z"), story(2, HEMI, "Hēmi", "2026-12-10T01:00:00Z", { nextStepProgress: [{ text: "Leave the blankets out by the table", status: "tried" }], followUpStatus: "revisited", educatorReflection: "I kept out of it.", whanauVoice: "There is one in our lounge.", reviewedAt: "2026-12-11T00:00:00Z" }),
      story(3, ISLA, "Isla", "2026-12-20T01:00:00Z", { nextStepProgress: [{ text: "Leave the blankets out by the table", status: "continue" }] }), story(4, null, "Hemi", "2026-11-20T01:00:00Z"),
      story(90, JOSHS, "Hēmi", "2026-12-28T20:00:00Z", {}, { user_id: JOSH.id }),
    ],
    ...over,
  },
});
type Room = ReturnType<typeof room>;
const get = (server: Room, path: string, route: Parameters<ReturnType<Room["as"]>["get"]>[1], who = PANIA) => server.as(who).get(`/api/app/${path}`, route);

// ---- True of every one of them. ----

const TOOLS = [
  ["threads", threads, "learningThreads", "free", ["stories", "child_profiles"]], ["pickup", pickup, "pickupBrief", "free", ["child_profiles", "daily_captures", "stories", "child_voice_notes"]],
  ["practice", practice, "practiceSignals", "free", ["stories"]], ["planning", planning, "planningBoard", "educator_pro", ["stories", "child_profiles", "centre_members"]],
  ["reliever", reliever, "relieverBrief", "educator_pro", ["child_profiles", "stories", "daily_captures"]], ["evidence", evidence, "evidencePack", "educator_pro", ["child_profiles", "stories", "centre_members"]],
  ["value", value, "directorRoiDashboard", "centre_starter", ["stories", "child_profiles"]], ["year", year, null, "free", ["stories", "child_profiles"]],
  ["radar", radar, "quietChildRadar", "educator", ["child_profiles", "stories", "daily_captures", "centre_members"]],
] as const;

for (const [path, route, feature, below, tables] of TOOLS) {
  test(`${path}: signed out, a plan without it, and a read that fails`, async () => {
    const out = await room().signedOut.get(`/api/app/${path}`, route);
    assert.deepEqual([out.status, out.body.code], [401, "signed_out"]);
    const lower = await get(room({}, { plan: below }), path, route);
    if (feature) {
      assert.deepEqual([lower.status, lower.body.code, lower.body.feature, lower.body.inApp], [403, "plan_required", feature, true]);
      assert.ok(lower.body.locked.title && lower.body.locked.body);
      assert.doesNotMatch(JSON.stringify(lower.body), /\$|website|storyloop\.space/i, "never a price, never a way round the shop");
    } else assert.equal(lower.status, 200, "the year is for everyone");
    for (const table of tables) {
      const server = room();
      server.fail(table);
      const { result, log } = await loggedBy(() => get(server, path, route));
      assert.deepEqual([table, result.status, result.body.code], [table, 500, "failed"]);
      assert.doesNotMatch(log, /H[ēe]mi|Isla|Wren/);
    }
  });
}

test("an educator covered by their centre can use what the centre's plan opens", async () => {
  const server = room({
    profiles: [{ id: PANIA.id, plan: "free" }, { id: LEADER.id, full_name: "Marama Leader", plan: "centre_starter", subscription_status: "active" }],
    centres: [{ id: uuid(1, "9"), name: "Rimu Street", created_by: LEADER.id }],
    centre_members: [{ centre_id: uuid(1, "9"), user_id: PANIA.id }, { centre_id: uuid(1, "9"), user_id: LEADER.id, role: "owner" }],
  });
  for (const [path, route] of [["pickup", pickup], ["practice", practice], ["reliever", reliever], ["threads", threads], ["planning", planning], ["evidence", evidence]] as const) assert.equal((await get(server, path, route)).status, 200, path);
});

test("a story written before the child was saved is still about that child, on every page, and never guessed between two", async () => {
  // Written today with only a name on it, and no macron. Hēmi was saved afterwards, as sharing with a family does.
  const early = [story(1, null, "Hemi", "2026-12-28T20:00:00Z")];
  const seen = async (children: Row[]) => {
    const server = room({ stories: early, child_profiles: children, daily_captures: [{ user_id: PANIA.id, child_name: "hemi", note: "Hid the torch for later.", observed_at: "2026-12-20T22:00:00Z" }] });
    const of = <T extends Row>(list: T[], key = "childId") => list.find((one) => one[key] === HEMI) as T;
    return {
      pickup: of((await get(server, "pickup", pickup)).body.lines as Row[]).freshness,
      reliever: (of((await get(server, "reliever", reliever)).body.entries as Row[]).lastMoments as Row[]).length,
      evidence: of((await get(server, "evidence", evidence)).body.pack.coverage as Row[]).stories,
      planning: of((await get(server, "planning", planning)).body.board.documentationRadar as Row[]).signal,
      value: (await get(server, "value", value)).body.attention.needsFreshObservation,
      year: of((await get(server, "year", year)).body.rows as Row[], "id").stories,
    };
  };
  assert.deepEqual(await seen([child(HEMI, "Hēmi")]), { pickup: "today", reliever: 2, evidence: 1, planning: "Current", value: 0, year: 1 });
  assert.deepEqual(await seen([child(HEMI, "Hēmi"), child(ISLA, "Hemi")]), { pickup: "nothing", reliever: 0, evidence: 0, planning: "Needs a fresh observation", value: 1, year: 0 }, "with a Hēmi and a Hemi, it is not Hēmi's: the board gives it to the one spelt just so");
  assert.equal((await seen([child(HEMI, "Hēmi T")])).pickup, "nothing", "\"Hemi\" may not be Hēmi T");
});

// ---- Learning threads. ----

test("threads: what keeps showing up, for everyone and for one child", async () => {
  const { body } = await get(room(), "threads", threads);
  assert.deepEqual([body.childId, body.childName, body.framework, body.strandsTitle], [null, null, "NZ", "Te Whāriki strands over time"]);
  assert.deepEqual(body.chips, [{ id: HEMI, name: "Hēmi" }, { id: ISLA, name: "Isla" }, { id: WREN, name: "Wren" }]);
  assert.deepEqual([body.totalStories, body.reflectedStories, body.revisitedStories, body.openFollowUps], [4, 1, 1, 3]);
  assert.deepEqual(body.dispositions, [{ label: "Curiosity", count: 4 }]);
  assert.deepEqual(body.strands.map((strand: Row) => [strand.shortLabel, strand.count]), [["Wellbeing", 0], ["Belonging", 0], ["Contribution", 0], ["Communication", 0], ["Exploration", 4]]);
  assert.deepEqual(Object.keys(body.strands[0]).sort(), ["count", "id", "label", "shortLabel"]);
  assert.deepEqual(body.threads.map((thread: Row) => [thread.name, thread.childId, thread.storyCount, thread.nextSteps]), [["Hēmi", HEMI, 3, 3], ["Isla", ISLA, 1, 1]], "\"Hemi\" and \"Hēmi\" are one child");
  const one = await get(room(), `threads?childId=${HEMI}`, threads);
  assert.deepEqual([one.body.childId, one.body.childName, one.body.totalStories], [HEMI, "Hēmi", 3], "with the older story that only carries the name");
  assert.equal((await get(room(), `threads?childId=${JOSHS}`, threads)).status, 404);
});

test("threads: with no stories yet, each educator still sees their own curriculum", async () => {
  const nz = await get(room({ stories: [] }), "threads", threads);
  assert.deepEqual([nz.body.framework, nz.body.strands.length, nz.body.threads], ["NZ", 5, []]);
  const au = await get(room({ stories: [] }, { story_preferences: { defaultFramework: "AU" } }), "threads", threads);
  assert.deepEqual([au.body.framework, au.body.strandsTitle], ["AU", "EYLF outcomes over time"]);
});

test("threads: a name two children share is nobody's thread to open, and a story with no name says so", async () => {
  const { body } = await get(room({ child_profiles: [child(HEMI, "Isla"), child(ISLA, "Isla")], stories: [story(1, HEMI, "Isla", "2026-12-20T01:00:00Z"), story(2, ISLA, "Isla", "2026-12-21T01:00:00Z"), story(3, null, null, "2026-12-22T01:00:00Z")] }), "threads", threads);
  assert.deepEqual(body.threads.map((thread: Row) => [thread.name, thread.childId]), [["Isla", null], ["Unassigned stories", null]]);
});

// ---- The year. ----

test("the year: each child from their stories, the thinnest first", async () => {
  const { body } = await get(room(), "year", year);
  assert.deepEqual([body.year, body.children, body.stories, body.thin, body.ready, body.unlinkedStories, body.needed, body.years], [2026, 3, 4, 2, 1, 0, 3, [2026]]);
  assert.deepEqual(body.rows.map((row: Row) => [row.name, row.stories, row.thin]), [["Wren", 0, true], ["Isla", 1, true], ["Hēmi", 3, false]]);
});

test("the year: in January last year is still there to finish, and only the two years are offered", async () => {
  setClock("2027-01-04T21:00:00Z");
  try {
    const now = await get(room(), "year", year);
    assert.deepEqual([now.body.year, now.body.stories, now.body.years], [2027, 0, [2026]]);
    const last = await get(room({ stories: [story(1, HEMI, "Hēmi", "2026-12-28T20:00:00Z"), story(2, HEMI, "Hēmi", "2027-01-03T20:00:00Z")] }), "year?year=2026", year);
    assert.deepEqual([last.body.year, last.body.stories, last.body.years], [2026, 1, [2027, 2026]], "this year's story is not counted in last year's");
    assert.equal((await get(room(), "year?year=2019", year)).body.year, 2027);
  } finally {
    setClock("2026-12-29T00:42:00Z");
  }
});

// ---- Pickup. ----

test("pickup: the true thing for each child, and an honest nothing", async () => {
  const { body } = await get(room({
    daily_captures: [{ user_id: PANIA.id, child_id: ISLA, note: "Isla carried the torch for everyone.", observed_at: "2026-12-28T22:00:00Z" }],
    child_voice_notes: [{ user_id: PANIA.id, child_id: HEMI, words: "it's my cave", said_at: "2026-12-28T23:00:00Z" }],
  }), "pickup", pickup);
  assert.equal(body.date, "2026-12-29");
  assert.deepEqual(body.lines, [
    { childId: WREN, name: "Wren", says: null, source: null, date: null, freshness: "nothing" },
    { childId: HEMI, name: "Hēmi", says: "it's my cave", source: "child-voice", date: "2026-12-29", freshness: "today" },
    { childId: ISLA, name: "Isla", says: "Isla carried the torch for everyone.", source: "capture", date: "2026-12-29", freshness: "today" },
  ]);
  assert.deepEqual([body.nothingToSay, body.headline], [["Wren"], "2 of 3 have something from today. Nothing yet for Wren."]);
});

test("pickup and reliever: a story about last week, written today, is about last week", async () => {
  const late = [story(1, HEMI, "Hēmi", "2026-12-28T22:00:00Z", { observedAt: "2026-12-23T22:00:00.000Z" })];
  const line = (await get(room({ stories: late }), "pickup", pickup)).body.lines.find((one: Row) => one.childId === HEMI);
  assert.deepEqual([line.date, line.freshness], ["2026-12-24", "earlier"], "\"what did he do today?\" is not answered with Thursday");
  const entry = (await get(room({ stories: late }), "reliever", reliever)).body.entries.find((one: Row) => one.childId === HEMI);
  assert.deepEqual([entry.lastMoments[0].date, entry.daysSinceLastMoment], ["2026-12-24", 5]);
});

test("pickup: in a very full week it is the newest that are read", async () => {
  const daily_captures = Array.from({ length: 301 }, (_, n) => ({ user_id: PANIA.id, child_id: n === 300 ? HEMI : WREN, note: n === 300 ? "Hēmi found the torch by himself." : "Wren lined the shoes up by the door.", observed_at: new Date(Date.parse("2026-12-28T22:00:00Z") - (300 - n) * 60_000).toISOString() }));
  const { body } = await get(room({ stories: [], daily_captures }), "pickup", pickup);
  assert.equal(body.lines.find((line: Row) => line.childId === HEMI).says, "Hēmi found the torch by himself.");
});

test("pickup: today is the day where the service is", async () => {
  // Saved at 5 pm on Monday in Perth, which is already Tuesday in Auckland.
  const stories = [story(1, HEMI, "Hēmi", "2026-12-28T15:00:00Z")];
  const perth = await get(room({ stories }, { term_settings: { jurisdiction: "WA", followsSchoolTerms: false } }), "pickup", pickup);
  const nz = await get(room({ stories }), "pickup", pickup);
  const freshness = (body: any) => body.lines.find((line: Row) => line.childId === HEMI).freshness;
  assert.deepEqual([perth.body.date, freshness(perth.body), nz.body.date, freshness(nz.body)], ["2026-12-29", "earlier", "2026-12-29", "today"]);
});

// ---- What you came back to. ----

test("practice: the step in their own words, under the tag as it was saved", async () => {
  const { body } = await get(room(), "practice", practice);
  assert.deepEqual(body.signals.map((signal: Row) => [signal.theme, signal.phrase, signal.revisited, signal.worthContinuing]), [
    ["Mana aotūroa | Exploration", "leave the blankets out by the table", 2, 1], ["Curiosity", "leave the blankets out by the table", 2, 1],
  ]);
  assert.equal(body.signals[0].sentence, "You came back to this 2 times and kept it going 1.");
  assert.deepEqual((await get(room({ stories: [] }), "practice", practice)).body, { signals: [] });
});

// ---- Reliever. ----

test("reliever: the room on one page, from the leader's own list", async () => {
  const { body } = await get(room({ daily_captures: [{ user_id: PANIA.id, child_id: ISLA, note: "Isla carried the torch for everyone.", observed_at: "2026-12-28T22:00:00Z" }] }), "reliever", reliever);
  assert.deepEqual([body.date, body.childCount, body.noticeToday], ["2026-12-29", 3, ["Wren"]]);
  const hemi = body.entries.find((entry: Row) => entry.childId === HEMI);
  assert.deepEqual(hemi, {
    childId: HEMI, name: "Hēmi", ageGroup: "4-5 years", languages: ["Te reo Māori"], intoRightNow: ["dens"],
    lastMoments: [{ date: "2026-12-29", line: "Under the table 1: Hēmi worked out what holds a blanket up." }, { date: "2026-12-10", line: "Under the table 2: Hēmi worked out what holds a blanket up." }],
    openNextSteps: ["Leave the blankets out by the table"], settles: "Knows where the torch is.", needsNoticing: false, daysSinceLastMoment: 0,
  });
  assert.equal(body.headlines[0], "Worth noticing today: Wren.");
});

// ---- Value. ----

test("value: their own stories only, and this month where the service is", async () => {
  // Half past midnight on 1 December in New Zealand is still November by the server's clock.
  const { body } = await get(room({ stories: [story(1, HEMI, "Hēmi", "2026-11-30T11:30:00Z"), story(2, HEMI, "Hēmi", "2026-11-20T01:00:00Z", { reviewedAt: "2026-11-21T00:00:00Z", whanauVoice: "At home too.", familyTranslationPack: { language: "Samoan" } }), story(90, JOSHS, "Hēmi", "2026-12-20T01:00:00Z", {}, { user_id: JOSH.id })] }), "value", value);
  assert.deepEqual([body.ownStoriesOnly, body.storiesCreated, body.storiesThisMonth, body.minutesSaved, body.minutesPerStory, body.minutesPerTranslation], [true, 2, 1, 42, 18, 6]);
  assert.deepEqual(body.health, [{ key: "reviewed", percent: 50, count: 1, of: 2 }, { key: "family_question", percent: 100, count: 2, of: 2 }, { key: "family_reply", percent: 50, count: 1, of: 2 }, { key: "translated", percent: 50, count: 1, of: 2 }]);
  assert.deepEqual([body.familyReplies, body.familyQuestions], [1, 2]);
  assert.deepEqual(body.attention, { needsFreshObservation: 3, openResponses: 2, familyReplyGaps: 1, unreviewedStories: 1 });
});

test("value: a director who has written nothing sees noughts, not an error", async () => {
  const { body } = await get(room({ stories: [] }), "value", value);
  assert.deepEqual([body.storiesCreated, body.minutesSaved, body.health.map((one: Row) => one.percent)], [0, 0, [0, 0, 0, 0]]);
});

// ---- Planning. ----

test("planning: the board from their own stories, before any brief is asked for", async () => {
  const { body } = await get(room(), "planning", planning);
  assert.deepEqual([body.scope, body.scopes, body.sharing, body.storyCount, body.framework, body.canWriteBrief], ["mine", [], 0, 4, "NZ", true]);
  assert.deepEqual(body.board.openResponses.map((one: Row) => [one.childName, one.status, one.storyId]), [["Hēmi", "planned", id(1)], ["Isla", "continue", id(3)], ["Hemi", "planned", id(4)]]);
  assert.deepEqual(body.board.documentationRadar.map((one: Row) => [one.childName, one.signal]), [["Wren", "Needs a fresh observation"], ["Isla", "Watch this week"], ["Hēmi", "Current"]]);
  assert.equal((await get(room({}, { subscription_status: "unpaid" }), "planning", planning)).body.canWriteBrief, false, "a brief cannot be asked for while a payment is stopped");
  const none = await get(room({ stories: [] }), "planning", planning);
  assert.deepEqual([none.body.storyCount, none.body.canWriteBrief, none.body.framework], [0, false, "NZ"]);
});

// ---- A leader with a team. ----

const CENTRE = uuid(1, "9");
/** Marama leads. Pania shares from 1 December; Josh keeps his to himself. */
const team = (over: Record<string, Row[]> = {}) => room({
  profiles: [{ id: LEADER.id, email: LEADER.email, full_name: "Marama Leader", ...PLAN, plan: "centre_starter" }, { id: PANIA.id, full_name: "Pania", plan: "free" }, { id: JOSH.id, full_name: "Josh", plan: "free" }],
  centres: [{ id: CENTRE, name: "Rimu Street", created_by: LEADER.id }],
  centre_members: [
    { centre_id: CENTRE, user_id: LEADER.id, role: "owner", joined_at: "2026-10-01T00:00:00Z" },
    { centre_id: CENTRE, user_id: PANIA.id, shares_stories: true, joined_at: "2026-10-01T00:00:00Z", shares_stories_since: "2026-12-01T00:00:00Z" },
    { centre_id: CENTRE, user_id: JOSH.id, joined_at: "2026-10-01T00:00:00Z" },
  ],
  child_profiles: [child(HEMI, "Hēmi"), child(ISLA, "Isla"), child(WREN, "Isla", { user_id: LEADER.id }), child(JOSHS, "Hēmi", { user_id: JOSH.id })],
  stories: [
    story(1, HEMI, "Hēmi", "2026-12-20T01:00:00Z"), story(2, HEMI, "Hēmi", "2026-11-20T01:00:00Z"), story(3, WREN, "Isla", "2026-12-21T01:00:00Z", {}, { user_id: LEADER.id }),
    story(90, JOSHS, "Hēmi", "2026-12-22T01:00:00Z", {}, { user_id: JOSH.id }),
  ],
  ...over,
});

test("evidence: the whole team's, from what is shared and only since it was", async () => {
  const { status, body } = await get(team(), "evidence", evidence, LEADER);
  assert.equal(status, 200);
  assert.deepEqual([body.scope, body.scopes, body.period], ["team", ["team", "mine"], "term"]);
  assert.equal(body.pack.storyCount, 2, "Pania's from before she shared, and Josh's, are not in it");
  assert.deepEqual(body.team, { sharing: 1, privateMembers: 1, privateStories: 1, suggestions: [{ name: "Isla", profileIds: [ISLA, WREN], lists: 2 }], joined: [] });
  assert.doesNotMatch(JSON.stringify(body), new RegExp(id(90)));
  const own = await get(team(), "evidence?scope=mine&period=year", evidence, LEADER);
  assert.deepEqual([own.body.scope, own.body.period, own.body.pack.storyCount, own.body.pack.periodLabel, own.body.team], ["mine", "year", 1, "Last 12 months", null]);
});

test("evidence: an educator in a centre cannot see the team's, whatever they ask for", async () => {
  const { status, body } = await get(team({ centres: [{ id: CENTRE, name: "Rimu Street", created_by: LEADER.id }] }), "evidence?scope=team", evidence, PANIA);
  assert.equal(status, 200, "their centre's plan covers their own pack");
  assert.deepEqual([body.scope, body.scopes, body.pack.storyCount, body.team], ["mine", ["mine"], 2, null]);
});

test("evidence: \"this term\" is only said where the term is known to be theirs", async () => {
  const label = async (location: string, profile: Row) => (await get(room({ stories: [story(1, HEMI, "Hēmi", "2026-12-10T01:00:00Z", {}, { location })] }, { story_preferences: {}, ...profile }), "evidence?scope=mine", evidence)).body.pack.periodLabel;
  assert.equal(await label("NZ", {}), "Term 4 2026 and the break", "New Zealand has one calendar, and what they write says they are there");
  assert.equal(await label("AU", {}), "Last 90 days", "Australia has eight, and nobody was asked");
  assert.match(await label("AU", { term_settings: { jurisdiction: "QLD", followsSchoolTerms: false } }), /^Term 4 2026/);
});

test("evidence: a leader with nobody yet can look at the made-up team, and it is called that", async () => {
  const { body } = await get(team({ centres: [{ id: CENTRE, name: "Rimu Street", created_by: LEADER.id, sample_team_at: "2026-12-01T00:00:00Z" }], centre_members: [{ centre_id: CENTRE, user_id: LEADER.id, role: "owner" }] }), "evidence?scope=sample", evidence, LEADER);
  assert.deepEqual([body.scope, body.scopes, body.team], ["sample", ["mine", "sample"], null]);
  assert.equal(body.pack.childCount, 6);
});

test("evidence: a team that cannot be read is an error, never an empty pack", async () => {
  for (const [table, when] of [["stories", undefined], ["child_profiles", undefined], ["centre_members", (ask: { select: string }) => !ask.select.includes("joined_at")]] as const) {
    const server = team();
    server.fail(table, when as never);
    const { result } = await loggedBy(() => get(server, "evidence", evidence, LEADER));
    assert.deepEqual([table, result.status], [table, 500]);
  }
});

test("planning: the team's board counts each child once and leaves out what is private", async () => {
  const { body } = await get(team(), "planning", planning, LEADER);
  assert.deepEqual([body.scope, body.scopes, body.sharing, body.storyCount], ["team", ["team", "mine"], 1, 2]);
  assert.deepEqual(body.board.documentationRadar.map((one: Row) => one.childName).sort(), ["Hēmi", "Isla", "Isla"]);
  assert.deepEqual(body.board.unreviewedStories.map((one: Row) => one.storyId), [id(3), id(1)]);
  assert.equal((await get(team(), "planning?scope=mine", planning, LEADER)).body.storyCount, 1);
  const server = team();
  server.fail("child_profiles");
  assert.equal((await loggedBy(() => get(server, "planning", planning, LEADER))).result.status, 500);
});

test("a term with no calendar is not invented: the last ninety days, and it says so", async () => {
  setClock("2031-05-01T00:00:00Z");
  try {
    const { body } = await get(room({ stories: [story(1, HEMI, "Hēmi", "2031-04-20T01:00:00Z")] }), "evidence", evidence);
    assert.deepEqual([body.period, body.pack.periodLabel, body.pack.storyCount], ["term", "Last 90 days", 1]);
  } finally {
    setClock("2026-12-29T00:42:00Z");
  }
});
void dbTime;
