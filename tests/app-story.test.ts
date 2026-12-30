import { dbTime, loggedBy, person, setClock, startServer, uuid, type Row } from "./fixtures/app-server";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { DELETE, GET } from "../app/api/app/stories/[id]/route";
import { GET as exportAll } from "../app/api/stories/export/route";
import { PATCH as edit } from "../app/api/stories/[id]/route";
import { keepFirstText } from "../lib/app/first-text";

/** One story, everything on its screen, and taking it away. Made-up people only. */
setClock("2026-12-29T00:42:00Z");
const PANIA = person(1, "Pania");
const JOSH = person(2, "Josh");
const LEADER = person(3, "Marama Leader");
const NIKAU = uuid(1, "c");
const ID = uuid(1, "5");
const EARLIER = uuid(2, "5");
const JOSHS = uuid(9, "5");

const NOTE = "Nīkau at the big window. Rain. Said \"it's running down\" and followed one drop with a finger, then the next one. Told Isla to come and look.";
const TEXT = [
  "One drop, then the next", "", "Learning Story",
  "Nīkau stood at the big window and watched the rain. \"It's running down\", Nīkau said, and followed one drop with a finger, then the next one.", "",
  "What learning we noticed", "Nīkau looked closely and stayed with it.", "",
  "Curriculum links", "Mana aotūroa | Exploration: watching closely to find out how water moves.", "",
  "Where to next / Responding", "We can put droppers and trays by the window.", "",
  "Whānau link", "Watch the car windows together on the way home.",
].join("\n");
const WRITER = {
  storyTitle: "One drop, then the next", learningSummary: "Nīkau followed the drops and told a friend.", childVoice: "\"It's running down\"",
  curriculumLinks: ["Mana aotūroa | Exploration: watching closely"], learningDispositions: ["Curiosity"], socialEmotionalLinks: [], culturalConnections: [],
  whanauConnection: "Watch the car windows together.", assumptions: ["No adult's words were written down."], evidenceAnchors: ["Followed one drop with a finger."],
  educatorChecks: ["Check that \"it's running down\" is just how it was said."], pedagogyLinks: [], frameworkEvidence: ["Mana aotūroa: watched how the water moved."],
  storyQuality: { score: 92, passes: true, revisionCount: 0, checks: { evidenceToLearningClear: true }, issues: ["Say who was near."], strengths: ["Keeps the child's words."] },
  privacyGuardian: { status: "clear", issues: [], checks: {} },
  familyQuestion: "What does Nīkau say about the rain at home?", followUpPrompt: "See what happens with a dropper.", inputMethod: "voice", followUpStatus: "open",
  nextStepProgress: [{ text: "Put droppers and trays by the window", status: "tried", note: "Went straight to it." }, { text: "Bring the hose out", status: "planned" }],
  storySettings: { framework: "NZ" },
};
const story = (over: Row = {}): Row => ({
  id: ID, user_id: PANIA.id, child_id: NIKAU, child_name: "Nīkau", age_group: "3-4 years", observations: NOTE, story_text: TEXT, location: "NZ",
  outcomes: ["Mana aotūroa | Exploration"], next_steps: ["Put droppers and trays by the window", "Bring the hose out"], metadata: WRITER, created_at: "2026-12-10T01:00:00Z", updated_at: "2026-12-10T01:00:00Z", ...over,
});
const profile = (over: Row = {}): Row => ({ id: PANIA.id, email: PANIA.email, full_name: "Pania", plan: "educator", subscription_status: "active", ...over });

const room = (tables: Record<string, Row[]> = {}) => startServer({
  people: [PANIA, JOSH, LEADER],
  tables: { profiles: [profile()], child_profiles: [{ id: NIKAU, user_id: PANIA.id, name: "Nīkau" }], stories: [story(), story({ id: JOSHS, user_id: JOSH.id, child_id: null, child_name: "Wren" })], ...tables },
});
const open = (server: ReturnType<typeof room>, id = ID, who = PANIA, query = "") => server.as(who).get(`/api/app/stories/${id}${query}`, GET, { params: { id } });

