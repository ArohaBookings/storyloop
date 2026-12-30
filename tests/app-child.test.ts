import { dbTime, loggedBy, person, setClock, startServer, uuid, type Row } from "./fixtures/app-server";
import assert from "node:assert/strict";
import test from "node:test";
import { GET as oneChild } from "../app/api/app/children/[id]/route";
import { POST as named } from "../app/api/app/children/named/route";
import { GET as passport } from "../app/api/app/children/[id]/passport/route";
import { GET as term } from "../app/api/app/children/[id]/term/route";
import { POST as handover } from "../app/api/app/children/[id]/transition-pack/route";
import { GET as oneStory } from "../app/api/app/stories/[id]/route";
import { POST as search } from "../app/api/app/stories/search/route";
import { GET as passportFile } from "../app/api/passport/[childId]/route";

/** One child: their page, their term, and what their family would take away. Made-up people only. */
setClock("2026-12-29T00:42:00Z"); // 1:42 pm on Tuesday 29 December in New Zealand
const PANIA = person(1, "Pania");
const JOSH = person(2, "Josh");
const [HEMI, ISLA, JOSHS_HEMI] = [1, 2, 9].map((n) => uuid(n, "c"));
const id = (n: number) => uuid(n, "5");

const story = (n: number, childId: string | null, name: string, at: string, over: Row = {}): Row => ({
  id: id(n), user_id: PANIA.id, child_id: childId, child_name: name, location: "NZ", observations: `${name} pegged the tea towels on the line. Said "too windy" and held on.`,
  story_text: `Pegging out ${n}\n\nLearning Story\n${name} pegged the tea towels on the line.`, next_steps: ["Leave the peg basket by the line. Let them hang what they like."],
  metadata: { storyTitle: `Pegging out ${n}`, learningSummary: `${name} worked out which pegs hold.`, learningDispositions: ["Perseverance"] }, created_at: at, ...over,
});
const room = (over: Record<string, Row[]> = {}, plan = "educator_pro") => startServer({
  people: [PANIA, JOSH],
  tables: {
    profiles: [{ id: PANIA.id, email: PANIA.email, full_name: "Pania", plan, subscription_status: "active", story_preferences: { defaultFramework: "NZ" } }],
    child_profiles: [
      { id: HEMI, user_id: PANIA.id, name: "Hēmi", age_group: "4-5 years", interests: ["pegs"], notes: "Likes to finish.\nAsk before you help.", whanau_aspirations: "We hope he keeps asking why.", home_languages: ["Te reo Māori", "English"], voice_consent_at: "2026-11-03T02:12:00Z", created_at: "2026-10-01T00:00:00Z" },
      { id: ISLA, user_id: PANIA.id, name: "Isla" },
      { id: JOSHS_HEMI, user_id: JOSH.id, name: "Hēmi" },
    ],
    stories: [story(1, HEMI, "Hēmi", "2026-10-20T01:00:00Z"), story(2, null, "Hemi", "2026-11-20T01:00:00Z"), story(3, HEMI, "Hēmi", "2026-12-10T01:00:00Z"), story(4, ISLA, "Isla", "2026-12-11T01:00:00Z"), story(90, JOSHS_HEMI, "Hēmi", "2026-12-12T01:00:00Z", { user_id: JOSH.id })],
    ...over,
  },
});
type Room = ReturnType<typeof room>;
const see = (server: Room, child = HEMI) => server.as(PANIA).get(`/api/app/children/${child}`, oneChild, { params: { id: child } });

test("a child's page: who they are, their stories, and the last thing written down about them", async () => {
  const { status, body } = await see(room());
  assert.equal(status, 200);
  assert.deepEqual(body.child, {
    id: HEMI, name: "Hēmi", ageGroup: "4-5 years", interests: ["pegs"], developmentalFocus: null, notes: "Likes to finish.\nAsk before you help.", whanauAspirations: "We hope he keeps asking why.",
    homeLanguages: ["Te reo Māori", "English"], createdAt: dbTime("2026-10-01T00:00:00Z"), updatedAt: dbTime("2026-12-29T00:42:00Z"),
  });
  assert.equal(body.storyCount, 3, "with the older one that only says \"Hemi\", and not next door's Hēmi");
  assert.deepEqual(body.stories.map((one: Row) => one.id), [id(3), id(2), id(1)]);
  assert.deepEqual(body.lastTime, { storyId: id(3), at: dbTime("2026-12-10T01:00:00Z"), saw: "Hēmi pegged the tea towels on the line.", plan: "Leave the peg basket by the line." });
  assert.deepEqual([body.nextCursor, body.notesWaiting, body.unseenReplies], [null, [], 0]);
  assert.deepEqual(body.words, { count: 0, consentAt: dbTime("2026-11-03T02:12:00Z") });
  assert.deepEqual(body.access, { words: true, passport: true, transitionPack: true, threads: true, termReport: true });
});

