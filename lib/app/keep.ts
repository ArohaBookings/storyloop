import { take } from "@/lib/app/allowance";
import { answer, refuse } from "@/lib/app/answers";
import { columnsOf, rowFromWriter, whenItHappened } from "@/lib/app/from-writer";
import type { AppPerson } from "@/lib/app/guard";
import { asAge, asList, asRecord, asText, cut, rows, type Loose } from "@/lib/app/reading";
import { PAGE_COLUMNS, pageOf, type SavedRow } from "@/lib/app/story-page";
import { STORY_READS } from "@/lib/app/note";
import { cleanKeptStory, frameworkFromStory, KEEP_STORY_MAX_AGE_MS, keptStoryTitle } from "@/lib/keep-story";
import { consumeRateLimit } from "@/lib/rate-limit";
import { hasOtherStories } from "@/lib/story-count";

/**
 * The first story, put in the account once there is one (29 December 2026).
 * The website keeps the note, the story and its curriculum, and loses the
 * child, the next steps and "2 things to check". Here the rest of the answer
 * comes back from the phone and is kept too.
 *
 * No model is asked. The first one kept is a gift and not one of the month's
 * three, with the website's own limit and counts (app/api/stories/keep/route.ts).
 * A phone writes three before there is an account, so the second and the third
 * are two of that month's three.
 */
const TEXT_MAX = 600;
const LIST_MAX = 6;
const TEXTS = ["learningSummary", "childVoice", "whanauConnection", "familyQuestion", "followUpPrompt"];
const LISTS = ["curriculumLinks", "learningDispositions", "socialEmotionalLinks", "culturalConnections", "assumptions", "evidenceAnchors", "educatorChecks", "pedagogyLinks", "frameworkEvidence", "outcomes", "nextSteps"];

const shortText = (value: unknown) => cut(asText(value) ?? "", TEXT_MAX);
const shortList = (value: unknown) => asList(value).slice(0, LIST_MAX).map((one) => cut(one.trim(), TEXT_MAX));
const ticks = (value: unknown) => Object.fromEntries(Object.entries(asRecord(value)).filter(([key, on]) => typeof on === "boolean" && key.length <= 40).slice(0, 20));
const oneOf = <T extends string>(value: unknown, known: readonly T[]) => known.find((one) => one === value) ?? known[0];

/** The rest of the writer's answer, after a week on a phone: only what we know, in the sizes it comes in. Pure. */
function cleanExtras(value: unknown): Loose {
  const sent = asRecord(value);
  const quality = asRecord(sent.storyQuality);
  const privacy = asRecord(sent.privacyGuardian);
  return {
    ...Object.fromEntries(TEXTS.map((key) => [key, shortText(sent[key])])),
    ...Object.fromEntries(LISTS.map((key) => [key, shortList(sent[key])])),
    ...(sent.storyQuality ? { storyQuality: { score: typeof quality.score === "number" ? quality.score : null, passes: quality.passes === true, revisionCount: typeof quality.revisionCount === "number" ? quality.revisionCount : 0, checks: ticks(quality.checks), issues: shortList(quality.issues), strengths: shortList(quality.strengths) } } : {}),
    ...(sent.privacyGuardian ? {
      privacyGuardian: {
        status: oneOf(privacy.status, ["clear", "review", "high"]), checks: ticks(privacy.checks),
        issues: (Array.isArray(privacy.issues) ? privacy.issues : []).map(asRecord).filter((issue) => asText(issue.detail)).slice(0, LIST_MAX).map((issue) => ({ id: shortText(issue.id), label: shortText(issue.label), severity: oneOf(issue.severity, ["review", "high", "info"]), detail: shortText(issue.detail) })),
      },
    } : {}),
  };
}

export async function keepStory(person: AppPerson, body: unknown): Promise<Response> {
  const { user, supabase, profile } = person;
  const sent = asRecord(body);
  const kept = cleanKeptStory(sent);
  if (!kept) return refuse(400, "invalid", "That story could not be kept.");
  const failed = () => refuse(500, "save_failed", "That story could not be saved. It is still on this phone. Try again in a minute.");

  // Sent twice at once, the second waits for the first and gives back the same story.
  const place = await take({ scope: "app-keep", key: user.id, windowMs: 30_000, limit: 1 });
  try {
    for (let look = 0; look < (place.state === "full" ? 12 : 1); look += 1) {
      if (look) await new Promise((done) => setTimeout(done, 250));
      const before = await alreadyKept(person, kept.story);
      if (before) return answer({ ok: true, storyId: before.id, already: true, page: await pageOf("keep", before, person) });
    }
    if (place.state === "full") return failed();
    if (!(await consumeRateLimit({ scope: "keep-story", key: user.id, limit: 3, windowSeconds: 86_400 }))) return refuse(429, "rate_limited", "Try again tomorrow.");

    const observedAt = whenItHappened(sent.observedAt);
    const row = rowFromWriter({ ...cleanExtras(sent.extras), story: kept.story, storyTitle: keptStoryTitle(kept.story) }, {
      note: cut(String(sent.note).trim(), STORY_READS), childName: cut(asText(sent.childName) ?? "", 80) || null, childId: null, ageGroup: cut(asAge(sent.ageGroup) ?? "", 40) || null, framework: kept.framework ?? frameworkFromStory(kept.story) ?? "AU",
      // The owner's numbers read the first two of these.
      more: { keptFromDemo: true, inputMethod: "demo", app: "ios", ...(observedAt ? { observedAt } : {}) },
    });
    const { data, error } = await supabase.from("stories").insert(columnsOf(row, user.id)).select(PAGE_COLUMNS).single();
    if (error || !data) {
      console.error("App keep failed:", error?.message ?? "no row came back");
      return failed();
    }
    const saved = data as SavedRow;
    const now = new Date().toISOString();
    // Their first only when the stories table agrees: a few accounts read 0 with stories saved.
    const isFirst = (profile.total_stories ?? 0) === 0 && (await hasOtherStories(supabase, user.id, saved.id)) !== true;
    const { error: uncounted } = await supabase.from("profiles").update({ total_stories: (profile.total_stories ?? 0) + 1, last_story_at: now, ...(isFirst ? { first_story_created_at: now } : { stories_this_month: (profile.stories_this_month ?? 0) + 1 }) }).eq("id", user.id);
    if (uncounted) console.error("App keep: the story is kept and was not counted.", uncounted.message);
    return answer({ ok: true, storyId: saved.id, already: false, page: await pageOf("keep", saved, person) });
  } finally {
    if (place.state === "taken") await place.giveBack();
  }
}

/** The same story kept already this week, here or on the website. */
async function alreadyKept({ supabase, user }: AppPerson, story: string): Promise<SavedRow | null> {
  const earlier = await rows<SavedRow>(supabase.from("stories").select(PAGE_COLUMNS).eq("user_id", user.id).eq("metadata->>keptFromDemo", "true").gte("created_at", new Date(Date.now() - KEEP_STORY_MAX_AGE_MS).toISOString()).order("created_at", { ascending: false }).limit(30));
  return earlier.find((one) => one.story_text === story) ?? null;
}
