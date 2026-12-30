/**
 * A story as the writer's panel shows it (22 December 2026). /api/generate
 * answers in this shape; a story read back from the stories table after a
 * refresh is put into the same shape here, so it opens with every tool it had.
 * Pure.
 */
export type StoryAnswer = {
  storyId?: string;
  story: string;
  storyTitle?: string;
  basicDraft?: boolean;
  outcomes?: string[];
  curriculumLinks?: string[];
  nextSteps?: string[];
  learningSummary?: string;
  childVoice?: string;
  learningDispositions?: string[];
  socialEmotionalLinks?: string[];
  culturalConnections?: string[];
  assumptions?: string[];
  whanauConnection?: string;
  evidenceAnchors?: string[];
  educatorChecks?: string[];
  pedagogyLinks?: string[];
  frameworkEvidence?: string[];
  storyQuality?: { score?: number; passes?: boolean; revisionCount?: number; issues?: string[]; strengths?: string[] } | null;
  privacyGuardian?: unknown;
  familyQuestion?: string;
  followUpPrompt?: string;
  plan?: string;
  remaining?: number | string;
  storiesUsedThisMonth?: number;
  monthlyStoryLimit?: number | null;
  appliedAccessCode?: string | null;
};

const text = (value: unknown) => (typeof value === "string" ? value : "");
const list = (value: unknown) => (Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : []);
const object = (value: unknown) => (value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : null);

/** The saved row (GET /api/stories/[id]) as an answer, or null when there is no story in it. Pure. */
export function answerFromSaved(saved: unknown): StoryAnswer | null {
  const row = object(saved);
  if (!row || typeof row.story_text !== "string" || !row.story_text) return null;
  const more = object(row.metadata) ?? {};
  return {
    storyId: text(row.id), story: row.story_text, storyTitle: text(more.storyTitle), outcomes: list(row.outcomes), nextSteps: list(row.next_steps),
    curriculumLinks: list(more.curriculumLinks), learningSummary: text(more.learningSummary), childVoice: text(more.childVoice),
    learningDispositions: list(more.learningDispositions), socialEmotionalLinks: list(more.socialEmotionalLinks), culturalConnections: list(more.culturalConnections),
    assumptions: list(more.assumptions), whanauConnection: text(more.whanauConnection), evidenceAnchors: list(more.evidenceAnchors), educatorChecks: list(more.educatorChecks),
    pedagogyLinks: list(more.pedagogyLinks), frameworkEvidence: list(more.frameworkEvidence), storyQuality: object(more.storyQuality) as StoryAnswer["storyQuality"],
    privacyGuardian: object(more.privacyGuardian), familyQuestion: text(more.familyQuestion), followUpPrompt: text(more.followUpPrompt),
  };
}