test("last time is the day it happened, not the day it was written up", async () => {
  const { body } = await see(room({ stories: [story(3, HEMI, "Hēmi", "2026-12-10T01:00:00Z", { metadata: { observedAt: "2026-12-03T01:00:00.000Z" } })] }));
  assert.equal(body.lastTime.at, "2026-12-03T01:00:00.000Z");
});

test("a child nobody has written about", async () => {
  const { body } = await see(room({ stories: [] }));
  assert.deepEqual([body.storyCount, body.stories, body.lastTime], [0, [], null]);
});

test("what a delete would take with it is counted, so the question can be honest", async () => {
  const link = (n: number, over: Row = {}): Row => ({ id: uuid(n, "f"), user_id: PANIA.id, child_id: HEMI, token_hash: `h${n}`, expires_at: "2027-12-01T00:00:00Z", ...over });
  const reply = (n: number, over: Row = {}): Row => ({ link_id: uuid(1, "f"), story_id: id(3), child_id: HEMI, user_id: PANIA.id, body: `At home too ${n}.`, ...over });
  const { body } = await see(room({
    family_links: [link(1), link(2, { revoked_at: "2026-12-01T00:00:00Z" }), link(3, { child_id: ISLA })],
    family_replies: [reply(1), reply(2, { seen_at: "2026-12-20T00:00:00Z" }), reply(3, { child_id: ISLA, story_id: id(4) })],
    child_voice_notes: [{ user_id: PANIA.id, child_id: HEMI, words: "too windy" }, { user_id: PANIA.id, child_id: ISLA, words: "mine" }],
  }));
  assert.deepEqual(body.deleting, { storiesKept: 3, familyLinks: 1, familyReplies: 2, words: 1 });
  assert.deepEqual([body.unseenReplies, body.words.count], [1, 1]);
});

test("notes waiting for this child, by the profile or by the name alone", async () => {
  const note = (over: Row): Row => ({ user_id: PANIA.id, note: "Hung the socks in pairs.", observed_at: "2026-12-28T22:20:03Z", ...over });
  const { body } = await see(room({ daily_captures: [note({ id: uuid(1, "9"), child_id: HEMI, child_name: "Hēmi" }), note({ id: uuid(2, "9"), child_name: "Hemi", status: "planned", observed_at: "2026-12-27T22:20:03Z" }), note({ child_id: ISLA }), note({ child_id: HEMI, status: "archived" }), note({ child_name: "Hēmi", user_id: JOSH.id })] }));
  assert.deepEqual(body.notesWaiting, [
    { id: uuid(1, "9"), note: "Hung the socks in pairs.", status: "captured", observedAt: dbTime("2026-12-28T22:20:03Z") },
    { id: uuid(2, "9"), note: "Hung the socks in pairs.", status: "planned", observedAt: dbTime("2026-12-27T22:20:03Z") },
  ]);
});

test("a child who is not theirs is not found, on every one of these", async () => {
  for (const [route, tail] of [[oneChild, ""], [term, "/term"], [passport, "/passport"]] as const) for (const child of [JOSHS_HEMI, "Hēmi"]) {
    const { status, body } = await room().as(PANIA).get(`/api/app/children/${child}${tail}`, route, { params: { id: child } });
    assert.deepEqual([status, body], [404, { error: "We could not find that child.", code: "not_found" }], `${tail} ${child}`);
  }
});

for (const table of ["child_profiles", "stories", "daily_captures", "family_links", "family_replies", "child_voice_notes"]) {
  test(`a child's page is an error when ${table} cannot be read`, async () => {
    const server = room();
    server.fail(table);
    const { result, log } = await loggedBy(() => see(server));
    assert.deepEqual([result.status, result.body.code], [500, "failed"]);
    assert.doesNotMatch(log, /H[ēe]mi/);
  });
}

// ---- A child who is only a name in stories. ----

