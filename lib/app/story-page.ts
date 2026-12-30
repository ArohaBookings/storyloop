import { firstTextOf } from "@/lib/app/first-text";
import type { AppPerson } from "@/lib/app/guard";
import { asAge, asList, asRecord, asText, row, rows, type Loose } from "@/lib/app/reading";
import { happenedAt, storyBlocks, titleOf } from "@/lib/app/story-view";
import { checkMyStory, childWordsOf, type StoryCheckResult } from "@/lib/check-my-story";
import { buildExportPacks } from "@/lib/export-packs";
import { familyLinkState, type FamilyLinkRow } from "@/lib/family-link";
import { isStoryId, readLoop } from "@/lib/following-on-server";
import { FRAMEWORK_LABELS, normalizeAnyFramework, type AnyFrameworkId } from "@/lib/international-frameworks";
import { hasFeatureAccess } from "@/lib/plans";
import { matchSources, observationSentences } from "@/lib/source-lines";
import { CHECK_COLUMNS } from "@/lib/story-check-server";
import { educatorFirstName, educatorView, type CheckRow, type EducatorCheckView } from "@/lib/story-check";
import { createAdminSupabase } from "@/lib/supabase/admin";
import { wallCardUrl } from "@/lib/wall-card";

/**
 * One story with everything its screen shows (29 December 2026). The app draws
 * it with one shape wherever a story comes from: opened from the list, just
 * written, written before there was an account, or kept after signing in.
 *
 * Two parts, so they can never drift: storyPage() turns a row and what stands
 * around it into the answer, and readStoryPage() reads both for a saved one.
 */
export type PageRow = {
  id: string | null;
  child_id: string | null;
  child_name: string | null;
  age_group: string | null;
  observations: string | null;
  story_text: string;
  outcomes: unknown;
  next_steps: unknown;
  metadata: unknown;
  location: string | null;
  created_at: string;
  updated_at: string;
};
export type SavedRow = PageRow & { id: string };
const isSaved = (one: PageRow): one is SavedRow => one.id !== null;
export const PAGE_COLUMNS = "id, child_id, child_name, age_group, observations, story_text, outcomes, next_steps, metadata, location, created_at, updated_at";

export type Around = {
  family: { shared: boolean; openLinks: number; replies: number; unseenReplies: number };
  leader: EducatorCheckView;
  centreReview: { status: "looks_good" | "note"; note: string | null; reviewer: string | null; at: string; centreName: string | null; seen: boolean } | null;
  wallCard: { id: string; code: string; status: string; expiresAt: string; url: string } | null;
  loopSteps: number;
};
/** A story nobody else has seen: written before there was an account. */
export const NOBODY_AROUND: Around = { family: { shared: false, openLinks: 0, replies: 0, unseenReplies: 0 }, leader: { state: "none" }, centreReview: null, wallCard: null, loopSteps: 0 };

/** The curriculum, short enough for a chip. */
export const FRAMEWORK_NAME: Record<AnyFrameworkId, string> = { NZ: FRAMEWORK_LABELS.NZ.curriculum, AU: "EYLF", UK: "EYFS", IE: "Aistear" };
/** The website's own keys are other companies' product names. In the order buildExportPacks gives them. */
const LAYOUTS = ["story", "portfolio", "short", "family"] as const;
const STEP = new Set(["tried", "continue"]);

/** Nobody has ticked one, or written a line under it. */
export const noStepTouched = (steps: unknown) => !(Array.isArray(steps) ? steps : []).map(asRecord).some((step) => STEP.has(String(step.status)) || asText(step.note));

/** Each with its mark. Its place in this list is its place in the one that is saved back. */
export function nextStepsOf(saved: Pick<PageRow, "next_steps">, more: Loose) {
  const marked = (Array.isArray(more.nextStepProgress) ? more.nextStepProgress : []).map(asRecord).flatMap((step) => {
    const text = asText(step.text);
    return text ? [{ text, status: STEP.has(String(step.status)) ? String(step.status) : "planned", note: asText(step.note) }] : [];
  });
  // Written again: the new ones are in the column, and nobody has done anything with the old. A step they have tried stays.
  const now = asList(saved.next_steps);
  return marked.length && !(now.length && noStepTouched(more.nextStepProgress)) ? marked : now.map((text) => ({ text, status: "planned", note: null }));
}

