import { dbTime, loggedBy, person, setClock, startServer, uuid, type Row } from "./fixtures/app-server";
import assert from "node:assert/strict";
import test from "node:test";
import { POST as firstStory } from "../app/api/app/first-story/route";
import { GET as storyPage } from "../app/api/app/stories/[id]/route";
import { POST as keep } from "../app/api/app/stories/keep/route";
import { POST as siteKeep } from "../app/api/stories/keep/route";
import { issuePass, solvePass } from "../lib/auth/human-pass";

/** The first story, put in the account when there is one: whole, once, and not one of the month's three. Made-up people only. */
process.env.STORYLOOP_OFFLINE_WRITER = "1";
for (const name of ["error", "warn", "log", "info"] as const) console[name] = () => {};
setClock("2026-12-29T00:42:00Z");
const PANIA = person(1, "Pania");
const JOSH = person(2, "Josh");
const NOTE = "Māia at the sandpit. She filled the red bucket with the scoop, tipped it out and did it again and again. She said \"more sand\" when it was empty and carried it to the water trough.";

const server = (profile: Row = {}, tables: Record<string, Row[]> = {}) => startServer({ people: [PANIA, JOSH], tables: { profiles: [{ id: PANIA.id, full_name: "Pania", total_stories: 0, stories_this_month: 0, ...profile }], ...tables } });
type Server = ReturnType<typeof server>;
const send = (on: Server, body: unknown, who = PANIA) => on.as(who).post("/api/app/stories/keep", keep, body);
const mine = (on: Server) => on.tables.stories.filter((one) => one.user_id === PANIA.id);

/** A real first story, and what the phone sends to keep it. */
async function first(on: Server, more: Row = {}, n = 1) {
  const { pass: humanPass } = issuePass();
  const { status, body: said } = await on.signedOut.post("/api/app/first-story", firstStory, { observations: NOTE, childName: "Māia", ageGroup: "2-3 years", location: "NZ", observedAt: "2026-12-28T21:42:07.318Z", installId: uuid(n, "1"), humanPass, humanProof: solvePass(humanPass), ...more });
  assert.equal(status, 200, JSON.stringify(said));
  const { story, childName, framework } = said;
  const extras = Object.fromEntries(Object.entries(said).filter(([key]) => !["story", "childName", "framework", "page", "left", "basicDraft"].includes(key)));
  return { said, sent: { note: NOTE, story, framework, at: Date.now(), childName, ageGroup: "2-3 years", observedAt: "2026-12-28T21:42:07.318Z", extras } as Row };
}

test("the story is kept whole: the child, the checks, the next steps and the links come too", async () => {
  const on = server();
  const { said, sent } = await first(on);
  const { status, body } = await send(on, sent);
  assert.deepEqual([status, body.ok, body.already], [200, true, false]);
  const [saved] = mine(on);
  assert.deepEqual([saved.id, saved.child_name, saved.age_group, saved.location, saved.observations, saved.story_text, saved.outcomes, saved.next_steps], [body.storyId, "Māia", "2-3 years", "NZ", NOTE, said.story, said.outcomes, said.nextSteps]);
  const more = saved.metadata as Row;
  assert.deepEqual([more.keptFromDemo, more.inputMethod, more.app, more.followUpStatus, more.observedAt], [true, "demo", "ios", "open", "2026-12-28T21:42:07.318Z"]);
  assert.deepEqual([more.educatorChecks, more.curriculumLinks, more.privacyGuardian], [said.educatorChecks, said.curriculumLinks, said.privacyGuardian]);
  // The page is the one they were already looking at, now with a number.
  const before = said.page.story;
  assert.equal(before.happenedAt, "2026-12-28T21:42:07.318Z", "the day they chose is on it before there is an account");
  assert.deepEqual({ ...body.page.story, id: null, createdAt: null, updatedAt: null }, { ...before, createdAt: null, updatedAt: null });
  assert.deepEqual(body.page.checks, said.page.checks);
  assert.deepEqual(body.page, (await on.as(PANIA).get(`/api/app/stories/${body.storyId}`, storyPage, { params: { id: body.storyId } })).body);
});