const ask = (server: Room, body: unknown) => server.as(PANIA).post("/api/app/children/named", named, body);
/** Two stories about Ari, whom nobody has saved. */
const withAri = (over: Record<string, Row[]> = {}) => room({ stories: [
  story(1, HEMI, "Hēmi", "2026-10-20T01:00:00Z"), story(5, null, "ari", "2026-11-05T01:00:00Z", { age_group: "2-3 years" }), story(6, null, "Ari", "2026-12-06T01:00:00Z", { age_group: "3-4 years" }),
  story(7, null, "Kit", "2026-12-08T01:00:00Z"), story(91, null, "Ari", "2026-12-07T01:00:00Z", { user_id: JOSH.id }),
], ...over });

test("a child who is only a name has a page too: every part of the same answer, and no number for the child", async () => {
  const server = withAri({ daily_captures: [{ id: uuid(1, "9"), user_id: PANIA.id, child_name: "Ari", note: "Ari poured the tea.", observed_at: "2026-12-28T22:20:03Z" }, { user_id: PANIA.id, child_id: HEMI, note: "Hung the socks in pairs." }, { user_id: PANIA.id, child_name: "Kit", note: "Kit is another name nobody saved." }] });
  const { status, body } = await ask(server, { name: " ARI " });
  assert.equal(status, 200);
  assert.deepEqual(body.child, {
    id: null, name: "Ari", ageGroup: "3-4 years", interests: [], developmentalFocus: null, notes: null, whanauAspirations: null, homeLanguages: [], createdAt: dbTime("2026-11-05T01:00:00Z"), updatedAt: dbTime("2026-12-06T01:00:00Z"),
  }, "the name and the age as their newest story has them, from their first story to their last");
  assert.deepEqual([body.storyCount, body.stories.map((one: Row) => one.id), body.nextCursor], [2, [id(6), id(5)], null]);
  assert.deepEqual(body.lastTime, { storyId: id(6), at: dbTime("2026-12-06T01:00:00Z"), saw: "Ari pegged the tea towels on the line.", plan: "Leave the peg basket by the line." });
  assert.deepEqual(body.notesWaiting, [{ id: uuid(1, "9"), note: "Ari poured the tea.", status: "captured", observedAt: dbTime("2026-12-28T22:20:03Z") }]);
  assert.deepEqual([body.unseenReplies, body.words, body.deleting], [0, { count: 0, consentAt: null }, { storiesKept: 2, familyLinks: 0, familyReplies: 0, words: 0 }]);
  const saved = (await see(server)).body;
  assert.deepEqual([Object.keys(body), Object.keys(body.child)], [Object.keys(saved), Object.keys(saved.child)]);
});

test("a name that has been saved since is that child's own page", async () => {
  const { body } = await ask(room(), { name: "hemi" });
  assert.deepEqual(body, (await see(room())).body);
});

test("a name two saved children share is refused plainly, and nobody's story is shown", async () => {
  const two = room({ child_profiles: [{ id: HEMI, user_id: PANIA.id, name: "Mia" }, { id: ISLA, user_id: PANIA.id, name: "Mīa" }], stories: [story(1, null, "Mia", "2026-12-01T01:00:00Z"), story(2, HEMI, "Mia", "2026-12-02T01:00:00Z")] });
  const { status, body } = await ask(two, { name: "Mia" });
  assert.deepEqual([status, body], [409, { error: "More than one of your children is called Mia. Choose the one you mean.", code: "which_child" }]);
});

test("a child who was renamed keeps their own stories: the next Tama's page has only the next Tama's", async () => {
  const server = room({ child_profiles: [{ id: HEMI, user_id: PANIA.id, name: "Tama T" }], stories: [story(1, HEMI, "Tama", "2026-11-01T01:00:00Z"), story(2, null, "Tama", "2026-12-01T01:00:00Z")] });
  assert.deepEqual((await ask(server, { name: "Tama" })).body.stories.map((one: Row) => one.id), [id(2)]);
});

test("a page of fifty stories goes on where the search by name goes on", async () => {
  const server = room({ stories: Array.from({ length: 53 }, (_, n) => story(1000 + n, null, "Ari", dbTime(Date.parse("2026-12-01T00:00:00Z") + n * 60_000))) });
  const { body } = await ask(server, { name: "Ari" });
  assert.deepEqual([body.storyCount, body.stories.length], [53, 50]);
  const rest = await server.as(PANIA).post("/api/app/stories/search", search, { name: "Ari", cursor: body.nextCursor });
  assert.deepEqual([rest.body.stories.map((one: Row) => one.id), rest.body.nextCursor], [[id(1002), id(1001), id(1000)], null]);
});

