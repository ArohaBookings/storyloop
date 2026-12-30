import { answer, notFound } from "@/lib/app/answers";
import { NEWEST, withAnOwner, withChild } from "@/lib/app/children";
import type { AppPerson } from "@/lib/app/guard";
import { asList, asRecord, asText, howMany, rows } from "@/lib/app/reading";
import { fold } from "@/lib/child-names";
import { looksLikeAName } from "@/lib/whole-room";
import { buildCurriculumCompass } from "@/lib/curriculum-compass";
import { storiesOf } from "@/lib/following-on";
import { normalizeAnyFramework, type AnyFrameworkId } from "@/lib/international-frameworks";
import { buildOwnSignals, describeSignal, type PracticeRecord } from "@/lib/practice-signals";
import { buildStoryInsights } from "@/lib/story-insights";
import { buildYearBoard, teachingYear, yearStart, YEAR_THIN_STORIES, type YearChild, type YearStory } from "@/lib/year-board";

/**
 * What a set of stories shows over time (29 December 2026): learning threads,
 * the year, and what they came back to. Counted from what was saved by the
 * website's own functions; no model is asked.
 */
type ThreadStory = { id: string; child_id: string | null; child_name: string | null; outcomes: string[] | null; next_steps: string[] | null; metadata: unknown; location: string | null; created_at: string };

/** The curriculum of what they are looking at, or their own when there is nothing yet: a new educator in Aotearoa never sees EYLF. */
export const frameworkOf = (newest: { location: string | null } | undefined, { profile }: AppPerson): AnyFrameworkId => normalizeAnyFramework(newest ? newest.location : profile.story_preferences.defaultFramework);

const STRANDS: Record<AnyFrameworkId, string> = { NZ: "Te Whāriki strands over time", AU: "EYLF outcomes over time", UK: "EYFS areas of learning over time", IE: "Aistear Themes over time" };
/** buildStoryInsights gives this name to stories with no child on them. */
const NO_CHILD = "Unassigned stories";

export async function readThreads(person: AppPerson, childId: string | null): Promise<Response> {
  const { supabase, user } = person;
  const [stories, children] = await Promise.all([
    rows<ThreadStory>(supabase.from("stories").select("id, child_id, child_name, outcomes, next_steps, metadata, location, created_at").eq("user_id", user.id).order("created_at", { ascending: false }).limit(NEWEST)),
    rows<{ id: string; name: string }>(supabase.from("child_profiles").select("id, name").eq("user_id", user.id).order("name").limit(200)),
  ]);
  const child = childId === null ? null : children.find((one) => one.id === childId);
  if (child === undefined) return notFound("child");
  const chosen = child ? storiesOf(withAnOwner(stories, children), child) : stories;
  // One child is one thread, however the name was typed: "Hemi" on an old story is Hēmi, when there is only one.
  const named = withChild(chosen, children).map((story) => ({ ...story, child_name: children.find((one) => one.id === story.child_id)?.name ?? story.child_name }));
  const insights = buildStoryInsights(named);
  const framework = frameworkOf(chosen[0], person);
  return answer({
    childId: child?.id ?? null, childName: child?.name ?? null, chips: children.map(({ id, name }) => ({ id, name })), framework, strandsTitle: STRANDS[framework],
    totalStories: insights.totalStories, reflectedStories: insights.reflectedStories, revisitedStories: insights.revisitedStories, openFollowUps: insights.openFollowUps,
    dispositions: insights.dispositions, curriculum: insights.curriculum,
    strands: buildCurriculumCompass(framework, chosen).map(({ id, label, shortLabel, count }) => ({ id, label, shortLabel, count })),
    threads: insights.children.map((thread) => {
      // Two children with one name are one row here, so it opens neither of them.
      const ids = new Set(named.filter((story) => (story.child_name?.trim() || NO_CHILD) === thread.name).map((story) => story.child_id));
      const [only] = [...ids];
      return { name: thread.name, childId: ids.size === 1 ? only ?? null : null, storyCount: thread.storyCount, latestAt: thread.latestDate || null, dispositions: thread.dispositions, nextSteps: thread.openNextSteps };
    }),
  });
}

