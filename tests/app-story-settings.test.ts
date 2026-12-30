import assert from "node:assert/strict";
import test from "node:test";
import { putStorySettings } from "../lib/app/story-settings";
import { REWA, ask, signedInAs, told, user } from "./fixtures/app-person";
import { MemorySupabase, type Row } from "./fixtures/memory-supabase";

// PUT /api/app/story-settings (29 Dec 2026): what is sent replaces what was saved, and nothing else is touched.

const saved = { defaultFramework: "NZ", preferredTone: "warm", pedagogyFocus: "child_voice", likedPhrases: ["we noticed", "tried again"], avoidedPhrases: ["amazing"], centrePhilosophy: "Outside first.", exportStyle: "balanced", languageStyle: "plain_ece", preferredStoryLength: "balanced", depthPreference: "balanced" };
const world = (more: Row = {}) => new MemorySupabase({ tables: { profiles: [{ id: REWA, email: "rewa@example.nz", plan: "educator", subscription_status: "active", stripe_subscription_id: "sub_1", story_preferences: saved, ...more }] }, users: [user(REWA, "rewa@example.nz")] });
const put = async (db: MemorySupabase, body: unknown, id: string | null = REWA) => told(await putStorySettings(ask("PUT", "/api/app/story-settings", body), { person: signedInAs(db, id) }));
const kept = (db: MemorySupabase) => db.rows("profiles")[0].story_preferences as Row;

test("changing one thing leaves the rest as it was, the focus too", async () => {
  const db = world();
  assert.deepEqual(await put(db, { defaultFramework: "AU" }), {
    status: 200,
    body: { settings: { defaultFramework: "AU", preferredTone: "warm", depthPreference: "balanced", centrePhilosophy: "Outside first.", likedPhrases: ["we noticed", "tried again"], avoidedPhrases: ["amazing"], pedagogyFocus: "child_voice", privacyRules: [] } },
  });
  assert.deepEqual(kept(db), { ...saved, defaultFramework: "AU" }, "what the app is never shown is still there");
});

test("a phrase can be taken out again, and a box can be emptied", async () => {
  const db = world();
  assert.deepEqual((await put(db, { likedPhrases: ["tried again"] })).body.settings.likedPhrases, ["tried again"]);
  assert.deepEqual((await put(db, { likedPhrases: [], avoidedPhrases: null, centrePhilosophy: "" })).body.settings, { defaultFramework: "NZ", preferredTone: "warm", depthPreference: "balanced", likedPhrases: [], avoidedPhrases: [], pedagogyFocus: "child_voice", privacyRules: [] });
  assert.equal("centrePhilosophy" in kept(db), false);
});

test("how long a story is has one answer, not an old one and a new one", async () => {
  const db = world();
  await put(db, { depthPreference: "concise" });
  assert.equal(kept(db).depthPreference, "concise");
  assert.equal("preferredStoryLength" in kept(db), false, "the older name would have gone on saying balanced to the writer");
});

test("a setting or a value we do not know is refused whole, never swapped for something else", async () => {
  const wrong: unknown[] = [
    { defaultFramework: "US" }, { preferredTone: "reflective" }, { depthPreference: "huge" }, { includeTeReoLevel: "none" }, { pedagogyFocus: "scores" },
    { includeTapasa: "true" }, { likedPhrases: "kaiako" }, { likedPhrases: ["kaiako", 5] }, { centrePhilosophy: 5 },
    { exportStyle: "balanced" }, { languageStyle: "plain_ece" }, { preferredStoryLength: "concise" }, { favouriteColour: "blue" },
    { defaultFramework: "AU", preferredTone: "shouty" }, {}, [], null, "AU",
  ];
  for (const body of wrong) {
    const db = world();
    assert.deepEqual(await put(db, body), { status: 400, body: { error: "That setting is not one we know.", code: "bad_setting" } }, JSON.stringify(body));
    assert.deepEqual(kept(db), saved, JSON.stringify(body));
  }
});

test("phrases are tidied and long words are cut where the writer would cut them, and the answer shows what was kept", async () => {
  const { settings } = (await put(world(), { likedPhrases: [" kaiako ", "kaiako", "a", "b", "c", "d", "e", "f", "g", "h"], centrePhilosophy: "x".repeat(1300) })).body;
  assert.deepEqual(settings.likedPhrases, ["kaiako", "a", "b", "c", "d", "e", "f"]);
  assert.equal(settings.centrePhilosophy.length, 1200);
});

test("the centre's rules come with a centre plan, and anybody may take their own away", async () => {
  const locked = await put(world(), { privacyRules: ["First names only"] });
  assert.deepEqual([locked.status, locked.body.code, locked.body.requiredPlan, locked.body.inApp], [403, "plan_required", "centre_starter", true]);
  const leader = await put(world({ plan: "centre_starter" }), { privacyRules: ["First names only"], qualityNotes: "One link is enough.", approvedStoryExample: "Ari made a ramp." });
  assert.deepEqual([leader.status, leader.body.settings.privacyRules], [200, ["First names only"]]);
  const lapsed = world({ story_preferences: { ...saved, privacyRules: ["Old rule"] } });
  assert.deepEqual((await put(lapsed, { privacyRules: [] })).body.settings.privacyRules, []);
});

test("it needs a sign in, and says so when it did not save", async () => {
  assert.equal((await put(world(), { defaultFramework: "AU" }, null)).status, 401);
  const db = world();
  const person = signedInAs(db, REWA);
  const response = await putStorySettings(ask("PUT", "/api/app/story-settings", { defaultFramework: "AU" }), { person: async (options) => { const who = await person(options); db.broken.add("profiles"); return who; } });
  assert.deepEqual(await told(response), { status: 500, body: { error: "Could not save story settings.", code: "failed" } });
});