test("a story comes back whole: its text, its blocks, the note and the names the app draws with", async () => {
  const { status, body, headers } = await open(room());
  assert.equal(status, 200);
  assert.equal(headers.get("cache-control"), "private, no-store");
  const { story: one } = body;
  assert.deepEqual({ id: one.id, title: one.title, childId: one.childId, childName: one.childName, ageGroup: one.ageGroup, framework: one.framework, frameworkName: one.frameworkName },
    { id: ID, title: "One drop, then the next", childId: NIKAU, childName: "Nīkau", ageGroup: "3-4 years", framework: "NZ", frameworkName: "Te Whāriki" });
  assert.equal(one.text, TEXT);
  assert.equal(one.note, NOTE);
  assert.deepEqual(one.blocks.slice(0, 2), [{ kind: "title", text: "One drop, then the next" }, { kind: "heading", text: "Learning Story" }]);
  assert.deepEqual(one.nextSteps, [{ text: "Put droppers and trays by the window", status: "tried", note: "Went straight to it." }, { text: "Bring the hose out", status: "planned", note: null }]);
  assert.equal(one.editedAt, null);
  assert.equal(one.createdAt, dbTime("2026-12-10T01:00:00Z"));
  assert.deepEqual(body.wordsKept, { kept: 1, total: 1, leftOut: [], notInNote: [] });
  assert.deepEqual(body.checks, [{ kind: "check", severity: null, title: null, text: "Check that \"it's running down\" is just how it was said." }]);
  assert.deepEqual(body.family, { shared: false, openLinks: 0, replies: 0, unseenReplies: 0 });
  assert.deepEqual([body.leader, body.centreReview, body.wallCard, body.loopSteps], [{ state: "none" }, null, null, 0]);
  assert.deepEqual(body.made, { parentVersion: null, familyPack: null, translation: null });
  assert.deepEqual(Object.keys(body.ownCheck).sort(), ["items", "looks", "summary"]);
});

test("the day it happened is there beside the day it was written", async () => {
  const wrote = dbTime("2026-12-10T01:00:00Z");
  const when = async (metadata: Row) => { const { story: one } = (await open(room({ stories: [story({ metadata: { ...WRITER, ...metadata } })] }))).body; return [one.happenedAt, one.createdAt]; };
  assert.deepEqual(await when({ observedAt: "2026-12-03T21:15:00.000Z" }), ["2026-12-03T21:15:00.000Z", wrote]);
  assert.deepEqual(await when({}), [wrote, wrote], "nobody said, so it is the day it was written");
  for (const odd of ["last week", "", 7, null, { at: 1 }]) assert.deepEqual(await when({ observedAt: odd }), [wrote, wrote], "and never something that is not a time");
});

test("an Australian story is called by its own curriculum", async () => {
  const { body } = await open(room({ stories: [story({ location: "AU", outcomes: ["EYLF Outcome 4"] })] }));
  assert.deepEqual([body.story.framework, body.story.frameworkName], ["AU", "EYLF"]);
  assert.match(body.layouts[0].text, /\nEYLF links\n/);
});

test("an older story with nothing but its words is still whole", async () => {
  const { status, body } = await open(room({ stories: [story({ metadata: {}, outcomes: null, next_steps: ["Bring the hose out"], observations: null, age_group: "Not stated", child_id: null, child_name: null, location: null })] }));
  assert.equal(status, 200);
  const { story: one } = body;
  assert.deepEqual([one.outcomes, one.curriculumLinks, one.assumptions, one.evidenceAnchors], [[], [], [], []]);
  assert.deepEqual([one.learningSummary, one.familyQuestion, one.educatorReflection, one.reviewChecklist, one.reviewedAt, one.followUpStatus, one.whanauVoice], [null, null, null, null, null, null, null]);
  assert.deepEqual(one.nextSteps, [{ text: "Bring the hose out", status: "planned", note: null }], "no marks yet, so every step is planned");
  assert.equal(one.ageGroup, null, "\"Not stated\" is the writer's word, not an age");
  assert.equal(one.note, "");
  assert.deepEqual([body.wordsKept, body.checks, body.quality], [null, [], null]);
});