test("it is their first story, and not one of the month's three", async () => {
  const on = server();
  await send(on, (await first(on)).sent);
  const [profile] = on.tables.profiles;
  assert.deepEqual([profile.total_stories, profile.stories_this_month, profile.last_story_at, profile.first_story_created_at], [1, 0, dbTime(), dbTime()]);
  const older = server({ total_stories: 0 }, { stories: [{ user_id: PANIA.id, story_text: "An old one, from before stories were counted." }] });
  await send(older, (await first(older)).sent);
  assert.equal(older.tables.profiles[0].first_story_created_at, null, "somebody with stories already has not just written their first");
});

test("the second and the third they wrote on the phone are two of the month's three", async () => {
  const on = server({ stories_this_month: 0 });
  const counted = [];
  for (const n of [1, 2, 3]) {
    const { sent } = await first(on, {}, n);
    assert.equal((await send(on, { ...sent, story: `${sent.story}\n\nNumber ${n}.` })).status, 200);
    counted.push([on.tables.profiles[0].total_stories, on.tables.profiles[0].stories_this_month]);
  }
  assert.deepEqual(counted, [[1, 0], [2, 1], [3, 2]], "the first is a gift, as on the website");
});

test("sent again, or twice at once, it is kept once", async () => {
  const on = server();
  const { sent } = await first(on);
  const { body: one } = await send(on, sent);
  const { body: two } = await send(on, sent);
  assert.deepEqual([two.already, two.storyId, two.page.story.id, mine(on).length], [true, one.storyId, one.storyId, 1]);
  const both = server();
  const again = (await first(both)).sent;
  const answers = await Promise.all([send(both, again), send(both, again), send(both, again)]);
  assert.deepEqual([answers.map((each) => each.status), new Set(answers.map((each) => each.body.storyId)).size, mine(both).length, both.tables.profiles[0].total_stories], [[200, 200, 200], 1, 1, 1]);
});

test("the website and the app know each other's: one kept there is not kept again here", async () => {
  const on = server();
  const { sent } = await first(on);
  const site = await on.as(PANIA).post("/api/stories/keep", siteKeep, sent);
  const { body } = await send(on, sent);
  assert.deepEqual([body.already, body.storyId, mine(on).length], [true, site.body.storyId, 1]);
});

test("the same words in somebody else's account are not theirs to be given", async () => {
  const on = server();
  const { sent } = await first(on);
  const josh = await send(on, sent, JOSH);
  const { body } = await send(on, sent);
  assert.deepEqual([body.already, mine(on).length], [false, 1]);
  assert.notEqual(body.storyId, josh.body.storyId);
});

test("with no curriculum sent it is read from the story, and somebody at home in Aotearoa is never filed under EYLF", async () => {
  const on = server();
  const { sent } = await first(on);
  assert.equal((await send(on, { ...sent, framework: undefined })).body.page.story.framework, "NZ");
});

