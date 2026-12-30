import { answer, notFound, refuse } from "@/lib/app/answers";
import { childOfMoment, nameFrom, NEWEST, readChildren, storiesOfChild, whichChild, withChild, type Everyone, type NamedStory } from "@/lib/app/children";
import type { AppPerson } from "@/lib/app/guard";
import { asAge, asList, asRecord, howMany, row, rows, type Loose } from "@/lib/app/reading";
import { readServiceDay, type ServiceDay } from "@/lib/app/service-day";
import { nextStepsOf } from "@/lib/app/story-page";
import { LIST_COLUMNS, listTitle, pageFrom, ROW_COLUMNS, storyRows, type ListRow, type WholeRow } from "@/lib/app/story-rows";
import { happenedAt } from "@/lib/app/story-view";
import { fold, sameName } from "@/lib/child-names";
import { familyLinkState, quotedPhrases, type FamilyLinkRow } from "@/lib/family-link";
import { lastTime } from "@/lib/following-on";
import { isStoryId } from "@/lib/following-on-server";
import { buildLearningRecord, passportFilename, type PassportOwnWords } from "@/lib/learning-passport";
import { hasFeatureAccess } from "@/lib/plans";
import { createAdminSupabase } from "@/lib/supabase/admin";
import { buildTermWeather } from "@/lib/term-weather";
import { addDays, JURISDICTION_LABEL, termSoFar } from "@/lib/terms";
import { buildTransitionPack, cleanDestination, MAX_PACK_STORIES, packStoryFromRow, resolvePackSelection } from "@/lib/transition-pack";

type ChildRow = {
  id: string; name: string; age_group: string | null; interests: string[] | null; developmental_focus: string | null; notes: string | null;
  whanau_aspirations: string | null; home_languages: string[] | null; created_at: string; updated_at: string; voice_consent_at: string | null;
};
const CHILD_COLUMNS = "id, name, age_group, interests, developmental_focus, notes, whanau_aspirations, home_languages, created_at, updated_at, voice_consent_at";

/** Their own child, or null: somebody else's looks the same as one that never was. */
const readChild = ({ supabase, user }: AppPerson, id: string) =>
  isStoryId(id) ? row<ChildRow>(supabase.from("child_profiles").select(CHILD_COLUMNS).eq("id", id).eq("user_id", user.id).maybeSingle()) : Promise.resolve(null);

/** One child (29 December 2026): who they are, their stories, what was said and planned, what their family wrote back, and what a delete would take. */
export async function readChildPage(person: AppPerson, id: string): Promise<Response> {
  if (!isStoryId(id)) return notFound("child");
  const [child, everyone] = await Promise.all([readChild(person, id), readChildren(person)]);
  if (!child) return notFound("child");
  const page = await childPage(person, child, everyone);
  // A reply whose story has gone is read here or nowhere, so it has now been read.
  const read = page.family.replies.filter((reply) => !reply.storyId && !reply.seen).map((reply) => reply.id);
  if (read.length) {
    const { error } = await createAdminSupabase().from("family_replies").update({ seen_at: new Date().toISOString() }).eq("user_id", person.user.id).in("id", read);
    if (error) console.error("App child: a family's reply was not marked as read:", error.message);
  }
  return answer(page);
}

/** The same page for a child who is only a name in stories, or for the saved child who has that name by now. */
export async function readNamedPage(person: AppPerson, body: unknown): Promise<Response> {
  const name = nameFrom(asRecord(body).name);
  if (!name) return refuse(400, "invalid", "Which child?");
  const everyone = await readChildren(person);
  const [saved, another] = everyone.profiles.filter((child) => sameName(child.name, name));
  if (another) return whichChild(name);
  if (saved) return readChildPage(person, saved.id);
  const only = everyone.known.find((child) => child.childId === null && sameName(child.name, name));
  return only ? answer(await childPage(person, { id: null, name: only.name }, everyone)) : notFound("child");
}

/** The most a page shows at once, and how far back it looks for what a child said and what was planned. */
const STORIES_SHOWN = 50;
const LOOKED_THROUGH = 100;
const QUOTES_SHOWN = 20;
const STEPS_SHOWN = 40;
const REPLIES_SHOWN = 30;

type WholeStory = WholeRow & { age_group: string | null; observations: string | null; next_steps: unknown; steps: unknown; child_voice: string | null };
const WHOLE_COLUMNS = `${ROW_COLUMNS}, age_group, observations, next_steps, steps:metadata->nextStepProgress, child_voice:metadata->>childVoice`;
type LinkRow = Pick<FamilyLinkRow, "id" | "label" | "language" | "expires_at" | "revoked_at" | "last_opened_at" | "open_count">;
type ReplyRow = { id: string; link_id: string; story_id: string | null; body: string; body_en: string | null; created_at: string; seen_at: string | null };