// ---- Where each line came from. ----

test("each line of what happened says which piece of the note it came from, and a line the note does not have says nothing", async () => {
  const added = TEXT.replace("then the next one.", "then the next one. The other children cheered and clapped for Nīkau.");
  const { body } = await open(room({ stories: [story({ story_text: added })] }));
  const said = "\"It's running down\", Nīkau said, and followed one drop with a finger, then the next one.";
  assert.deepEqual(body.sources.filter((one: Row) => one.sentence === said), [{ sentence: said, note: "Said \"it's running down\" and followed one drop with a finger, then the next one." }]);
  assert.ok(body.sources.length >= 1 && body.sources.length <= 4, JSON.stringify(body.sources));
  for (const one of body.sources) assert.ok(added.includes(one.sentence) && NOTE.includes(one.note), "each is there to be found, letter for letter");
  assert.doesNotMatch(JSON.stringify(body.sources), /cheered|droppers|looked closely/, "and never the learning, the links or what comes next");
});

test("a story with no note, or with nothing from it, has no lines to show", async () => {
  for (const over of [{ observations: null }, { observations: "" }, { observations: "Wren dug by the fence with a spade." }, { story_text: "Learning Story" }]) assert.deepEqual((await open(room({ stories: [story(over)] }))).body.sources, []);
});

// ---- The words as the writer first gave them. ----

const save = (server: ReturnType<typeof room>, body: Row) => server.as(PANIA).patch(`/api/stories/${ID}`, edit, body, { params: { id: ID } });
const firstText = async (server: ReturnType<typeof room>) => (await open(server)).body.story.firstText;
const CHANGED = TEXT.replace("One drop, then the next", "Rain on the window");

test("the first time somebody changes a story its first words are kept, and never written over", async () => {
  const server = room();
  assert.equal(await firstText(server), null, "nobody has changed it");
  assert.equal((await save(server, { story: CHANGED })).status, 200);
  assert.equal(await firstText(server), TEXT);
  await save(server, { story: `${CHANGED}\n\nThen the sun came out.` });
  assert.equal(await firstText(server), TEXT);
  await save(server, { story: TEXT });
  assert.equal(await firstText(server), null, "gone back to: there is nothing else to go back to");
  await save(server, { story: CHANGED });
  assert.equal(await firstText(server), TEXT, "and still there the next time");
});

test("a tick, a reflection or the same words again is not a change of the words, and does not lose the first ones either", async () => {
  const server = room();
  await save(server, { educatorReflection: "I stood back." });
  await save(server, { story: `${TEXT}\n` });
  assert.equal((server.tables.stories[0].metadata as Row).firstText, undefined);
  await save(server, { story: CHANGED });
  assert.equal(await firstText(server), TEXT);
});

test("a story that was saved before we kept them never says somebody's changed words were the writer's", async () => {
  const older = room({ stories: [story({ metadata: { ...WRITER, editedAt: "2026-12-11T00:00:00.000Z" } })] });
  await save(older, { story: CHANGED });
  assert.equal(await firstText(older), null);
  // One written in the app is newer than this, so words with nothing kept beside them are the writer's, even when they asked for it to be written again.
  const again = room({ stories: [story({ metadata: { ...WRITER, app: "ios", editedAt: "2026-12-11T00:00:00.000Z" } })] });
  await save(again, { story: CHANGED });
  assert.equal(await firstText(again), TEXT);
});