test("a name that is on no story of theirs is not found, and no name at all is not a question", async () => {
  for (const name of ["Zed", "Ar"]) assert.deepEqual(await ask(withAri(), { name }).then(({ status, body }) => [status, body]), [404, { error: "We could not find that child.", code: "not_found" }], name);
  for (const body of [{}, { name: "  " }, { name: 7 }, null, []]) assert.deepEqual(await ask(withAri(), body).then((said) => [said.status, said.body]), [400, { error: "Which child?", code: "invalid" }], JSON.stringify(body));
});

test("a page by name needs a sign-in, and is an error when any part of it cannot be read", async () => {
  const nobody = await withAri().signedOut.post("/api/app/children/named", named, { name: "Ari" });
  assert.deepEqual([nobody.status, nobody.body.code], [401, "signed_out"]);
  for (const table of ["child_profiles", "stories", "daily_captures", "family_replies"]) {
    const server = withAri();
    server.fail(table);
    const { result, log } = await loggedBy(() => ask(server, { name: "Ari" }));
    assert.deepEqual([table, result.status, result.body.code], [table, 500, "failed"]);
    assert.doesNotMatch(JSON.stringify(server.asked.map((one) => [one.table, one.select, one.where])) + log, /\bari\b/i, "their name is in no address and not in our log");
  }
});

// ---- What they said, what was planned, and what the family wrote back. ----

/** Both pages have these: Hēmi is saved, and Ari is only a name. */
const BOTH: Array<[string, string | null, string, (server: Room) => ReturnType<typeof see>]> = [["a saved child", HEMI, "Hēmi", (server) => see(server)], ["only a name", null, "Ari", (server) => ask(server, { name: "Ari" })]];
const said = (n: number, childId: string | null, name: string, at: string, childVoice: unknown, text: string, over: Row = {}) => story(n, childId, name, at, { story_text: `Pegging out\n\nLearning Story\n${text}`, metadata: { childVoice }, ...over });

for (const [who, childId, name, page] of BOTH) {
  test(`${who}: their own words are what is inside the quote marks, newest first by the day it happened`, async () => {
    const { body } = await page(room({ stories: [
      said(1, childId, name, "2026-12-20T01:00:00Z", `${name} said "too windy," and then “I holded it!” when the peg flew off.`, `"Too windy," said ${name}. The peg flew off. "I holded it!"`, { metadata: { childVoice: `${name} said "too windy," and then “I holded it!” when the peg flew off.`, observedAt: "2026-12-02T12:30:00.000Z" } }),
      said(2, childId, name, "2026-12-10T01:00:00Z", `${name} said "mine".`, `"Mine", said ${name}.`),
      said(3, childId, name, "2026-12-11T01:00:00Z", `${name} called it their stopper.`, "A stopper."),
      said(4, childId, name, "2026-12-12T01:00:00Z", "", "Nothing was said."), said(5, childId, name, "2026-12-13T01:00:00Z", 7, "Nothing was said."),
      said(90, null, name, "2026-12-14T01:00:00Z", `${name} said "next door".`, `"Next door", said ${name}.`, { user_id: JOSH.id }),
    ] }));
    assert.deepEqual(body.quotes, [{ words: "mine", storyId: id(2), day: "2026-12-10" }, { words: "too windy", storyId: id(1), day: "2026-12-03" }, { words: "I holded it!", storyId: id(1), day: "2026-12-03" }],
      "half past one in the morning on the 3rd in New Zealand; what a grown-up wrote round the words is not theirs");
  });

  test(`${who}: words an educator has put right or taken out of the story are not still shown as theirs`, async () => {
    const { body } = await page(room({ stories: [said(1, childId, name, "2026-12-10T01:00:00Z", `${name} said "I held it".`, `"I holded it", said ${name}.`), said(2, childId, name, "2026-12-11T01:00:00Z", `${name} said "can't reach".`, `"Can’t reach!" said ${name}.`)] }));
    assert.deepEqual(body.quotes.map((one: Row) => one.words), ["can't reach"], "and a comma, a capital or another kind of apostrophe is no difference");
  });

  test(`${who}: twenty of their words at most, and forty next steps`, async () => {
    const { body } = await page(room({ stories: Array.from({ length: 30 }, (_, n) => said(100 + n, childId, name, dbTime(Date.parse("2026-12-01T00:00:00Z") + n * 60_000), `${name} said "peg ${n}".`, `"Peg ${n}", said ${name}.`, { next_steps: ["Leave the pegs out", "Bring the sheets"] })) }));
    assert.deepEqual([body.quotes.length, body.quotes[0].words, body.nextSteps.length, body.nextSteps[0].storyId], [20, "peg 29", 40, id(129)]);
  });

  test(`${who}: each next step says whose place in that story's list it has, so it can be marked from here`, async () => {
    const server = room({ stories: [
      story(1, childId, name, "2026-12-10T01:00:00Z", { metadata: { observedAt: "2026-12-04T01:00:00.000Z", nextStepProgress: [{ text: "Leave the pegs out", status: "tried", note: "Went straight to them." }, { text: "  ", status: "planned" }, { text: "Bring the sheets", status: "continue" }] } }),
      story(2, childId, name, "2026-12-08T01:00:00Z", { next_steps: ["Ask who else wants to peg"], metadata: {} }),
    ] });
    const { body } = await page(server);
    assert.deepEqual(body.nextSteps, [
      { storyId: id(2), i: 0, text: "Ask who else wants to peg", status: "planned", note: null, day: "2026-12-08" },
      { storyId: id(1), i: 0, text: "Leave the pegs out", status: "tried", note: "Went straight to them.", day: "2026-12-04" },
      { storyId: id(1), i: 1, text: "Bring the sheets", status: "continue", note: null, day: "2026-12-04" },
    ]);
    for (const step of body.nextSteps) assert.equal((await server.as(PANIA).get(`/api/app/stories/${step.storyId}`, oneStory, { params: { id: step.storyId } })).body.story.nextSteps[step.i].text, step.text);
  });
}