/** For looking one up in the other: letters and numbers only, so a comma, a capital or a macron is no difference. */
const plain = (text: string) => ` ${fold(text).replace(/'/g, "").replace(/[^\p{L}\p{N}]+/gu, " ").trim()} `;

/** Whether the story as it stands still has these words: somebody may have put them right since. Pure. */
const isStillIn = (words: string, story: string) => plain(story).includes(plain(words));

/** What the child said in one story: only what is inside the quote marks, because what is round them is a grown-up's. Pure. */
const saidIn = ({ child_voice, story_text }: WholeStory): string[] =>
  [...new Set(quotedPhrases(child_voice ?? "").map((words) => words.replace(/[\s,;:]+$/, "")).filter((words) => plain(words).trim() && isStillIn(words, story_text)))];

async function childPage(person: AppPerson, child: ChildRow | { id: null; name: string }, everyone: Everyone) {
  const { supabase, user, profile } = person;
  const { id } = child;
  const theirs = storiesOfChild(everyone, child);
  const admin = createAdminSupabase();
  // Nobody has saved a child who is only a name, so no family has a link to them and no words of theirs are kept.
  const [{ dayOf }, found, moments, links, replies, words] = await Promise.all([
    readServiceDay(person),
    theirs.length ? rows<WholeStory>(supabase.from("stories").select(WHOLE_COLUMNS).eq("user_id", user.id).in("id", pageFrom(theirs, null, LOOKED_THROUGH).page.map((one) => one.id))) : [],
    rows<{ id: string; child_id: string | null; child_name: string | null; note: string; status: string; observed_at: string }>(supabase.from("daily_captures").select("id, child_id, child_name, note, status, observed_at").eq("user_id", user.id).in("status", ["captured", "planned"]).order("observed_at", { ascending: false }).limit(500)),
    id ? rows<LinkRow>(admin.from("family_links").select("id, label, language, expires_at, revoked_at, last_opened_at, open_count").eq("child_id", id).eq("user_id", user.id).order("created_at", { ascending: false }).limit(200)) : [],
    id ? rows<ReplyRow>(admin.from("family_replies").select("id, link_id, story_id, body, body_en, created_at, seen_at").eq("child_id", id).eq("user_id", user.id).order("created_at", { ascending: false }).limit(1000)) : [],
    id ? howMany(supabase.from("child_voice_notes").select("id", { count: "exact", head: true }).eq("child_id", id).eq("user_id", user.id)) : 0,
  ]);
  const { page: whole } = pageFrom(found, null, LOOKED_THROUGH);
  const shown = replies.slice(0, REPLIES_SHOWN);
  const untitled = [...new Set(shown.flatMap(({ story_id }) => (story_id && !whole.some((story) => story.id === story_id) ? [story_id] : [])))];
  const [rowsShown, others] = await Promise.all([
    storyRows(person, whole.slice(0, STORIES_SHOWN)),
    untitled.length ? rows<ListRow>(supabase.from("stories").select(LIST_COLUMNS).eq("user_id", user.id).in("id", untitled)) : [],
  ]);
  const titles = new Map([...whole, ...others].map((story) => [story.id, listTitle(story)]));

  const [newest] = whole;
  const last = newest ? lastTime({ ...newest, metadata: { nextStepProgress: newest.steps } }, child.name, theirs.length) : null;
  const isTheirs = (moment: { child_id: string | null; child_name: string | null }) => { const whose = childOfMoment(everyone.known, moment); return whose !== undefined && whose.childId === id && (id !== null || whose.name === child.name); };
  const may = (feature: Parameters<typeof hasFeatureAccess>[1]) => hasFeatureAccess(profile.plan, feature);
  // Shown with the day it happened, so in the order of those days.
  const when = (story: WholeStory) => happenedAt(story.observed_at, story.created_at);
  const byDay = [...whole].sort((a, b) => Date.parse(when(b)) - Date.parse(when(a)));
  return {
    child: shownChild(child, whole, theirs),
    storyCount: theirs.length,
    stories: rowsShown,
    nextCursor: pageFrom(theirs, null, STORIES_SHOWN).nextCursor,
    lastTime: last ? { storyId: last.id, at: when(newest), saw: last.saw, plan: last.plan || null } : null,
    quotes: byDay.flatMap((story) => saidIn(story).map((said) => ({ words: said, storyId: story.id, day: dayOf(when(story)) }))).slice(0, QUOTES_SHOWN),
    nextSteps: byDay.flatMap((story) => nextStepsOf(story, { nextStepProgress: story.steps }).map((step, i) => ({ storyId: story.id, i, ...step, day: dayOf(when(story)) }))).slice(0, STEPS_SHOWN),
    family: {
      links: links.filter((link) => familyLinkState(link) === "open").map((link) => ({ id: link.id, label: link.label ?? "Family", opened: (link.open_count ?? 0) > 0, lastOpenedAt: link.last_opened_at, language: link.language })),
      replies: shown.map((reply) => ({
        id: reply.id, storyId: reply.story_id, storyTitle: (reply.story_id && titles.get(reply.story_id)) || null, from: links.find((link) => link.id === reply.link_id)?.label ?? "Family",
        body: reply.body, bodyEn: reply.body_en, at: reply.created_at, seen: Boolean(reply.seen_at),
      })),
    },
    notesWaiting: moments.filter(isTheirs).map((moment) => ({ id: moment.id, note: moment.note, status: moment.status, observedAt: moment.observed_at })),
    unseenReplies: replies.filter((reply) => !reply.seen_at && reply.story_id).length,
    words: { count: words, consentAt: "voice_consent_at" in child ? child.voice_consent_at : null },
    deleting: { storiesKept: theirs.length, familyLinks: links.filter((link) => !link.revoked_at).length, familyReplies: replies.length, words },
    access: { words: may("childVoice"), passport: may("learningPassport"), transitionPack: may("transitionPack"), threads: may("learningThreads"), termReport: may("termWeather") },
  };
}