/** One list for "2 things to check before you share": a serious privacy flag can never sit below it. */
export function checksOf(more: Loose) {
  const issues = (Array.isArray(asRecord(more.privacyGuardian).issues) ? (asRecord(more.privacyGuardian).issues as unknown[]) : []).map(asRecord).flatMap((issue) => {
    const text = asText(issue.detail);
    return text ? [{ kind: "privacy", severity: asText(issue.severity), title: asText(issue.label), text }] : [];
  });
  const own = asList(more.educatorChecks).map((text) => ({ kind: "check", severity: null, title: null, text }));
  return [...issues.filter((issue) => issue.severity === "high"), ...own, ...issues.filter((issue) => issue.severity !== "high")];
}

/**
 * What a leader looks for, before anybody is asked. The check looks at quotes of four words and more; a short one the note
 * does not have is asked about just the same, so "all four are fine" is not said over it. Pure.
 */
export function withEveryQuote({ looks, summary, items }: Pick<StoryCheckResult, "looks" | "summary" | "items">, notInNote: string[]) {
  if (!notInNote.length || !items.some((item) => item.id === "invented" && item.status === "ok")) return { looks, summary, items };
  const said = notInNote.slice(0, 2);
  const detail = `In quote marks but not in the note: ${said.map((one) => `"${one}"`).join(", ")}. A leader will ask where ${said.length === 1 ? "it" : "they"} came from.`;
  return { looks: looks + 1, summary: `${looks + 1} ${looks ? "things" : "thing"} worth a look.`, items: items.map((item) => (item.id === "invented" ? { ...item, status: "look" as const, detail } : item)) };
}

const words = <K extends string>(value: unknown, keys: readonly K[]): Record<K, string> | null => {
  const found = asRecord(value);
  if (!keys.some((key) => asText(found[key]))) return null;
  return Object.fromEntries(keys.map((key) => [key, typeof found[key] === "string" ? (found[key] as string) : ""])) as Record<K, string>;
};

/**
 * Which piece of the note each line of what happened came from, by the matcher
 * the website runs in the browser (lib/source-lines.ts). Both are there letter
 * for letter, so each can be found in the other. A line that came from two
 * pieces is there twice, and one the note does not have is not there: it is
 * for looking at again, and never "made up". Pure.
 */
function sourcesOf(note: string, text: string, childName: string | null): Array<{ sentence: string; note: string }> {
  try {
    const found = matchSources({ note, text, kind: "story", childName: childName ?? undefined });
    return observationSentences(found).filter((sentence) => sentence.status === "backed").flatMap((sentence) => sentence.sources.flatMap((n) => (found.units[n - 1] ? [{ sentence: sentence.text, note: found.units[n - 1] }] : [])));
  } catch {
    return [];
  }
}