const link = (n: number, over: Row = {}): Row => ({ id: uuid(n, "f"), user_id: PANIA.id, child_id: HEMI, label: "Nana", language: null, token_hash: `h${n}`, created_at: `2026-11-0${n}T00:00:00Z`, expires_at: "2027-12-01T00:00:00Z", ...over });
const reply = (n: number, over: Row = {}): Row => ({ id: uuid(n, "e"), link_id: uuid(1, "f"), story_id: id(3), child_id: HEMI, user_id: PANIA.id, body: `At home too ${n}.`, created_at: `2026-12-1${n}T00:00:00Z`, ...over });

test("the family: the links that still open, and what they wrote back with the story it is about, newest first", async () => {
  const { body } = await see(room({
    family_links: [link(1, { open_count: 3, last_opened_at: "2026-12-20T00:00:00Z" }), link(2, { label: null, language: "sm" }), link(3, { label: "Koro", revoked_at: "2026-12-01T00:00:00Z" }), link(4, { expires_at: "2026-12-01T00:00:00Z" }), link(5, { child_id: ISLA }), link(6, { user_id: JOSH.id })],
    family_replies: [reply(1), reply(2, { link_id: uuid(3, "f"), body: "E fia fia.", body_en: "They are happy.", seen_at: "2026-12-20T00:00:00Z" }), reply(3, { story_id: null, seen_at: "2026-12-20T00:00:00Z" }), reply(4, { child_id: ISLA, story_id: id(4) }), reply(5, { user_id: JOSH.id })],
  }));
  assert.deepEqual(body.family, {
    links: [{ id: uuid(2, "f"), label: "Family", opened: false, lastOpenedAt: null, language: "sm" }, { id: uuid(1, "f"), label: "Nana", opened: true, lastOpenedAt: dbTime("2026-12-20T00:00:00Z"), language: null }],
    replies: [
      { id: uuid(3, "e"), storyId: null, storyTitle: null, from: "Nana", body: "At home too 3.", bodyEn: null, at: dbTime("2026-12-13T00:00:00Z"), seen: true },
      { id: uuid(2, "e"), storyId: id(3), storyTitle: "Pegging out 3", from: "Koro", body: "E fia fia.", bodyEn: "They are happy.", at: dbTime("2026-12-12T00:00:00Z"), seen: true },
      { id: uuid(1, "e"), storyId: id(3), storyTitle: "Pegging out 3", from: "Nana", body: "At home too 1.", bodyEn: null, at: dbTime("2026-12-11T00:00:00Z"), seen: false },
    ],
  }, "Koro's link was cancelled, and he still wrote it");
  assert.equal(body.deleting.familyLinks, 3, "as before: a delete takes the ones that have run out too");
  assert.deepEqual((await ask(withAri(), { name: "Ari" })).body.family, { links: [], replies: [] }, "nobody has saved Ari, so no family can have a link");
});