test("a change made on the website keeps no copy of the old words, and afterwards nobody's words are taken for the writer's", async () => {
  const website = (details: Row, next: string) => keepFirstText({ text: TEXT, details }, next, false);
  assert.deepEqual(website({ ...WRITER }, CHANGED), {}, "as it was before the app");
  assert.deepEqual(website({ ...WRITER, app: "ios" }, TEXT), {}, "the same words again");
  assert.deepEqual(website({ ...WRITER, app: "ios", firstText: TEXT }, CHANGED), {}, "kept already, by the app");
  // Written or ticked in the app, changed on the website: only that is written down, and none of the words.
  assert.deepEqual([website({ ...WRITER, app: "ios" }, CHANGED), website({ ...WRITER, asWritten: true }, CHANGED)], [{ asWritten: false }, { asWritten: false }]);
  const since = room({ stories: [story({ metadata: { ...WRITER, app: "ios", asWritten: false, editedAt: "2026-12-11T00:00:00.000Z" } })] });
  await save(since, { story: CHANGED });
  assert.equal(await firstText(since), null);
  assert.match(readFileSync("app/api/stories/[id]/route.ts", "utf8"), /\.\.\.keepFirstText\(.*, appPlatform\(request\.headers\) === "ios"\),/);
});

test("two changes at once keep the same first words", async () => {
  const server = room();
  await Promise.all([save(server, { story: CHANGED }), save(server, { story: `${CHANGED} Twice.` })]);
  assert.equal(await firstText(server), TEXT);
});

test("the first words are not in the file of everything they wrote", async () => {
  const server = room();
  await save(server, { story: CHANGED });
  for (const format of ["txt", "csv"]) {
    const { status, text } = await server.as(PANIA).get(`/api/stories/export?format=${format}`, exportAll);
    assert.deepEqual([status, text.includes("Rain on the window"), text.includes("One drop, then the next")], [200, true, false], format);
  }
});

// ---- Who may see it. ----

test("somebody else's story is not found, the same as one that never was, and nothing about it is said", async () => {
  const server = room();
  for (const id of [JOSHS, uuid(77, "5")]) {
    const { status, body } = await open(server, id);
    assert.deepEqual([status, body], [404, { error: "We could not find that story.", code: "not_found" }]);
  }
});

test("something that is not an id never reaches the database", async () => {
  const server = room();
  const { status, body } = await open(server, "Nīkau's story");
  assert.deepEqual([status, body.code], [404, "not_found"]);
  assert.ok(!server.asked.some((ask) => ask.table === "stories"));
});

test("signed out, and an account that has been turned off", async () => {
  const server = room({ profiles: [profile({ is_active: false })] });
  const nobody = await server.signedOut.get(`/api/app/stories/${ID}`, GET, { params: { id: ID } });
  assert.deepEqual([nobody.status, nobody.body.code], [401, "signed_out"]);
  const off = await open(server);
  assert.deepEqual([off.status, off.body.code], [403, "account_off"]);
});

for (const table of ["stories", "family_shares", "family_links", "family_replies", "story_checks", "centre_story_reviews", "wall_cards"]) {
  test(`when ${table} cannot be read the answer is an error, never "there is none"`, async () => {
    const server = room();
    server.fail(table, (ask) => ask.method === "GET");
    const { result, log } = await loggedBy(() => open(server));
    assert.deepEqual([result.status, result.body], [500, { error: "Something went wrong. Try again in a minute.", code: "failed" }]);
    assert.doesNotMatch(log, /Nīkau/, "no child's name in our log");
  });
}

// ---- What stands around it. ----

test("a privacy flag that is serious comes first, then the writer's checks, then the softer ones", async () => {
  const privacyGuardian = { status: "high", checks: {}, issues: [
    { id: "physical-safety-incident", label: "Physical safety or conflict moment", severity: "review", detail: "Look at this beside your incident process." },
    { id: "sensitive-family-detail", label: "Sensitive family or health detail", severity: "high", detail: "Take the private part out first." },
  ] };
  const { body } = await open(room({ stories: [story({ metadata: { ...WRITER, privacyGuardian } })] }));
  assert.deepEqual(body.checks.map((check: Row) => [check.kind, check.severity, check.title]), [
    ["privacy", "high", "Sensitive family or health detail"], ["check", null, null], ["privacy", "review", "Physical safety or conflict moment"],
  ]);
});

