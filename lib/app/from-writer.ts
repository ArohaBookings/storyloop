import { asList, asRecord, asText, cut, type Loose } from "@/lib/app/reading";
import type { PageRow } from "@/lib/app/story-page";
import type { AnyFrameworkId } from "@/lib/international-frameworks";
import { STORY_READS } from "@/lib/app/note";

/** What the writer answers beside the story, kept with it. The same names as app/api/generate/route.ts saves. */
export const FROM_WRITER = [
  "storyTitle", "learningSummary", "childVoice", "curriculumLinks", "learningDispositions", "socialEmotionalLinks", "culturalConnections", "whanauConnection", "assumptions",
  "evidenceAnchors", "educatorChecks", "pedagogyLinks", "frameworkEvidence", "storyQuality", "privacyGuardian", "familyQuestion", "followUpPrompt",
] as const;

/**
 * What the writer answered, with the note as far as the writer read it, as the row it is saved in (29 December 2026): for a
 * story written before there is an account, one that is being kept after
 * signing in, and one that was counted but could not be saved. Pure.
 */
export function rowFromWriter(said: Loose, about: { note: string; childName: string | null; childId: string | null; ageGroup: string | null; framework: AnyFrameworkId; more?: Loose }): PageRow {
  const now = new Date().toISOString();
  const nextSteps = asList(said.nextSteps);
  return {
    id: null, child_id: about.childId, child_name: about.childName, age_group: about.ageGroup, observations: cut(about.note, STORY_READS), story_text: asText(said.story) ?? "",
    outcomes: asList(said.outcomes), next_steps: nextSteps, location: about.framework, created_at: now, updated_at: now,
    metadata: {
      ...Object.fromEntries(FROM_WRITER.filter((key) => said[key] !== undefined).map((key) => [key, said[key]])),
      followUpStatus: "open", nextStepProgress: nextSteps.map((text) => ({ text, status: "planned" })), ...asRecord(about.more),
    },
  };
}

/** When it happened, by the phone. Not a time still to come, and not from another term. Pure. */
export function whenItHappened(value: unknown): string | null {
  const at = typeof value === "string" ? Date.parse(value) : NaN;
  return at <= Date.now() && at >= Date.now() - 60 * 86_400_000 ? new Date(at).toISOString() : null;
}

/** The row's own columns, for saving it: the database gives it its id and its times. */
export const columnsOf = ({ child_id, child_name, age_group, observations, story_text, outcomes, next_steps, metadata, location }: PageRow, userId: string) =>
  ({ user_id: userId, child_id, child_name, age_group, observations, story_text, outcomes, next_steps, metadata, location, word_count: story_text.split(/\s+/).filter(Boolean).length });