/** The whole answer from a row and what stands around it. Pure. */
export function storyPage(saved: PageRow, around: Around, plan: string | null) {
  const more = asRecord(saved.metadata);
  const framework = normalizeAnyFramework(saved.location);
  const note = saved.observations ?? "";
  const title = titleOf({ text: saved.story_text, storedTitle: more.storyTitle, childName: saved.child_name });
  const outcomes = asList(saved.outcomes);
  const curriculumLinks = asList(more.curriculumLinks);
  const nextSteps = nextStepsOf(saved, more);
  const familyQuestion = asText(more.familyQuestion);
  const learningSummary = asText(more.learningSummary);
  const ticks = asRecord(more.reviewChecklist);
  // What they answered to the writer's question went to the writer and not into the note. It is their words just the same.
  const told = [note, ...asList(more.clarificationAnswers)].join("\n");
  const kept = childWordsOf(saved.story_text, told, { everyQuote: true });
  // A leader is shown the note and never the answers, so what they will ask about is worked out from the note alone.
  const own = withEveryQuote(checkMyStory({ story: saved.story_text, note, outcomes, curriculumLinks, childName: saved.child_name }), childWordsOf(saved.story_text, note, { everyQuote: true }).notInNote);
  const may = (feature: Parameters<typeof hasFeatureAccess>[1]) => hasFeatureAccess(plan, feature);
  const access = {
    layouts: may("exportPacks"), wallCards: may("wallCards"), familyPack: may("familyConnectionPack"), assistant: may("storyAssistant"),
    familyTranslation: may("translationReadability"), familyVoice: may("familyReplyLoop"), quality: may("advancedQualityScore"),
  };
  const quality = asRecord(more.storyQuality);

  return {
    story: {
      id: saved.id,
      title,
      text: saved.story_text,
      firstText: firstTextOf(more, saved.story_text),
      blocks: storyBlocks(saved.story_text),
      note,
      childId: saved.child_id,
      childName: asText(saved.child_name),
      ageGroup: asAge(saved.age_group),
      framework,
      frameworkName: FRAMEWORK_NAME[framework],
      createdAt: saved.created_at,
      happenedAt: happenedAt(more.observedAt, saved.created_at),
      updatedAt: saved.updated_at,
      // Set only when the educator saves the text or a mark, unlike updated_at, which a family pack moves too.
      editedAt: asText(more.editedAt),
      outcomes,
      learningSummary,
      childVoice: asText(more.childVoice),
      curriculumLinks,
      frameworkEvidence: asList(more.frameworkEvidence),
      learningDispositions: asList(more.learningDispositions),
      socialEmotionalLinks: asList(more.socialEmotionalLinks),
      culturalConnections: asList(more.culturalConnections),
      whanauConnection: asText(more.whanauConnection),
      assumptions: asList(more.assumptions),
      evidenceAnchors: asList(more.evidenceAnchors),
      pedagogyLinks: asList(more.pedagogyLinks),
      familyQuestion,
      followUpPrompt: asText(more.followUpPrompt),
      nextSteps,
      educatorReflection: asText(more.educatorReflection),
      followUpStatus: more.followUpStatus === "open" || more.followUpStatus === "revisited" ? more.followUpStatus : null,
      whanauVoice: asText(more.whanauVoice),
      reviewChecklist: Object.keys(ticks).length ? { evidence: ticks.evidence === true, childVoice: ticks.childVoice === true, curriculum: ticks.curriculum === true, culture: ticks.culture === true, privacy: ticks.privacy === true } : null,
      reviewedAt: asText(more.reviewedAt),
    },
    checks: checksOf(more),
    sources: sourcesOf(note, saved.story_text, saved.child_name),
    // Most notes have no quote marks in them, and a quote the note does not have is worst just there.
    wordsKept: kept.total > 0 || kept.notInNote.length > 0 ? { kept: kept.kept, total: kept.total, leftOut: kept.leftOut, notInNote: kept.notInNote } : null,
    ownCheck: own,
    family: around.family,
    leader: around.leader,
    centreReview: around.centreReview,
    wallCard: around.wallCard,
    loopSteps: around.loopSteps,
    made: {
      parentVersion: asText(more.parentFriendlyVersion),
      familyPack: words(more.familyConnectionPack, ["familyMessage", "familyQuestion", "homeConnection", "photoCaption", "handoverNote", "teacherCheck"]),
      translation: words(more.familyTranslationPack, ["language", "translatedMessage", "plainEnglishVersion", "readingLevelNote", "teacherCheck"]),
    },
    layouts: access.layouts
      ? buildExportPacks({
          childName: saved.child_name, story: saved.story_text, storyTitle: title, observations: note, learningSummary: learningSummary ?? "", curriculumLinks, outcomes,
          nextSteps: nextSteps.map((step) => step.text), familyQuestion: familyQuestion ?? "", framework,
        }).map(({ label, description, text }, index) => ({ key: LAYOUTS[index], label, description, text }))
      : [],
    quality: access.quality && more.storyQuality ? { score: typeof quality.score === "number" ? quality.score : null, strengths: asList(quality.strengths), issues: asList(quality.issues) } : null,
    access,
  };
}
export type StoryPage = ReturnType<typeof storyPage>;