test("nothing extra is needed, and nothing we do not know is kept", async () => {
  const plain = server();
  const { sent } = await first(plain);
  const { body } = await send(plain, { note: sent.note, story: sent.story, framework: "NZ", at: sent.at });
  assert.deepEqual([body.ok, body.page.story.childName, body.page.story.nextSteps, body.page.checks], [true, null, [], []]);

  const on = server();
  await send(on, { ...sent, childName: "M".repeat(500), extras: {
    learningSummary: "a".repeat(5000), educatorChecks: Array(40).fill("Check this."), curriculumLinks: [{ a: 1 }, 7, "Mana reo | Communication"], outcomes: "Mana reo", nextSteps: ["b".repeat(5000)],
    storyQuality: { score: "ninety", passes: "yes", issues: ["Say who."], html: "<b>" }, privacyGuardian: { status: "<b>", issues: [{ id: "x", label: "L", severity: "high", detail: "d".repeat(5000), html: 1 }, "no"], checks: { a: "b", c: true } },
    writeId: uuid(1, "d"), keptFromDemo: false, isAdmin: true, reviewedAt: "2026-12-01T00:00:00Z", sourceStoryId: uuid(1, "5"),
  } });
  const [saved] = mine(on);
  const more = saved.metadata as Record<string, any>;
  assert.equal((saved.child_name as string).length, 80);
  assert.deepEqual([more.learningSummary.length, more.educatorChecks.length, more.curriculumLinks, saved.outcomes, (saved.next_steps as string[])[0].length], [600, 6, ["Mana reo | Communication"], [], 600]);
  assert.deepEqual(more.storyQuality, { score: null, passes: false, revisionCount: 0, checks: {}, issues: ["Say who."], strengths: [] });
  assert.deepEqual(more.privacyGuardian, { status: "clear", checks: { c: true }, issues: [{ id: "x", label: "L", severity: "high", detail: "d".repeat(600) }] });
  assert.deepEqual([more.writeId, more.keptFromDemo, more.isAdmin, more.reviewedAt, more.sourceStoryId], [undefined, true, undefined, undefined, undefined]);
});

test("a long word from the phone is never cut through the middle of an emoji, which the database would refuse", async () => {
  const on = server();
  const { sent } = await first(on);
  const edge = (max: number) => `${"a".repeat(max - 1)}😀 and more`;
  const { status } = await send(on, { ...sent, childName: edge(80), ageGroup: edge(40), extras: { learningSummary: edge(600), nextSteps: [edge(600)], privacyGuardian: { status: "high", issues: [{ detail: edge(600) }] } } });
  assert.deepEqual([status, (mine(on)[0].metadata as Row).learningSummary], [200, "a".repeat(599)]);
});

test("a story that is too old, too short or not one is not kept, and neither is a fourth in a day", async () => {
  const on = server();
  const { sent } = await first(on);
  for (const more of [{ at: Date.now() - 8 * 86_400_000 }, { at: undefined }, { at: Date.now() + 3_600_000 }, { story: "Short." }, { story: "a".repeat(9000) }, { note: "" }]) {
    const { status, body } = await send(on, { ...sent, ...more });
    assert.deepEqual([status, body], [400, { error: "That story could not be kept.", code: "invalid" }]);
  }
  assert.equal((await send(on, null)).status, 400);
  for (let n = 1; n <= 3; n += 1) assert.equal((await send(on, { ...sent, story: `${sent.story} ${n}` })).status, 200);
  const { status, body } = await send(on, { ...sent, story: `${sent.story} 4` });
  assert.deepEqual([status, body], [429, { error: "Try again tomorrow.", code: "rate_limited" }]);
  assert.equal((await send(on, { ...sent, story: `${sent.story} 1` })).body.already, true, "one already kept is still found");
});

test("signed out, and a database that cannot save it", async () => {
  const on = server();
  const { sent } = await first(on);
  assert.equal((await on.signedOut.post("/api/app/stories/keep", keep, sent)).body.code, "signed_out");
  on.fail("stories", (ask) => ask.method === "POST");
  const { result, log } = await loggedBy(() => send(on, sent));
  assert.deepEqual([result.status, result.body], [500, { error: "That story could not be saved. It is still on this phone. Try again in a minute.", code: "save_failed" }]);
  assert.doesNotMatch(log, /M[āa]ia|sandpit/);
  on.mend();
  assert.equal((await send(on, sent)).body.already, false);
});

test("kept, but its page cannot be made: it is still kept", async () => {
  const on = server();
  const { sent } = await first(on);
  on.fail("family_shares");
  const { body } = await send(on, sent);
  assert.deepEqual([body.ok, typeof body.storyId, body.page], [true, "string", null]);
});