test("the family: links that still open, and replies not read yet", async () => {
  const link = (n: number, over: Row = {}): Row => ({ id: uuid(n, "f"), user_id: PANIA.id, child_id: NIKAU, label: "Nana", token_hash: `h${n}`, expires_at: "2027-12-01T00:00:00Z", ...over });
  const reply = (n: number, over: Row = {}): Row => ({ id: uuid(n, "e"), link_id: uuid(1, "f"), story_id: ID, child_id: NIKAU, user_id: PANIA.id, body: "Nīkau does this in the bath.", ...over });
  const { body } = await open(room({
    family_shares: [{ story_id: ID, child_id: NIKAU, user_id: PANIA.id }],
    family_links: [link(1), link(2), link(3, { revoked_at: "2026-12-20T00:00:00Z" }), link(4, { expires_at: "2026-12-01T00:00:00Z" })],
    family_replies: [reply(1, { seen_at: "2026-12-12T00:00:00Z" }), reply(2)],
  }));
  assert.deepEqual(body.family, { shared: true, openLinks: 2, replies: 2, unseenReplies: 1 });
});

test("what her leader said, from the newest link", async () => {
  const check = (n: number, over: Row): Row => ({ id: uuid(n, "d"), story_id: ID, user_id: PANIA.id, token_hash: `t${n}`, expires_at: "2026-12-30T00:00:00Z", ...over });
  const { body } = await open(room({ story_checks: [
    check(1, { created_at: "2026-12-11T00:00:00Z", revoked_at: "2026-12-12T00:00:00Z" }),
    check(2, { created_at: "2026-12-12T00:00:00Z", status: "changes", leader_name: "Marama", comment: "Say who was beside them.", opened_at: "2026-12-13T00:00:00Z", decided_at: "2026-12-13T00:05:00Z" }),
  ] }));
  assert.deepEqual(body.leader, { state: "answered", opened: true, decision: "changes", leaderName: "Marama", comment: "Say who was beside them.", sentAt: dbTime("2026-12-12T00:00:00Z"), decidedAt: dbTime("2026-12-13T00:05:00Z"), expiresAt: dbTime("2026-12-30T00:00:00Z") });
});

test("the centre's note shows as new once, and opening one story does not mark another as read", async () => {
  const review = (story_id: string): Row => ({ centre_id: uuid(1, "9"), story_id, author_id: PANIA.id, reviewer_id: LEADER.id, status: "note", note: "Lovely. Add the time of day.", updated_at: "2026-12-14T00:00:00Z" });
  const server = room({ stories: [story(), story({ id: EARLIER })], centres: [{ id: uuid(1, "9"), name: "Rimu Street Kindergarten", created_by: LEADER.id }], centre_story_reviews: [review(ID), review(EARLIER)] });
  const first = await open(server);
  assert.deepEqual(first.body.centreReview, { status: "note", note: "Lovely. Add the time of day.", reviewer: "Marama", at: dbTime("2026-12-14T00:00:00Z"), centreName: "Rimu Street Kindergarten", seen: false });
  assert.equal((await open(server)).body.centreReview.seen, true);
  assert.equal(server.tables.centre_story_reviews.find((row) => row.story_id === EARLIER)?.author_seen_at, null);
});