type ReviewRow = { centre_id: string; status: string; note: string | null; reviewer_id: string | null; updated_at: string; author_seen_at: string | null };

/** What stands around one saved story. The family, leader and centre tables answer only the server, so each read names the owner. */
async function readAround({ supabase, user }: AppPerson, saved: SavedRow): Promise<Around> {
  const admin = createAdminSupabase();
  const from = asRecord(saved.metadata).sourceStoryId;
  const [share, replies, check, review, card, loop] = await Promise.all([
    row<{ child_id: string }>(admin.from("family_shares").select("child_id").eq("story_id", saved.id).eq("user_id", user.id).maybeSingle()),
    rows<{ seen_at: string | null }>(admin.from("family_replies").select("seen_at").eq("story_id", saved.id).eq("user_id", user.id).limit(200)),
    row<CheckRow>(admin.from("story_checks").select(CHECK_COLUMNS).eq("story_id", saved.id).eq("user_id", user.id).order("created_at", { ascending: false }).limit(1).maybeSingle()),
    row<ReviewRow>(admin.from("centre_story_reviews").select("centre_id, status, note, reviewer_id, updated_at, author_seen_at").eq("story_id", saved.id).eq("author_id", user.id).order("updated_at", { ascending: false }).limit(1).maybeSingle()),
    row<{ id: string; code: string; status: string; expires_at: string }>(supabase.from("wall_cards").select("id, code, status, expires_at").eq("source_story_id", saved.id).eq("user_id", user.id).order("created_at", { ascending: false }).limit(1).maybeSingle()),
    isStoryId(from) ? readLoop(supabase, user.id, saved.id) : Promise.resolve({ steps: [] }),
  ]);
  const childId = share?.child_id ?? saved.child_id;
  const [links, reviewer, centre] = await Promise.all([
    childId ? rows<Pick<FamilyLinkRow, "expires_at" | "revoked_at">>(admin.from("family_links").select("expires_at, revoked_at").eq("child_id", childId).eq("user_id", user.id).limit(40)) : Promise.resolve([]),
    review?.reviewer_id ? row<{ full_name: string | null }>(admin.from("profiles").select("full_name").eq("id", review.reviewer_id).maybeSingle()) : Promise.resolve(null),
    review ? row<{ name: string }>(admin.from("centres").select("name").eq("id", review.centre_id).maybeSingle()) : Promise.resolve(null),
  ]);
  return {
    family: { shared: Boolean(share), openLinks: links.filter((link) => familyLinkState(link) === "open").length, replies: replies.length, unseenReplies: replies.filter((reply) => !reply.seen_at).length },
    leader: educatorView(check),
    centreReview: review ? { status: review.status === "note" ? "note" : "looks_good", note: review.note, reviewer: reviewer ? educatorFirstName(reviewer.full_name) : null, at: review.updated_at, centreName: centre?.name ?? null, seen: Boolean(review.author_seen_at) } : null,
    wallCard: card ? { id: card.id, code: card.code, status: card.status, expiresAt: card.expires_at, url: wallCardUrl(card.code) } : null,
    loopSteps: loop.steps.length,
  };
}

/** The saved story with everything around it. Null when it is not there, or not theirs. Throws when a read fails. */
export async function readStoryPage(person: AppPerson, id: string): Promise<StoryPage | null> {
  const saved = await row<SavedRow>(person.supabase.from("stories").select(PAGE_COLUMNS).eq("id", id).eq("user_id", person.user.id).maybeSingle());
  return saved ? storyPage(saved, await readAround(person, saved), person.profile.plan) : null;
}

/**
 * The page of a story that has just been written, sent with it so the app draws
 * every story one way and waits for nothing. Null when it cannot be made: a
 * story is never lost over what stands around it.
 */
export async function pageOf(what: string, saved: PageRow, person: AppPerson | null): Promise<StoryPage | null> {
  try {
    const around = person && isSaved(saved) ? await readAround(person, saved) : NOBODY_AROUND;
    return storyPage(saved, around, person?.profile.plan ?? "free");
  } catch (error) {
    console.error(`App ${what}: the story is there, and its page could not be made.`, error instanceof Error ? error.message : "unknown");
    return null;
  }
}
