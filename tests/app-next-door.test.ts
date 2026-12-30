import { person, setClock, startServer, uuid, type Row } from "./fixtures/app-server";
import assert from "node:assert/strict";
import test from "node:test";
import { GET as child } from "../app/api/app/children/[id]/route";
import { POST as named } from "../app/api/app/children/named/route";
import { GET as passport } from "../app/api/app/children/[id]/passport/route";
import { GET as term } from "../app/api/app/children/[id]/term/route";
import { GET as evidence } from "../app/api/app/evidence/route";
import { GET as library } from "../app/api/app/library/route";
import { GET as moments } from "../app/api/app/moments/route";
import { POST as readNote } from "../app/api/app/note/read/route";
import { GET as pickup } from "../app/api/app/pickup/route";
import { GET as planning } from "../app/api/app/planning/route";
import { GET as practice } from "../app/api/app/practice/route";
import { GET as reliever } from "../app/api/app/reliever/route";
import { DELETE as remove, GET as story } from "../app/api/app/stories/[id]/route";
import { GET as stories } from "../app/api/app/stories/route";
import { POST as search } from "../app/api/app/stories/search/route";
import { GET as threads } from "../app/api/app/threads/route";
import { GET as value } from "../app/api/app/value/route";
import { GET as year } from "../app/api/app/year/route";

/**
 * Nothing next door is ever mine (29 December 2026). Josh has a child with the
 * same name, the same day, the same words, and rows that point at Pania's own
 * story and child as no real row could. Every page of Pania's must answer
 * exactly as if Josh were not there. The pretend database has no row rules of
 * its own, so only the routes' own "whose" keeps them apart. Made-up people.
 */
setClock("2026-12-29T00:42:00Z");
const PANIA = person(1, "Pania");
const JOSH = person(2, "Josh");
const [HEMI, STORY, CENTRE] = [uuid(1, "c"), uuid(1, "5"), uuid(1, "9")];
const more = { storyTitle: "Too windy", learningSummary: "Hēmi worked out which pegs hold.", learningDispositions: ["Perseverance"], followUpStatus: "open", familyQuestion: "Any pegs at home?", nextStepProgress: [{ text: "Leave the pegs out", status: "tried" }] };
const written = (n: number, child_id: string | null, at: string): Row => ({ id: uuid(n, "5"), user_id: PANIA.id, child_id, child_name: "Hēmi", observations: "Hēmi pegged the tea towels.", story_text: "Too windy\n\nLearning Story\nHēmi pegged the tea towels.", location: "NZ", outcomes: ["Mana aotūroa | Exploration"], next_steps: ["Leave the pegs out"], metadata: more, created_at: at });