test("the newest wall card made from it, with the address that is printed", async () => {
  const card = (n: number, over: Row): Row => ({ id: uuid(n, "7"), user_id: PANIA.id, code: `ABCDEFGHJ${n}`, card: {}, source_story_id: ID, expires_at: "2027-03-20T00:00:00Z", ...over });
  const { body } = await open(room({ wall_cards: [card(2, { created_at: "2026-12-11T00:00:00Z", status: "revoked" }), card(3, { created_at: "2026-12-12T00:00:00Z", status: "published" })] }));
  assert.deepEqual(body.wallCard, { id: uuid(3, "7"), code: "ABCDEFGHJ3", status: "published", expiresAt: dbTime("2027-03-20T00:00:00Z"), url: "https://storyloop.space/w/ABCDEFGHJ3" });
});

test("a story that follows on from an earlier one says how many steps there are", async () => {
  const { body } = await open(room({ stories: [story({ metadata: { ...WRITER, sourceStoryId: EARLIER } }), story({ id: EARLIER, created_at: "2026-12-01T01:00:00Z" })] }));
  assert.equal(body.loopSteps, 2);
});

// ---- What the plan opens. ----

test("on the free plan the extras are closed and the story is all there", async () => {
  const { body } = await open(room({ profiles: [profile({ plan: "free", subscription_status: "free" })] }));
  assert.equal(body.story.text, TEXT);
  assert.deepEqual([body.layouts, body.quality], [[], null]);
  assert.deepEqual(body.access, { layouts: false, wallCards: false, familyPack: false, assistant: false, familyTranslation: false, familyVoice: false, quality: false });
});

test("on Educator there are four layouts, named by what they are", async () => {
  const { body, text } = await open(room());
  assert.deepEqual(body.layouts.map((layout: Row) => [layout.key, layout.label]), [["story", "Story layout"], ["portfolio", "Portfolio layout"], ["short", "Short update"], ["family", "Family update"]]);
  assert.deepEqual(Object.keys(body.layouts[0]).sort(), ["description", "key", "label", "text"]);
  assert.doesNotMatch(text, /storypark|\beduca\b|kinderloop|brightwheel/i, "no other company's name leaves the server");
  assert.deepEqual([body.access.layouts, body.access.familyTranslation, body.access.quality], [true, false, false]);
});

test("an educator covered by their centre has what the centre's plan opens", async () => {
  const { body } = await open(room({
    profiles: [profile({ plan: "free", subscription_status: "free" }), { id: LEADER.id, email: LEADER.email, full_name: "Marama Leader", plan: "centre_starter", subscription_status: "active" }],
    centres: [{ id: uuid(1, "9"), name: "Rimu Street Kindergarten", created_by: LEADER.id }],
    centre_members: [{ centre_id: uuid(1, "9"), user_id: PANIA.id }, { centre_id: uuid(1, "9"), user_id: LEADER.id, role: "owner" }],
  }));
  assert.ok(Object.values(body.access).every((one) => one === true), JSON.stringify(body.access));
  assert.deepEqual(body.quality, { score: 92, strengths: ["Keeps the child's words."], issues: ["Say who was near."] });
});

// ---- Taking a story away. ----