test("thirty of the family's replies at most, and all of them are still counted", async () => {
  const { body } = await see(room({ family_links: [link(1)], family_replies: Array.from({ length: 34 }, (_, n) => reply(1, { id: uuid(100 + n, "e"), created_at: dbTime(Date.parse("2026-12-01T00:00:00Z") + n * 60_000) })) }));
  assert.deepEqual([body.family.replies.length, body.family.replies[0].id, body.deleting.familyReplies, body.unseenReplies], [30, uuid(133, "e"), 34, 34]);
});

test("a reply whose story has gone is read here or nowhere: once this page has shown it, it has been read", async () => {
  const server = room({ family_links: [link(1)], family_replies: [reply(1, { story_id: null }), reply(2), reply(3, { story_id: null, child_id: ISLA }), reply(4, { story_id: null, user_id: JOSH.id })] });
  const seen = async () => (await see(server)).body.family.replies.map((one: Row) => [one.id, one.seen]);
  assert.deepEqual(await seen(), [[uuid(2, "e"), false], [uuid(1, "e"), false]]);
  assert.deepEqual(await seen(), [[uuid(2, "e"), false], [uuid(1, "e"), true]], "the other is read beside its story");
  assert.deepEqual(server.tables.family_replies.map((one) => one.seen_at !== null), [true, false, false, false], "and nobody else's is touched");
});

// ---- The term. ----

const seeTerm = (server: Room) => server.as(PANIA).get(`/api/app/children/${HEMI}/term`, term, { params: { id: HEMI } });

test("the term report, by the New Zealand calendar for a New Zealand educator", async () => {
  const { status, body } = await seeTerm(room());
  assert.equal(status, 200);
  assert.deepEqual([body.childId, body.childName, body.place, body.usesTermDates], [HEMI, "Hēmi", "Aotearoa New Zealand", true]);
  assert.deepEqual([body.termLabel, body.termStart, body.termEnd], ["Term 4 2026 and the break", "2026-10-12", "2026-12-29"]);
  assert.deepEqual([body.storiesInTerm, body.storiesWithDispositions], [3, 3], "as many as on the child's own page, with the one that only says \"Hemi\"");
  assert.deepEqual(body.weather.map((one: Row) => [one.disposition, one.stories, one.firstDate]), [["perseverance", 3, "2026-10-20"]]);
});

test("the term report counts a story by the day it happened: written up in the holidays, it is still that term's", async () => {
  // Term 4 ended on 18 December. One was written today about the last week of it; the other is about the term before.
  const about = (n: number, at: string) => story(n, HEMI, "Hēmi", "2026-12-28T22:00:00Z", { metadata: { learningDispositions: ["Perseverance"], observedAt: at } });
  const weather = async (stories: Row[]) => (await room({ stories }).as(PANIA).get(`/api/app/children/${HEMI}/term`, term, { params: { id: HEMI } })).body;
  const both = await weather([about(1, "2026-12-15T01:00:00.000Z"), about(2, "2026-09-10T01:00:00.000Z")]);
  assert.equal(JSON.stringify(both).includes("2026-12-15"), true, JSON.stringify(both).slice(0, 400));
  assert.equal(JSON.stringify(both).includes("2026-09-10"), false);
});

test("the term report follows the place they chose", async () => {
  const { body } = await seeTerm(room({ profiles: [{ id: PANIA.id, plan: "educator_pro", subscription_status: "active", term_settings: { jurisdiction: "VIC", followsSchoolTerms: true } }] }));
  assert.equal(body.place, "Victoria");
  assert.equal(body.termStart, "2026-10-05");
});

// 47 of the 138 accounts on 30 December 2026 write for New Zealand and never saved a curriculum. Nobody has chosen a state yet.
test("a term is only named where it is known: from what they write for New Zealand, and in Australia once they chose their state", async () => {
  const told = async (location: string | null, profile: Row = {}) => {
    const { body } = await seeTerm(room({ stories: [story(1, HEMI, "Hēmi", "2026-12-10T01:00:00Z", { location })], profiles: [{ id: PANIA.id, plan: "educator_pro", subscription_status: "active", ...profile }] }));
    return [body.usesTermDates, body.termLabel, body.termStart, body.storiesInTerm];
  };
  assert.deepEqual(await told("NZ"), [true, "Term 4 2026 and the break", "2026-10-12", 1]);
  const [uses, label, , counted] = await told("AU");
  assert.deepEqual([uses, label, counted], [false, "the last 10 weeks", 1], "not somebody else's state");
  assert.equal((await told("AU", { term_settings: { jurisdiction: "NSW", followsSchoolTerms: false } }))[0], true, "the same dates, once they are theirs");
  assert.deepEqual((await told("AU", { story_preferences: { defaultFramework: "NZ" } })).slice(0, 2), [true, "Term 4 2026 and the break"], "what they saved goes before what they wrote last");
});