const MINE: Record<string, Row[]> = {
  profiles: [{ id: PANIA.id, full_name: "Pania", plan: "centre_growth", subscription_status: "active", story_preferences: { defaultFramework: "NZ" } }],
  child_profiles: [{ id: HEMI, user_id: PANIA.id, name: "Hēmi", interests: ["pegs"], created_at: "2026-10-01T00:00:00Z" }],
  stories: [written(1, HEMI, "2026-12-28T20:00:00Z"), written(2, null, "2026-12-10T01:00:00Z"), written(3, HEMI, "2026-11-10T01:00:00Z")],
  daily_captures: [{ id: uuid(1, "8"), user_id: PANIA.id, child_id: HEMI, child_name: "Hēmi", note: "Hēmi put the pegs away.", observed_at: "2026-12-28T21:00:00Z" }],
  child_voice_notes: [{ user_id: PANIA.id, child_id: HEMI, words: "too windy", said_at: "2026-12-28T20:30:00Z" }],
  family_links: [{ id: uuid(1, "f"), user_id: PANIA.id, child_id: HEMI, token_hash: "mine", expires_at: "2027-12-01T00:00:00Z" }],
  family_shares: [{ story_id: STORY, child_id: HEMI, user_id: PANIA.id }],
  family_replies: [{ id: uuid(1, "e"), link_id: uuid(1, "f"), story_id: STORY, child_id: HEMI, user_id: PANIA.id, body: "At home too." }],
  story_checks: [{ story_id: STORY, user_id: PANIA.id, token_hash: "mine", status: "approved", leader_name: "Marama", created_at: "2026-12-28T20:30:00Z", decided_at: "2026-12-28T20:40:00Z", expires_at: "2027-01-10T00:00:00Z" }],
  centre_story_reviews: [{ centre_id: CENTRE, story_id: STORY, author_id: PANIA.id, status: "looks_good", updated_at: "2026-12-28T20:35:00Z", author_seen_at: "2026-12-28T20:36:00Z" }],
  wall_cards: [{ id: uuid(1, "7"), user_id: PANIA.id, code: "ABCDEFGHJ2", card: {}, source_story_id: STORY, status: "published", created_at: "2026-12-28T20:30:00Z", expires_at: "2027-03-20T00:00:00Z" }],
};
/** The same again for Josh, a minute newer, pointing at Pania's rows and at nobody. */
const later = (at: unknown) => (typeof at === "string" ? new Date(Date.parse(at) + 60_000).toISOString() : at);
const copies = (table: string, row: Row, n: number): Row[] => {
  const his: Row = {
    ...row, id: uuid(900 + n, table.length.toString(16).slice(-1)), ...("user_id" in row ? { user_id: JOSH.id } : {}), ...("author_id" in row ? { author_id: JOSH.id } : {}), ...("token_hash" in row ? { token_hash: `his${n}` } : {}), ...("code" in row ? { code: `ZZZZZZZZZ${n}` } : {}),
    ...Object.fromEntries(["created_at", "observed_at", "said_at", "decided_at", "updated_at", "expires_at"].filter((key) => key in row).map((key) => [key, later(row[key])])),
    ...Object.fromEntries(["note", "words", "body", "story_text", "observations", "leader_name"].filter((key) => key in row).map((key) => [key, `NEXT DOOR ${row[key]}`])),
    ...(table === "story_checks" ? { status: "changes", comment: "NEXT DOOR" } : table === "centre_story_reviews" ? { status: "note", note: "NEXT DOOR", author_seen_at: null } : {}),
  };
  return "child_id" in row && table !== "family_links" ? [his, { ...his, id: uuid(950 + n, table.length.toString(16).slice(-1)), child_id: table === "stories" || table === "daily_captures" ? null : row.child_id }] : [his];
};
const nextDoor = (): Record<string, Row[]> => Object.fromEntries(Object.entries(MINE).filter(([table]) => table !== "profiles").map(([table, rows]) => [table, rows.flatMap((row, n) => copies(table, row, n))]));
/** `without`: tables where Pania has nothing, so what is Josh's has nothing of hers to hide behind. */
const world = (withJosh: boolean, without: string[] = []) => {
  const his = nextDoor();
  return startServer({ people: [PANIA, JOSH], tables: Object.fromEntries(Object.entries(MINE).map(([table, rows]) => [table, [...(without.includes(table) ? [] : rows), ...(withJosh && his[table] ? his[table] : [])]])) });
};
type World = ReturnType<typeof world>;