const CENTRE = uuid(1, "9");
/** A story with everything that can stand around one: shared, answered twice, on a wall, and a child's own words. */
const full = (over: Record<string, Row[]> = {}) => room({
  profiles: [profile({ stories_this_month: 2, total_stories: 9 })],
  stories: [story(), story({ id: EARLIER }), story({ id: JOSHS, user_id: JOSH.id, child_id: null, child_name: "Wren" })],
  centres: [{ id: CENTRE, name: "Rimu Street Kindergarten", created_by: LEADER.id }],
  family_links: [{ id: uuid(1, "f"), user_id: PANIA.id, child_id: NIKAU, label: "Nana", token_hash: "h", expires_at: "2027-12-01T00:00:00Z" }],
  family_shares: [{ story_id: ID, child_id: NIKAU, user_id: PANIA.id }, { story_id: EARLIER, child_id: NIKAU, user_id: PANIA.id }],
  family_replies: [1, 2, 3].map((n) => ({ id: uuid(n, "e"), link_id: uuid(1, "f"), story_id: n === 3 ? EARLIER : ID, child_id: NIKAU, user_id: PANIA.id, body: "They do this in the bath." })),
  story_checks: [{ id: uuid(1, "d"), story_id: ID, user_id: PANIA.id, token_hash: "t", status: "changes", comment: "Say who was beside them.", expires_at: "2026-12-30T00:00:00Z" }],
  centre_story_reviews: [{ centre_id: CENTRE, story_id: ID, author_id: PANIA.id, reviewer_id: LEADER.id, status: "note", note: "Lovely." }],
  wall_cards: [{ id: uuid(1, "7"), user_id: PANIA.id, code: "ABCDEFGHJ2", card: {}, source_story_id: ID, status: "published", expires_at: "2027-03-20T00:00:00Z" }],
  child_voice_notes: [{ id: uuid(1, "8"), user_id: PANIA.id, child_id: NIKAU, words: "it's running down", story_id: ID }],
  ...over,
});
const ask = (server: ReturnType<typeof room>, id = ID) => open(server, id, PANIA, "?deleting=1");
const remove = (server: ReturnType<typeof room>, id: string, who = PANIA) => server.as(who).delete(`/api/app/stories/${id}`, DELETE, { params: { id } });

test("before a story goes, the question names everything that goes with it", async () => {
  const { status, body } = await ask(full());
  assert.equal(status, 200);
  assert.deepEqual(body, {
    title: "Delete this story?",
    body: "The story goes for good, and so does the note you wrote it from. Nīkau's family will not see it any more. These go too: 2 replies from the family, your leader's note and the note from your centre. Its wall card stops working, everywhere it is printed.",
    goes: { familyShare: true, familyReplies: 2, leaderLink: true, leaderNote: true, centreNote: true, wallCard: true },
    buttons: { go: "Delete the story", keep: "Keep it" },
  });
});

test("a story nobody else has seen takes nothing else with it, and says so", async () => {
  const { body } = await ask(room());
  assert.equal(body.body, "The story goes for good, and so does the note you wrote it from. Nothing else changes.");
  assert.deepEqual(body.goes, { familyShare: false, familyReplies: 0, leaderLink: false, leaderNote: false, centreNote: false, wallCard: false });
});

test("a link their leader has not answered, one reply, and a free account: each said as it is", async () => {
  const { body } = await ask(full({
    profiles: [profile({ plan: "free", subscription_status: "free" })],
    family_replies: [{ id: uuid(1, "e"), link_id: uuid(1, "f"), story_id: ID, child_id: NIKAU, user_id: PANIA.id, body: "They do this in the bath." }],
    story_checks: [{ story_id: ID, user_id: PANIA.id, token_hash: "t", expires_at: "2026-12-30T00:00:00Z" }],
    centre_story_reviews: [], wall_cards: [],
  }));
  assert.equal(body.body, "The story goes for good, and so does the note you wrote it from. Nīkau's family will not see it any more. This goes too: 1 reply from the family. The link you sent your leader stops working. It does not give you a free story back.");
});

test("a deleted story goes with its share, its replies and its answers, and nobody else's work is touched", async () => {
  const server = full();
  const { status, body } = await remove(server, ID);
  assert.deepEqual([status, body], [200, { ok: true }]);
  const { tables } = server;
  assert.deepEqual(tables.stories.map((one) => one.id), [EARLIER, JOSHS]);
  assert.deepEqual(tables.family_shares.map((one) => one.story_id), [EARLIER]);
  assert.deepEqual(tables.family_replies.map((one) => one.id), [uuid(3, "e")], "a reply nobody could see again is not kept behind their back");
  assert.deepEqual([tables.story_checks.length, tables.centre_story_reviews.length], [0, 0]);
  assert.equal(tables.wall_cards[0].status, "revoked", "the printed code stops working");
  assert.equal(tables.child_voice_notes.length, 1, "what the child said is the child's, and stays");
  assert.equal(tables.family_links.length, 1, "the family's link still opens their other stories");
  assert.deepEqual([tables.profiles[0].stories_this_month, tables.profiles[0].total_stories], [2, 9], "a story written is a story used");
});