const ONLY_A_NAME = "name:";
/**
 * The website's board knows a child by a number, or by the first word of the name: "Te Ao" is "Te", and Mia R's stories are
 * put with Mia T's. In the app most children are only a name, so each is given a number for the sums, by the whole name,
 * and it is taken off again. A name that two saved children share stays by itself, and nobody guesses. "Mia and Tama" and
 * "The group" are no child, here as in the class list: those stories are counted in the year and under nobody. Pure.
 */
export function boardOf(children: YearChild[], stories: YearStory[], when: Date) {
  const key = (name: string | null) => fold(name ?? "").replace(/\s+/g, " ");
  const saved = new Set(children.map((child) => key(child.name)));
  const own = withChild(stories, children).map((story) => (!story.child_id && !looksLikeAName(story.child_name ?? "") ? { ...story, child_name: null } : story.child_id || !key(story.child_name) || saved.has(key(story.child_name)) ? story : { ...story, child_id: `${ONLY_A_NAME}${key(story.child_name)}` }));
  // The oldest story comes first, so the name is spelled as it was the last time.
  const named = new Map(own.flatMap((story): Array<[string, YearChild]> => (story.child_id?.startsWith(ONLY_A_NAME) ? [[story.child_id, { id: story.child_id, name: (story.child_name ?? "").replace(/\s+/g, " ").trim(), age_group: null, interests: [], home_languages: [] }]] : [])));
  const board = buildYearBoard([...children, ...named.values()], own, when);
  return { ...board, rows: board.rows.map((row) => (row.id?.startsWith(ONLY_A_NAME) ? { ...row, id: null } : row)) };
}

/** The year in one tap: this teaching year or the one before, because many are still writing it up in January. */
export async function readYear({ supabase, user }: AppPerson, asked: string | null): Promise<Response> {
  const now = new Date();
  const thisYear = teachingYear(now);
  const year = Number(asked) === thisYear - 1 ? thisYear - 1 : thisYear;
  const within = (columns: string, one: number, options?: { count: "exact"; head: true }) =>
    supabase.from("stories").select(columns, options).eq("user_id", user.id).gte("created_at", yearStart(one).toISOString()).lt("created_at", yearStart(one + 1).toISOString());
  const [children, stories, ...counts] = await Promise.all([
    rows<YearChild>(supabase.from("child_profiles").select("id, name, age_group, interests, home_languages").eq("user_id", user.id).order("name")),
    rows<YearStory>(within("child_id, child_name, created_at, outcomes, next_steps", year).order("created_at", { ascending: true }).limit(5000)),
    ...[thisYear, thisYear - 1].map((one) => howMany(within("id", one, { count: "exact", head: true }))),
  ]);
  // The board works out its year from the moment it is given, so give it one in the middle of the year asked for.
  const board = boardOf(children, stories, new Date(`${year}-07-01T00:00:00Z`));
  return answer({ ...board, needed: YEAR_THIN_STORIES, years: [thisYear, thisYear - 1].filter((_, index) => counts[index] > 0) });
}

/** What you came back to: a next step marked as tried or worth continuing, twice or more. */
export async function readPractice({ supabase, user }: AppPerson): Promise<Response> {
  const stories = await rows<{ outcomes: unknown; metadata: unknown }>(supabase.from("stories").select("outcomes, metadata").eq("user_id", user.id).order("created_at", { ascending: false }).limit(500));
  // The sums compare in small letters; this keeps each tag as it was saved.
  const asSaved = new Map<string, string>();
  const records = stories.flatMap((story) => {
    const more = asRecord(story.metadata);
    const themes = [...asList(story.outcomes), ...asList(more.learningDispositions)];
    for (const theme of themes) { const small = theme.trim().toLowerCase(); if (!asSaved.has(small)) asSaved.set(small, theme.trim()); }
    return (Array.isArray(more.nextStepProgress) ? more.nextStepProgress : []).map(asRecord).flatMap((step): PracticeRecord[] => {
      const text = asText(step.text);
      const outcome = step.status === "tried" || step.status === "continue" ? step.status : "planned";
      return text ? themes.map((theme) => ({ serviceId: user.id, theme, text, outcome })) : [];
    });
  });
  const signals = buildOwnSignals({ records }).slice(0, 25);
  return answer({ signals: signals.map((signal) => ({ theme: asSaved.get(signal.theme) ?? signal.theme, phrase: signal.phrase, revisited: signal.revisited, worthContinuing: signal.worthContinuing, sentence: describeSignal(signal, "own") })) });
}
