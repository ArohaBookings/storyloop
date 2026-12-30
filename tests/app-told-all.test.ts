import { person, setClock, startServer, uuid, type Row } from "./fixtures/app-server";
import assert from "node:assert/strict";
import test from "node:test";
import { GET as centre } from "../app/api/centres/route";
import { POST as thread } from "../app/api/child-thread/route";
import { GET as bell } from "../app/api/notifications/route";
import { childWordsOf } from "../lib/check-my-story";

/**
 * What the iPhone app says on its own screens and needs the server to tell it (30 December 2026): that a leader has
 * answered, that a leader's first steps are done, and every quote in a story that is not in the note. The website asks
 * at the same addresses. Its answers are as they were, until its own release brings the same.
 */
const NOW = "2027-01-14T02:00:00Z";
setClock(NOW);
const PANIA = person(1, "Pania");
const HANA = person(2, "Hana");
const CENTRE = uuid(1, "d");
const STORY = uuid(1, "e");
/** The same person with the same sign-in, asking from anywhere but the app. */
const ELSEWHERE = { headers: { "x-storyloop-app": "other" } };
type Item = { id: string; kind: string; title: string; body: string; href: string; date: string };
const told = async (server: ReturnType<typeof startServer>, extra = {}) => ((await server.as(PANIA).get("/api/notifications", bell, extra)).body as { items: Item[] }).items.filter((item) => item.kind === "leader");

const check = (over: Row = {}): Row => ({ user_id: PANIA.id, story_id: STORY, token_hash: "t", status: "approved", decided_at: "2027-01-13T02:00:00Z", expires_at: "2027-02-13T02:00:00Z", ...over });
const story = { id: STORY, user_id: PANIA.id, child_name: "Tama", story_text: "More sand", created_at: "2027-01-12T02:00:00Z" };

test("the app is told that a leader answered a story sent by link, whatever the answer was", async () => {
  for (const status of ["approved", "changes"]) {
    const [item, ...more] = await told(startServer({ people: [PANIA], tables: { stories: [story], story_checks: [check({ status })] } }));
    assert.deepEqual([item?.title, item?.body, item?.href, more.length], ["Your leader answered", "Their answer is beside the story you sent.", `/history#${STORY}`, 0], status);
  }
});

test("and that a leader read a story in the team, until it has been seen there", async () => {
  const review = { centre_id: CENTRE, story_id: STORY, author_id: PANIA.id, reviewer_id: HANA.id, status: "looks_good", updated_at: "2027-01-13T02:00:00Z" };
  const world = (over: Row = {}) => startServer({ people: [PANIA, HANA], tables: { stories: [story], centres: [{ id: CENTRE, name: "Kowhai", created_by: HANA.id }], centre_story_reviews: [{ ...review, ...over }] } });
  assert.equal((await told(world())).length, 1);
  assert.equal((await told(world({ author_seen_at: "2027-01-13T03:00:00Z" }))).length, 0);
});

test("and that a leader answered the statements of a class, with the way to where they are", async () => {
  const set = { id: uuid(1, "f"), user_id: PANIA.id, token_hash: "s", status: "answered", created_at: "2027-01-08T02:00:00Z", expires_at: "2027-01-22T02:00:00Z" };
  const items = [1, 2].map((n) => ({ id: uuid(n, "9"), set_id: set.id, position: n, mode: "transition", framework: "EYLF", decision: "approved", decided_at: `2027-01-1${n}T02:00:00Z` }));
  const world = (over: Row = {}) => startServer({ people: [PANIA, HANA], tables: { leader_sets: [{ ...set, ...over }], leader_set_items: items } });
  const [item, ...more] = await told(world());
  assert.deepEqual([item?.title, item?.body, item?.href, new Date(item?.date).toISOString(), more.length], ["Your leader answered", "Their answer is beside the statements you sent.", "/statement", "2027-01-12T02:00:00.000Z", 0]);
  assert.equal((await told(world({ status: "opened" }))).length, 0, "not every one of them has an answer yet");
  assert.equal((await told(world({ user_id: HANA.id }))).length, 0, "never somebody else's");
  assert.equal((await told(world(), ELSEWHERE)).length, 0);
});

