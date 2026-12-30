import { loggedBy, person, setClock, startServer, uuid } from "./fixtures/app-server";
import assert from "node:assert/strict";
import test from "node:test";
import { GET as passportFile } from "../app/api/passport/[childId]/route";
import { POST as familyPack } from "../app/api/stories/[id]/family-pack/route";
import { POST as familyTranslation } from "../app/api/stories/[id]/family-translation/route";
import { POST as parentVersion } from "../app/api/stories/[id]/parent-version/route";
import { POST as teamPlanning } from "../app/api/team-planning/route";
import { DEMO_EXAMPLES } from "../lib/demo-examples";
import { buildOwnSignals, type PracticeRecord } from "../lib/practice-signals";
import { REAL_EXAMPLES } from "../lib/real-examples";
import { buildWallCard } from "../lib/wall-card";

/**
 * Four faults on the website today, found while the iPhone app was planned
 * (29 December 2026). Each test here failed before its mend.
 */
setClock("2026-12-29T00:42:00Z");
const PANIA = person(1, "Pania");
const CHILD = uuid(1, "c");
const STORY = uuid(1, "5");

const room = (childName: string) => startServer({
  people: [PANIA],
  tables: {
    profiles: [{ id: PANIA.id, email: PANIA.email, full_name: "Pania", plan: "centre_starter", subscription_status: "active", story_preferences: { defaultFramework: "NZ" } }],
    child_profiles: [{ id: CHILD, user_id: PANIA.id, name: childName }],
    stories: [{ id: STORY, user_id: PANIA.id, child_id: CHILD, child_name: childName, location: "NZ", story_text: `Watching the rain\n\nLearning Story\n${childName} stood at the window and counted the drops.`, created_at: "2026-12-10T01:00:00Z" }],
  },
});

// ---- The learning passport, for a name with a macron. ----

test("the learning passport downloads for a child whose name has a macron", async () => {
  const { status, headers, text } = await room("Hēmi").as(PANIA).get(`/api/passport/${CHILD}`, passportFile, { params: { childId: CHILD } });
  assert.equal(status, 200);
  assert.match(text, /Hēmi/);
  const named = headers.get("content-disposition") ?? "";
  assert.match(named, /^attachment; filename="Hemi-learning-record-2026-12-29\.html"/, "an old browser gets a plain name it can use");
  assert.equal(decodeURIComponent(/filename\*=UTF-8''(\S+)$/.exec(named)?.[1] ?? ""), "Hēmi-learning-record-2026-12-29.html", "the file keeps the macron");
});

test("a name with no macron keeps the file name it always had", async () => {
  const { headers } = await room("Wren").as(PANIA).get(`/api/passport/${CHILD}`, passportFile, { params: { childId: CHILD } });
  assert.match(headers.get("content-disposition") ?? "", /filename="Wren-learning-record-2026-12-29\.html"/);
});

// ---- "What you came back to" keeps the words of the step. ----

test("a next step under a Te Whāriki strand keeps its own words", () => {
  const back = (outcome: PracticeRecord["outcome"]): PracticeRecord => ({ serviceId: "s1", theme: "Mana aotūroa | Exploration", text: "Leave the guttering out by the tank", outcome });
  const [signal, ...others] = buildOwnSignals({ records: [back("tried"), back("continue")] });
  assert.equal(others.length, 0);
  assert.equal(signal.phrase, "leave the guttering out by the tank");
  assert.equal(signal.theme, "mana aotūroa | exploration");
  assert.equal(signal.revisited, 2);
});

// ---- A failure says something a person can use, and never what the AI company said. ----

const PLAIN = "That did not work this time. Your story has not changed. Try again in a minute.";
const RAW = /No AI API key configured/;

for (const [what, route, path, says] of [
  ["family pack", familyPack, `/api/stories/${STORY}/family-pack`, PLAIN],
  ["family translation", familyTranslation, `/api/stories/${STORY}/family-translation`, PLAIN],
  ["family version", parentVersion, `/api/stories/${STORY}/parent-version`, PLAIN],
  ["planning brief", teamPlanning, "/api/team-planning", "That did not work this time. Your stories have not changed. Try again in a minute."],
] as const) {
  test(`a ${what} that fails answers in our words and keeps the reason in our log`, async () => {
    const { result, log } = await loggedBy(() => room("Wren").as(PANIA).post(path, route as never, {}, { params: { id: STORY } }));
    assert.equal(result.status, 500);
    assert.deepEqual(result.body, { error: says });
    assert.match(log, RAW, "the reason is still ours to read");
  });
}

// ---- A wall card keeps the opening of the story. ----

const PUBLIC_DRAFTS = [...REAL_EXAMPLES.map((one) => ({ from: one.slug, story: one.story })), ...Object.values(DEMO_EXAMPLES).map((one) => ({ from: one.source, story: one.story }))];

test("a wall card starts with what happened, in every draft the site has published", () => {
  const lost = PUBLIC_DRAFTS.filter(({ story }) => {
    const lines = story.split("\n").map((line) => line.trim()).filter(Boolean);
    const opening = lines[lines.indexOf("Learning Story") + 1].split(/(?<=[.!?]["”]?)\s/)[0];
    // On a card a child is "they": every other plain word of the first sentence is there as it was written.
    const words = (opening.match(/(?<![\p{L}'’])\p{Ll}{4,}(?![\p{L}'’])/gu) ?? []).filter((word) => !/^(herself|himself)$/.test(word));
    const { card } = buildWallCard({ storyText: story, title: "", outcomes: [], dispositions: [], knownNames: ["Zzz"] } as Parameters<typeof buildWallCard>[0]);
    const first = (card.body[0] ?? "").split(/(?<=[.!?]["”]?)\s/)[0];
    return words.length < 2 || !words.every((word) => first.includes(word));
  });
  assert.deepEqual(lost.map((one) => one.from), []);
});

test("a short story is not refused for having nothing left to put on a wall", () => {
  const { card, report } = buildWallCard({
    storyText: "Down the bank\n\nLearning Story\nThe big tyre went all the way down the bank, and it was pushed back up four times.\n\nCurriculum links\nMana aotūroa | Exploration: testing what a tyre does on a slope.",
    title: "Down the bank", outcomes: ["Mana aotūroa | Exploration"], dispositions: [], knownNames: ["Wren"],
  } as Parameters<typeof buildWallCard>[0]);
  assert.match(card.body[0] ?? "", /^The big tyre went all the way down the bank/);
  assert.ok(!report.blockers.some((line) => line.startsWith("There is not enough")), report.blockers.join(" "));
});

test("no heading is ever printed on a wall", () => {
  for (const { from, story } of PUBLIC_DRAFTS) {
    const { card } = buildWallCard({ storyText: story, title: "", outcomes: [], dispositions: [], knownNames: ["Zzz"] } as Parameters<typeof buildWallCard>[0]);
    assert.doesNotMatch(card.body.join(" "), /Learning Story|What learning we noticed|Curriculum links|Where to next|Family link|Whānau link/, from);
  }
});