test("a tool that is not on the plan says so in the app's own words, and offers it only when the app can sell it", async () => {
  const { status, body } = await seeTerm(room({}, "educator"));
  assert.equal(status, 403);
  assert.deepEqual(body, {
    error: "The term report is on the Educator Pro plan.", code: "plan_required", upgradeRequired: true, feature: "termWeather", requiredPlan: "educator_pro", planName: "Educator Pro", inApp: true,
    locked: { title: "A term report for each child", body: "One page on how their learning showed up across the term, only from the stories you saved. No scores." },
  });
});

// ---- The passport. ----

const seePassport = (server: Room) => server.as(PANIA).get(`/api/app/children/${HEMI}/passport`, passport, { params: { id: HEMI } });
const words = { child_voice_notes: [{ user_id: PANIA.id, child_id: HEMI, words: "I holded it so it didn't fly.", said_at: "2026-12-10T01:05:00Z" }] };

test("what is in the passport is what is in the file, macron and all", async () => {
  const server = room(words);
  const { status, body } = await seePassport(server);
  assert.equal(status, 200);
  assert.deepEqual([body.filePath, body.fileName], [`/api/passport/${HEMI}`, "Hēmi-learning-record-2026-12-29.html"]);
  assert.deepEqual(body.record.ownWords, [{ words: "I holded it so it didn't fly.", saidAt: dbTime("2026-12-10T01:05:00Z"), provenance: "typed" }], "a child's words are never put right");
  assert.deepEqual(body.record.period, { from: "2026-10-20", to: "2026-12-10", storyCount: 3 }, "with the one from before he was saved, as on his own page");
  assert.deepEqual(body.record.whatHelps, ["Likes to finish.", "Ask before you help."]);
  const file = await server.as(PANIA).get(`/api/passport/${HEMI}`, passportFile, { params: { childId: HEMI } });
  assert.deepEqual(JSON.parse(/id="learning-record">\n([\s\S]*?)\n<\/script>/.exec(file.text)?.[1] ?? "null"), body.record);
});

test("the passport says the day it happened, on the screen and in the file", async () => {
  const on = room({ stories: [story(1, HEMI, "Hēmi", "2026-12-28T22:00:00Z", { metadata: { storyTitle: "Pegs", learningSummary: "Hēmi worked out which pegs hold.", observedAt: "2026-12-02T22:00:00.000Z" } })] });
  const { body } = await on.as(PANIA).get(`/api/app/children/${HEMI}/passport`, passport, { params: { id: HEMI } });
  assert.deepEqual(body.record.moments.map((one: Row) => one.date), ["2026-12-03"]);
  const file = await on.as(PANIA).get(`/api/passport/${HEMI}`, passportFile, { params: { childId: HEMI } });
  assert.match(file.text, /3 December 2026/);
  assert.doesNotMatch(file.text, /<strong>29 December 2026/);
});

test("the passport is on Educator, and an error is never an empty passport", async () => {
  assert.equal((await seePassport(room(words, "free"))).body.feature, "learningPassport");
  for (const table of ["stories", "child_voice_notes"]) {
    const server = room(words);
    server.fail(table);
    assert.equal((await loggedBy(() => seePassport(server))).result.status, 500, table);
  }
});

// ---- The transition pack: one page for whoever has them next. ----

const packFor = (server: Room, body?: unknown, child = HEMI) => server.as(PANIA).post(`/api/app/children/${child}/transition-pack`, handover, body, { params: { id: child } });
const moment = (n: number, over: Row = {}, more: Row = {}) => story(n, HEMI, "Hēmi", `2026-12-${String(n).padStart(2, "0")}T01:00:00Z`, { metadata: { storyTitle: `Pegging out ${n}`, learningSummary: `He worked out peg ${n}.`, learningDispositions: ["Perseverance"], nextStepProgress: [{ text: `Step ${n}`, status: n % 2 ? "planned" : "tried" }], ...more }, ...over });