const id = (value: string) => ({ params: { id: value } });
const PAGES: Record<string, (on: World) => Promise<{ status: number; body: unknown; text: string }>> = {
  "the Stories tab": (on) => on.as(PANIA).get("/api/app/library", library),
  "every story": (on) => on.as(PANIA).get("/api/app/stories", stories),
  ...Object.fromEntries(["check", "leader", "family", "noname"].map((show) => [`the ${show} list`, (on: World) => on.as(PANIA).get(`/api/app/stories?show=${show}`, stories)])),
  "one child's stories": (on) => on.as(PANIA).get(`/api/app/stories?childId=${HEMI}`, stories),
  "finding a word": (on) => on.as(PANIA).post("/api/app/stories/search", search, { q: "pegged" }),
  "a name with no profile": (on) => on.as(PANIA).post("/api/app/stories/search", search, { name: "Hemi" }),
  "one story": (on) => on.as(PANIA).get(`/api/app/stories/${STORY}`, story, id(STORY)),
  "the question before a delete": (on) => on.as(PANIA).get(`/api/app/stories/${STORY}?deleting=1`, story, id(STORY)),
  "a child": (on) => on.as(PANIA).get(`/api/app/children/${HEMI}`, child, id(HEMI)),
  "a child who is only a name": (on) => on.as(PANIA).post("/api/app/children/named", named, { name: "Hemi" }),
  "their term": (on) => on.as(PANIA).get(`/api/app/children/${HEMI}/term`, term, id(HEMI)),
  "their passport": (on) => on.as(PANIA).get(`/api/app/children/${HEMI}/passport`, passport, id(HEMI)),
  "threads": (on) => on.as(PANIA).get("/api/app/threads", threads),
  "one child's thread": (on) => on.as(PANIA).get(`/api/app/threads?childId=${HEMI}`, threads),
  "the year": (on) => on.as(PANIA).get("/api/app/year", year),
  "pickup": (on) => on.as(PANIA).get("/api/app/pickup", pickup),
  "what you came back to": (on) => on.as(PANIA).get("/api/app/practice", practice),
  "planning": (on) => on.as(PANIA).get("/api/app/planning", planning),
  "reliever": (on) => on.as(PANIA).get("/api/app/reliever", reliever),
  "evidence": (on) => on.as(PANIA).get("/api/app/evidence", evidence),
  "value": (on) => on.as(PANIA).get("/api/app/value", value),
  "caught moments": (on) => on.as(PANIA).get("/api/app/moments", moments),
  "what is in a note": (on) => on.as(PANIA).post("/api/app/note/read", readNote, { note: "Hemi pegged the tea towels on the line and held on." }),
};

const NOTHING_OF_MINE: Array<[string, string[]]> = [
  ["pickup", ["child_voice_notes", "daily_captures"]], ["pickup", ["child_voice_notes", "daily_captures", "stories"]], ["reliever", ["daily_captures", "stories"]], ["what you came back to", ["stories"]], ["evidence", ["stories"]], ["value", ["stories"]],
  ["the leader list", ["story_checks", "centre_story_reviews"]], ["the family list", ["family_shares"]], ["every story", ["story_checks"]], ["every story", ["story_checks", "centre_story_reviews", "family_replies"]], ["the question before a delete", ["wall_cards", "family_replies", "story_checks", "centre_story_reviews", "family_shares"]],
  ["a child", ["family_links", "family_replies", "child_voice_notes", "daily_captures"]], ["a child who is only a name", ["child_profiles"]],
  ["one story", ["wall_cards", "family_replies", "story_checks", "centre_story_reviews", "family_shares", "family_links"]], ["the Stories tab", ["stories", "child_profiles", "daily_captures", "family_replies"]], ["caught moments", ["daily_captures"]],
];

for (const [what, without] of [...Object.keys(PAGES).map((page): [string, string[]] => [page, []]), ...NOTHING_OF_MINE]) {
  const open = PAGES[what];
  test(`${what}: exactly the same with everything next door beside it${without.length ? `, when there is none of mine in ${without.join(", ")}` : ""}`, async () => {
    const alone = await open(world(false, without));
    const beside = await open(world(true, without));
    assert.equal(alone.status, 200, alone.text);
    assert.deepEqual(beside.body, alone.body);
    assert.doesNotMatch(beside.text, /NEXT DOOR/);
  });
}

test("a story of mine deleted takes nothing of next door's, even what points at it", async () => {
  const on = world(true);
  const his = () => JSON.stringify(Object.fromEntries(Object.entries(on.tables).map(([table, rows]) => [table, rows.filter((row) => row.user_id === JOSH.id && !["family_shares", "story_checks"].includes(table)).map((row) => ({ ...row, story_id: undefined, source_story_id: undefined }))])));
  const before = his();
  assert.equal((await on.as(PANIA).delete(`/api/app/stories/${STORY}`, remove, id(STORY))).status, 200);
  assert.equal(his(), before);
});
