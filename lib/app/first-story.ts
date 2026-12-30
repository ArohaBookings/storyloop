import type { NextRequest } from "next/server";
import { generateLearningStory, StoryWriterUnavailableError } from "@/lib/ai/generate";
import { generateInternationalStory } from "@/lib/ai/international-story";
import { recordServerEvent } from "@/lib/analytics/server";
import { answer, refuse } from "@/lib/app/answers";
import { firstPlace, isPhone, notSentProperly } from "@/lib/app/first-gate";
import { rowFromWriter, whenItHappened } from "@/lib/app/from-writer";
import { STORY_READS } from "@/lib/app/note";
import { asAge, asList, asRecord, asText, cut } from "@/lib/app/reading";
import { FRAMEWORK_NAME, pageOf } from "@/lib/app/story-page";
import { storyBlocks, titleOf } from "@/lib/app/story-view";
import { DEMO_EXAMPLES } from "@/lib/demo-examples";
import { isInternationalFramework, type AnyFrameworkId } from "@/lib/international-frameworks";
import { REAL_EXAMPLES } from "@/lib/real-examples";
import { getStoryClarification, MIN_STORY_OBSERVATION_CHARACTERS } from "@/lib/story-clarification";
import { inferPrimaryChildName } from "@/lib/story-context";
import { normalizeDepth, normalizeFramework, normalizePedagogyFocus, normalizeTeReoLevel, normalizeTone } from "@/lib/story-options";
import { createAdminSupabase } from "@/lib/supabase/admin";

/**
 * One story before there is an account (29 December 2026). The website's demo is
 * inside /api/generate and counts by network address; this counts by phone
 * (lib/app/first-gate.ts) and asks the same two writers in the same words.
 * tests/app-first-story.test.ts sends one note both ways, in all four
 * curriculums, and holds what each asks the model to be the same.
 *
 * Nothing about the story is saved. The phone keeps it, and POST
 * /api/app/stories/keep puts it in the account when there is one.
 */
const PLACES = new Set<AnyFrameworkId>(["NZ", "AU", "UK", "IE"]);

/** What the website's demo answers with, in its order (app/api/generate/route.ts). */
const ANSWERED = [
  "storyTitle", "story", "outcomes", "curriculumLinks", "learningSummary", "childVoice", "learningDispositions", "socialEmotionalLinks", "culturalConnections", "whanauConnection", "assumptions", "evidenceAnchors",
  "educatorChecks", "pedagogyLinks", "frameworkEvidence", "storyQuality", "privacyGuardian", "familyQuestion", "followUpPrompt", "nextSteps",
] as const;

export async function writeFirstStory(request: NextRequest): Promise<Response> {
  const sent = asRecord(await request.json().catch(() => null));
  // The writer reads this much and no more. Anybody can send this, and finding a name slows down with the square of a note's length.
  const note = typeof sent.observations === "string" ? cut(sent.observations.trim(), STORY_READS) : "";
  if (note.length < MIN_STORY_OBSERVATION_CHARACTERS) return refuse(400, "too_short", "Add a few words about what happened.");
  // Never guessed: an educator in Aotearoa must not be shown the Australian curriculum on day one.
  const framework = sent.location as AnyFrameworkId;
  if (!PLACES.has(framework) || !isPhone(sent.installId)) return notSentProperly();

  const childName = cut(asText(sent.childName) ?? "", 60).trim() || inferPrimaryChildName(note);
  const answers = asList(sent.clarificationAnswers).map((one) => one.trim().replace(/\s+/g, " ")).slice(0, 3);
  if (!answers.length && sent.proceedWithoutClarification !== true) {
    const asks = getStoryClarification({ observations: note, childName });
    if (asks.needsClarification) return answer({ needsClarification: true, clarificationKind: asks.kind, clarificationReason: asks.reason, clarificationQuestions: asks.questions, framework });
  }

  const place = await firstPlace("story", request, sent.installId, sent, note);
  if (place instanceof Response) return place;
  try {
    const ageGroup = cut(asText(sent.ageGroup) ?? "", 40) || undefined;
    const result = await write({ observations: [note, ...answers].join("\n"), ageGroup, childName, framework });
    const said = { basicDraft: Boolean(result.aiUnavailable), ...Object.fromEntries(ANSWERED.map((key) => [key, result[key]])) };
    const name = childName || result.childNameUsed || null;
    const observedAt = whenItHappened(sent.observedAt);
    const page = await pageOf("first story", rowFromWriter(said, { note: [note, ...answers].join("\n"), childName: name, childId: null, ageGroup: asAge(ageGroup) ?? asAge(result.childAge), framework, more: observedAt ? { observedAt } : {} }), null);
    return answer({ ...said, childName: name, framework, left: place.left, page });
  } catch (error) {
    await place.giveBack();
    if (!(error instanceof StoryWriterUnavailableError)) throw error;
    // The owner's page says why (lib/ai-health.ts), as it does for the website's demo.
    await recordServerEvent(createAdminSupabase(), { event: "story_failed", path: "/api/app/first-story", metadata: { reason: error.reason, demo: true } });
    return refuse(503, "unavailable", "Our story writer could not finish this one. Your free story is still yours. Try again in a minute.", { example: exampleFor(framework) });
  }
}

/** The two writers, called as the website's demo calls them with nothing chosen. */
const write = ({ observations, ageGroup, childName, framework }: { observations: string; ageGroup: string | undefined; childName: string; framework: AnyFrameworkId }) => {
  const plain = { observations, ageGroup, childName, tone: normalizeTone(undefined), depth: normalizeDepth(undefined), pedagogyFocus: normalizePedagogyFocus(undefined), educatorNames: [] };
  if (isInternationalFramework(framework)) return generateInternationalStory({ ...plain, framework });
  const home = normalizeFramework(framework);
  return generateLearningStory({ ...plain, framework: home, includeTeReoLevel: home === "NZ" ? normalizeTeReoLevel(undefined) : "low", includeKowhitiWhakapae: false, includeTapasa: false });
};

/**
 * A draft the writer really wrote from a made-up note, already on the website.
 * It has a shape of its own, so it can never be taken for the story they asked
 * for, and the app shows the label with it.
 */
function exampleFor(framework: AnyFrameworkId) {
  const { note, story: text } = framework === "AU" ? (REAL_EXAMPLES.find((one) => one.slug === "one-feeding-au") as (typeof REAL_EXAMPLES)[number]) : DEMO_EXAMPLES[framework];
  return { label: "An example we wrote earlier. Not your note.", framework, frameworkName: FRAMEWORK_NAME[framework], note, title: titleOf({ text, storedTitle: null, childName: null }), text, blocks: storyBlocks(text) };
}