/** What is written down about them. Of a name, only what their stories say: how old they were in the newest one that says, and from their first story to their last. Pure. */
function shownChild(child: ChildRow | { id: null; name: string }, whole: WholeStory[], theirs: NamedStory[]) {
  if (child.id === null) {
    const age = whole.map((story) => asAge(story.age_group)).find(Boolean) ?? null;
    return { id: null, name: child.name, ageGroup: age, interests: [], developmentalFocus: null, notes: null, whanauAspirations: null, homeLanguages: [], createdAt: theirs[theirs.length - 1].created_at, updatedAt: theirs[0].created_at };
  }
  return {
    id: child.id, name: child.name, ageGroup: child.age_group, interests: asList(child.interests), developmentalFocus: child.developmental_focus, notes: child.notes,
    whanauAspirations: child.whanau_aspirations, homeLanguages: asList(child.home_languages), createdAt: child.created_at, updatedAt: child.updated_at,
  };
}

/** The phone takes a day up to sixty days back (whenItHappened), so a story about the last week of term may be written well after it. */
const WRITTEN_UP_WITHIN_DAYS = 61;
/** With no calendar for this year, a plain recent window, and the answer says so. */
const FALLBACK_WEEKS = 10;

/** The report on app/(app)/children/[id]/term, from every story about the child: that page misses one written before the child was saved. */
export async function readTermReport(person: AppPerson, id: string): Promise<Response> {
  const { supabase, user } = person;
  const [child, { settings, today, dayOf }, children] = await Promise.all([
    readChild(person, id), readServiceDay(person),
    rows<{ id: string; name: string }>(supabase.from("child_profiles").select("id, name").eq("user_id", user.id).limit(200)),
  ]);
  if (!child) return notFound("child");
  const term = termSoFar(today, settings.jurisdiction);
  const period = term ?? { label: `the last ${FALLBACK_WEEKS} weeks`, start: addDays(today, -FALLBACK_WEEKS * 7), end: today };
  const saved = await rows<{ child_id: string | null; child_name: string | null; created_at: string; metadata: unknown }>(supabase.from("stories").select("child_id, child_name, created_at, metadata").eq("user_id", user.id)
    .gte("created_at", `${addDays(period.start, -1)}T00:00:00Z`).lte("created_at", `${addDays(period.end, WRITTEN_UP_WITHIN_DAYS)}T23:59:59Z`).order("created_at", { ascending: false }).limit(1000));
  const report = buildTermWeather({
    childName: child.name, termLabel: period.label, termStart: period.start, termEnd: period.end,
    stories: withChild(saved, children).filter((story) => story.child_id === child.id).map((story) => ({ date: dayOf(happenedAt(asRecord(story.metadata).observedAt, story.created_at)), dispositions: asList(asRecord(story.metadata).learningDispositions) })),
  });
  return answer({ childId: child.id, place: JURISDICTION_LABEL[settings.jurisdiction], usesTermDates: Boolean(term), ...report });
}

/** What the family's file holds, read exactly as app/api/passport/[childId] reads it, so the screen and the file agree. */
export async function readPassport(person: AppPerson, id: string): Promise<Response> {
  const [child, day] = await Promise.all([readChild(person, id), readServiceDay(person)]);
  if (!child) return notFound("child");
  const record = await learningRecord(person, child, day);
  return answer({ filePath: `/api/passport/${child.id}`, fileName: passportFilename(record), record });
}

type PassportStory = { id: string; created_at: string; next_steps: unknown; metadata: unknown };
const PASSPORT_STORIES = 300;
/**
 * Every story about them for the passport, newest first: those that hang on them, and those from before they were saved,
 * which have only the name. By the rule of their own page, so the two say the same number. The names are compared here,
 * so none is ever in an address.
 */