test("the note it was written from goes too, wherever it was kept", async () => {
  // Caught in the morning, written up later: by the number the app keeps with the story, or, for one written before that or on the website, by its very words.
  const [byNumber, byWords, otherWords, waiting, joshs] = [1, 2, 3, 4, 9].map((n) => uuid(n, "9"));
  const caught = (id: string, over: Row = {}): Row => ({ id, user_id: PANIA.id, child_id: NIKAU, child_name: "Nīkau", note: NOTE, status: "story_ready", ...over });
  const server = full({
    stories: [story({ metadata: { ...WRITER, momentId: byNumber } }), story({ id: EARLIER }), story({ id: JOSHS, user_id: JOSH.id, child_id: null, child_name: "Wren" })],
    daily_captures: [
      caught(byNumber, { note: "Nīkau at the window. Mum was crying at the gate.", status: "captured" }), caught(byWords, { note: ` ${NOTE}\n` }), caught(otherWords, { note: "Nīkau put his gumboots on the wrong feet." }),
      caught(waiting, { status: "captured" }), caught(joshs, { user_id: JOSH.id, child_id: null }),
    ],
    assistant_edits: [
      { id: uuid(1, "a"), user_id: PANIA.id, story_id: ID, instruction: "Take out the part about Mum", before_text: "Mum was crying at the gate.", after_text: "They said goodbye.", change_summary: "Took out Mum.", accepted: true },
      { id: uuid(2, "a"), user_id: PANIA.id, story_id: EARLIER, instruction: "Shorter", before_text: "Another story.", accepted: true },
    ],
  });
  assert.equal((await remove(server, ID)).status, 200);
  assert.deepEqual(server.tables.daily_captures.map((one) => one.id), [otherWords, waiting, joshs], "one still waiting is not a story yet, and stays");
  const [edit, other] = server.tables.assistant_edits;
  assert.deepEqual([edit.before_text, edit.after_text, edit.change_summary, edit.instruction, edit.accepted], [null, null, null, "", true], "the words go; that it was used this month does not");
  assert.equal(other.before_text, "Another story.");
});

test("if the note it was written from cannot be taken away, the story is still there to try again", async () => {
  for (const table of ["daily_captures", "assistant_edits"]) {
    const server = full({ daily_captures: [{ id: uuid(1, "9"), user_id: PANIA.id, note: NOTE, status: "story_ready" }] });
    server.fail(table, (one) => one.method !== "GET");
    const { result } = await loggedBy(() => remove(server, ID));
    assert.deepEqual([table, result.status, result.body.code, server.tables.stories.length], [table, 500, "failed", 3]);
  }
});

test("somebody else's story cannot be asked about or deleted", async () => {
  const server = full();
  for (const { status, body } of [await ask(server, JOSHS), await remove(server, JOSHS), await remove(server, uuid(77, "5")), await remove(server, "not-an-id")]) {
    assert.deepEqual([status, body.code], [404, "not_found"]);
  }
  assert.equal(server.tables.stories.length, 3);
  assert.equal(server.tables.wall_cards[0].status, "published");
});

test("if the wall card cannot be taken down, nothing is deleted", async () => {
  const server = full();
  server.fail("wall_cards", (one) => one.method === "PATCH");
  const { result } = await loggedBy(() => remove(server, ID));
  assert.deepEqual([result.status, result.body.code], [500, "failed"]);
  assert.equal(server.tables.stories.length, 3);
});

test("the question is an error when it cannot be sure what goes", async () => {
  const server = full();
  server.fail("family_replies");
  const { result } = await loggedBy(() => ask(server));
  assert.deepEqual([result.status, result.body.code], [500, "failed"]);
});