test("last time is the day it happened, not the day it was written up", async () => {
  const caught = { ...story, observations: "Tama at the sandpit, filled the red bucket.", created_at: "2027-01-08T02:00:00Z", metadata: { observedAt: "2027-01-05T02:00:00.000Z" } };
  const ask = async (row: Row) => ((await startServer({ people: [PANIA], tables: { stories: [row] } }).as(PANIA).post("/api/child-thread", thread, { name: "Tama" })).body as { last: { at: string } | null }).last?.at;
  const day = (at: string | undefined) => new Date(at ?? "").toISOString();
  assert.equal(day(await ask(caught)), "2027-01-05T02:00:00.000Z");
  assert.equal(day(await ask({ ...caught, metadata: {} })), "2027-01-08T02:00:00.000Z");
});

test("not a month later, and not while nobody has answered", async () => {
  const world = (over: Row) => startServer({ people: [PANIA], tables: { stories: [story], story_checks: [check(over)] } });
  assert.equal((await told(world({ decided_at: "2026-12-10T02:00:00Z" }))).length, 0);
  assert.equal((await told(world({ status: "pending", decided_at: null }))).length, 0);
});

test("the website's bell says what it said before", async () => {
  assert.equal((await told(startServer({ people: [PANIA], tables: { stories: [story], story_checks: [check()] } }), ELSEWHERE)).length, 0);
});

test("a leader's first steps: the app is told once somebody here has answered a story", async () => {
  const member = (who: typeof PANIA, role: string): Row => ({ centre_id: CENTRE, user_id: who.id, role, status: "active", joined_at: "2027-01-10T02:00:00Z", shares_stories: true });
  const world = (tables: Record<string, Row[]> = {}) => startServer({
    people: [PANIA, HANA],
    tables: { centres: [{ id: CENTRE, name: "Kowhai", created_by: HANA.id, plan: "centre_starter", seat_limit: 10 }], centre_members: [member(HANA, "owner"), member(PANIA, "educator")], stories: [story], ...tables },
  });
  const ask = async (server: ReturnType<typeof startServer>, who = HANA, extra = {}) => (await server.as(who).get("/api/centres", centre, extra)).body as { storyChecked?: boolean };
  const review = { centre_id: CENTRE, story_id: STORY, author_id: PANIA.id, reviewer_id: HANA.id, status: "looks_good", updated_at: "2027-01-13T02:00:00Z" };
  assert.equal((await ask(world())).storyChecked, false);
  assert.equal((await ask(world({ centre_story_reviews: [review] }))).storyChecked, true);
  assert.equal((await ask(world({ story_checks: [check()] }))).storyChecked, true, "answered by the private link, since they joined");
  assert.equal((await ask(world({ story_checks: [check({ decided_at: "2027-01-09T02:00:00Z" })] }))).storyChecked, false, "that was between the two of them, before they joined");
  assert.equal("storyChecked" in (await ask(world({ centre_story_reviews: [review] }), PANIA)), false, "only for who leads");
  assert.equal("storyChecked" in (await ask(world({ centre_story_reviews: [review] }), HANA, ELSEWHERE)), false, "the website is told what it was told before");
});

test("in the app any quote in what happened that is not in the note is listed, also a short one", () => {
  const note = "Tama at the sandpit. Said \"more sand\" when it was empty.";
  const text = "Tama filled the bucket. He said, \"more sand\". Then he laughed and said, \"banana\".\n\nWhat learning we noticed\nHe was \"testing ideas\".";
  assert.deepEqual(childWordsOf(text, note, { everyQuote: true }).notInNote, ["banana"]);
  assert.deepEqual(childWordsOf(text, note).notInNote, []);
});