export async function passportStories({ supabase, user }: Pick<AppPerson, "supabase" | "user">, id: string): Promise<PassportStory[]> {
  const read = () => supabase.from("stories").select("id, created_at, next_steps, metadata").eq("user_id", user.id);
  const [own, unlinked, children] = await Promise.all([
    rows<PassportStory>(read().eq("child_id", id).order("created_at", { ascending: false }).limit(PASSPORT_STORIES)),
    rows<{ id: string; child_id: string | null; child_name: string | null }>(supabase.from("stories").select("id, child_id, child_name").eq("user_id", user.id).is("child_id", null).order("created_at", { ascending: false }).limit(NEWEST)),
    rows<{ id: string; name: string }>(supabase.from("child_profiles").select("id, name").eq("user_id", user.id).limit(200)),
  ]);
  const theirs = withChild(unlinked, children).filter((story) => story.child_id === id).map((story) => story.id).slice(0, PASSPORT_STORIES);
  const older = await Promise.all(Array.from({ length: Math.ceil(theirs.length / 100) }, (_, n) => rows<PassportStory>(read().in("id", theirs.slice(n * 100, (n + 1) * 100)))));
  return [...own, ...older.flat()].sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at)).slice(0, PASSPORT_STORIES);
}

async function learningRecord({ supabase, user }: AppPerson, child: ChildRow, { dayOf }: ServiceDay) {
  const [stories, words] = await Promise.all([
    passportStories({ supabase, user }, child.id),
    rows<{ words: string; provenance: PassportOwnWords["provenance"]; said_at: string }>(supabase.from("child_voice_notes").select("words, provenance, said_at").eq("user_id", user.id).eq("child_id", child.id).order("said_at", { ascending: false }).limit(50)),
  ]);
  return buildLearningRecord({
    child: { name: child.name, ageGroup: child.age_group, interests: child.interests, homeLanguages: child.home_languages, notes: child.notes, developmentalFocus: child.developmental_focus, whanauAspirations: child.whanau_aspirations },
    stories: stories.map((story) => packStoryFromRow({ id: story.id, date: dayOf(happenedAt(asRecord(story.metadata).observedAt, story.created_at)), next_steps: story.next_steps, metadata: story.metadata })),
    ownWords: words.map((one) => ({ words: one.words, saidAt: one.said_at, provenance: one.provenance })),
    generatedAt: new Date().toISOString(),
  });
}

/**
 * The transition pack: one page for whoever has this child next (29 December
 * 2026). By the website's own functions, from every story about them. Copied
 * and never written, and nothing is kept: it is a POST because where a child is
 * going is never put in an address.
 */
export async function makeTransitionPack(person: AppPerson, id: string, body: Loose | null): Promise<Response> {
  const { audience = "teacher", destination: going, storyIds } = body ?? {};
  if ((audience !== "teacher" && audience !== "family") || (going !== undefined && going !== null && typeof going !== "string") || (storyIds !== undefined && !Array.isArray(storyIds))) return refuse(400, "invalid", "That did not send properly. Try again.");
  if (!isStoryId(id)) return notFound("child");
  const { supabase, user } = person;
  const [child, everyone, { dayOf }] = await Promise.all([readChild(person, id), readChildren(person), readServiceDay(person)]);
  if (!child) return notFound("child");
  const { page } = pageFrom(storiesOfChild(everyone, child), null, LOOKED_THROUGH);
  const saved = page.length ? await rows<ListRow & { next_steps: unknown; metadata: unknown }>(supabase.from("stories").select(`${LIST_COLUMNS}, next_steps, metadata`).eq("user_id", user.id).in("id", page.map((one) => one.id))) : [];
  const stories = saved.map((story) => {
    const read = packStoryFromRow({ id: story.id, date: dayOf(happenedAt(story.observed_at, story.created_at)), next_steps: story.next_steps, metadata: story.metadata });
    return { ...read, title: listTitle(story), childVoice: quotedPhrases(read.childVoice ?? "").every((words) => isStillIn(words, story.story_text)) ? read.childVoice : null };
  }).sort((a, b) => b.date.localeCompare(a.date));
  const { ids, trimmed } = resolvePackSelection(stories, storyIds === undefined ? null : asList(storyIds));
  const destination = cleanDestination(going);
  return answer({
    childId: child.id, audience, destination, maxStories: MAX_PACK_STORIES, trimmed,
    choices: stories.map((story) => ({ storyId: story.id, title: story.title, date: story.date, chosen: ids.includes(story.id) })),
    pack: buildTransitionPack({ child: { name: child.name, interests: child.interests, homeLanguages: child.home_languages, whanauAspirations: child.whanau_aspirations }, stories, selectedIds: ids, audience, destination }),
  });
}