test("the transition pack: the newest six with something to say, and every story to choose from, each by the day it happened", async () => {
  const server = room({ stories: [...[1, 2, 3, 4, 5, 6, 7].map((n) => moment(n)), moment(8, {}, { learningSummary: "" }), moment(9, { child_id: null, child_name: "hemi", story_text: "The big wind\n\nLearning Story\nHe held on." }, { observedAt: "2026-11-30T01:00:00.000Z" }), story(20, ISLA, "Isla", "2026-12-20T01:00:00Z")] });
  const before = JSON.stringify(server.tables);
  const { status, body } = await packFor(server);
  assert.equal(status, 200);
  assert.deepEqual([body.childId, body.audience, body.destination, body.maxStories, body.trimmed], [HEMI, "teacher", null, 6, false]);
  assert.deepEqual(body.choices.map((one: Row) => [one.storyId, one.date, one.chosen]), [[id(8), "2026-12-08", false], [id(7), "2026-12-07", true], [id(6), "2026-12-06", true], [id(5), "2026-12-05", true], [id(4), "2026-12-04", true], [id(3), "2026-12-03", true], [id(2), "2026-12-02", true], [id(1), "2026-12-01", false], [id(9), "2026-11-30", false]]);
  assert.equal(body.choices[8].title, "The big wind", "the title they can see, and a story with only his name on it is his");
  assert.deepEqual([body.pack.title, body.pack.eyebrow, body.pack.destinationLine, body.pack.familyWords, body.pack.languages, body.pack.loves], ["Hēmi", "Transition pack", null, ["We hope he keeps asking why."], ["Te reo Māori", "English"], ["pegs"]]);
  assert.deepEqual([body.pack.moments.map((one: Row) => one.date), body.pack.pickUp], [["2026-12-02", "2026-12-03", "2026-12-04", "2026-12-05", "2026-12-06", "2026-12-07"], ["Step 3", "Step 5", "Step 7"]], "oldest first, and only what is still open");
  assert.equal(JSON.stringify(server.tables), before, "nothing is saved");
});

test("the transition pack for the family, with the moments they chose and where the child is going", async () => {
  const server = room({ stories: [1, 2, 3, 4, 5, 6, 7, 8].map((n) => moment(n)) });
  const { body } = await packFor(server, { audience: "family", destination: "  Rimu   School ", storyIds: [id(1), id(2), id(90), "x"] });
  assert.deepEqual([body.audience, body.destination, body.pack.destinationLine, body.pack.moments.map((one: Row) => one.id)], ["family", "Rimu School", "For Hēmi's next step at Rimu School.", [id(1), id(2)]]);
  const many = await packFor(server, { storyIds: [1, 2, 3, 4, 5, 6, 7, 8].map(id) });
  assert.deepEqual([many.body.trimmed, many.body.pack.moments.length], [true, 6]);
  assert.deepEqual((await packFor(server, { storyIds: [] })).body.pack.moments, [], "nothing chosen is nothing, never our own choice");
});

test("a child's words that were put right in the story are not handed on wrong", async () => {
  const said = (n: number, text: string) => moment(n, { story_text: `Pegs\n\nLearning Story\n${text}` }, { childVoice: "Hēmi said \"I held it\"." });
  const { body } = await packFor(room({ stories: [said(1, "\"I holded it\", said Hēmi."), said(2, "\"I held it\", said Hēmi."), moment(3, {}, { childVoice: "Hēmi called it his line." })] }));
  assert.deepEqual(body.pack.moments.map((one: Row) => one.childVoice), [null, "Hēmi said \"I held it\".", "Hēmi called it his line."]);
});

test("the transition pack is on Educator, for their own child, and an error is never an empty pack", async () => {
  const closed = await packFor(room({}, "free"));
  assert.deepEqual([closed.status, closed.body.feature, closed.body.requiredPlan, closed.body.locked.title], [403, "transitionPack", "educator", "Please don't start from zero"]);
  for (const child of [JOSHS_HEMI, "Hēmi"]) assert.equal((await packFor(room(), {}, child)).status, 404);
  assert.equal((await room().signedOut.post(`/api/app/children/${HEMI}/transition-pack`, handover, {}, { params: { id: HEMI } })).status, 401);
  for (const body of [{ audience: "leader" }, { storyIds: "all" }, { destination: 7 }]) assert.deepEqual(await packFor(room(), body).then((said) => [said.status, said.body.code]), [400, "invalid"], JSON.stringify(body));
  for (const table of ["child_profiles", "stories"]) {
    const server = room();
    server.fail(table);
    const { result, log } = await loggedBy(() => packFor(server, { destination: "Rimu School" }));
    assert.deepEqual([table, result.status, result.body.code], [table, 500, "failed"]);
    assert.doesNotMatch(log + JSON.stringify(server.asked.map((ask) => [ask.select, ask.where])), /H[ēe]mi|Rimu/);
  }
});
