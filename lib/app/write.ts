import { NextRequest } from "next/server";
import { POST as generate } from "@/app/api/generate/route";
import { take } from "@/lib/app/allowance";
import { answer, refuse } from "@/lib/app/answers";
import { readChildren } from "@/lib/app/children";
import { columnsOf, rowFromWriter, whenItHappened } from "@/lib/app/from-writer";
import type { AppPerson } from "@/lib/app/guard";
import { STORY_READS } from "@/lib/app/note";
import { asAge, asList, asRecord, asText, cut, row, rows, type Loose } from "@/lib/app/reading";
import { PAGE_COLUMNS, pageOf, type PageRow, type SavedRow } from "@/lib/app/story-page";
import { isStoryId } from "@/lib/following-on-server";
import { normalizeAnyFramework } from "@/lib/international-frameworks";
import { matchSaved, SAVED_NOTE_CHARS, type SavedStory } from "@/lib/room-saved";
import { answerFromSaved } from "@/lib/room-story";
import { inferPrimaryChildName } from "@/lib/story-context";
import { getMonthlyStoryLimit, getRemainingStories } from "@/lib/story-limits";
import { mergeStoryPreferences, normalizeDepth, normalizeTone, sanitizeStoryPreferences } from "@/lib/story-options";
import { childrenInNote, didSomething } from "@/lib/whole-room";
import { whosNext, type NextChoice } from "@/lib/whos-next";

/**
 * A story, once (29 December 2026). /api/generate writes it, saves it and
 * counts it, and is not touched: this goes round it. The website's writer has
 * no way to know that a story was already written when its answer was lost on
 * the way, so a phone that sends again gets a second story and loses a second
 * free one. Here every press has a number, and sending it again finds the
 * story it made.
 *
 * One at a time for each person, and the place is taken BEFORE looking for the
 * story: looked for first, one that was saved between the look and the taking
 * would be written twice.
 */
type Generate = (request: NextRequest) => Promise<Response>;

/** Longer than this route may run (90 seconds), so a place is only ever freed early by a server that has stopped. */
const PLACE_MS = 100_000;
const MINUTE_MS = 60_000;
const DAY_MS = 86_400_000;
const RETRY_SECONDS = 5;

export async function writeStory(person: AppPerson, request: NextRequest, generateStory: Generate = generate): Promise<Response> {
  const { writeId, since, observedAt, momentId, ...forWriter } = asRecord(await request.json().catch(() => null));
  // Nothing sent here can reach the public demo inside /api/generate: this is their own story, saved and counted.
  delete forWriter.demo;
  if (!isStoryId(writeId)) return refuse(400, "invalid", "That did not send properly. Your note is still on this phone. Try again.");
  const press: Press = { writeId, since: typeof since === "number" && Number.isFinite(since) ? since : Date.now(), observedAt: whenItHappened(observedAt), momentId, asked: forWriter };

  const place = await take({ scope: "app-write", key: person.user.id, windowMs: PLACE_MS, limit: 1, keepMs: 5 * MINUTE_MS });
  try {
    const before = await alreadyWritten(person, press);
    if (before) return await finish(person, press, againFrom(person, before), await marked(person, press, before), true);
    if (place.state === "full") return answer({ status: "writing", writeId, retryAfterSeconds: RETRY_SECONDS }, 202);

    const headers = new Headers(request.headers);
    headers.delete("content-length");
    const response = await generateStory(new NextRequest(new URL("/api/generate", request.url), { method: "POST", headers, body: JSON.stringify(forWriter) }));
    const said = asRecord(await response.json().catch(() => null));
    // A refusal, or a question: as the writer said it.
    if (!response.ok || !asText(said.story)) return answer(said, response.status);
    return await finish(person, press, said, await savedOrFrom(person, press, said), false);
  } finally {
    if (place.state === "taken") await place.giveBack();
  }
}

type Press = { writeId: string; since: number; observedAt: string | null; momentId: unknown; asked: Loose };
const noteOf = ({ asked }: Press) => (typeof asked.observations === "string" ? asked.observations : "");

// ---- Has it been written already? ----

/**
 * By its number, or by its words when it was saved and the number never got
 * onto it (lib/room-saved.ts, the website's own rule for a refresh). Phone
 * clocks run fast and slow, so it looks a quarter of an hour further back than
 * the phone says, and never past a week and a day.
 */
async function alreadyWritten({ supabase, user }: AppPerson, press: Press): Promise<SavedRow | null> {
  const note = noteOf(press);
  const since = Math.max(Math.min(press.since, Date.now() - 15 * MINUTE_MS), Date.now() - 8 * DAY_MS);
  const mine = (columns: string) => supabase.from("stories").select(columns).eq("user_id", user.id).order("created_at", { ascending: false });
  const [numbered, recent] = await Promise.all([
    rows<SavedRow>(mine(PAGE_COLUMNS).eq("metadata->>writeId", press.writeId).limit(5)),
    rows<SavedStory>(mine("id, observations, child_id, child_name, created_at").is("metadata->>writeId", null).gte("created_at", new Date(since).toISOString()).limit(200)),
  ]);
  // The same number under other words is a note they changed, and that is a new story. A long note is kept cut short, so it is known by how it starts.
  const known = SAVED_NOTE_CHARS - 10;
  const same = numbered.find(({ observations: kept }) => (note.length <= known ? kept === note : kept?.startsWith(note.slice(0, known))));
  if (same) return same;
  const { it } = matchSaved([{ key: "it", note, name: asText(press.asked.childName) ?? "", childId: asText(press.asked.childId), since }], recent);
  return it ? row<SavedRow>(mine(PAGE_COLUMNS).eq("id", it).maybeSingle()) : null;
}

/** The answer /api/generate gave the first time, from the saved story and what the month has left now. */
function againFrom({ profile }: AppPerson, saved: SavedRow): Loose {
  const left = getRemainingStories(profile);
  return {
    success: true, basicDraft: false, ...answerFromSaved(saved), plan: profile.plan ?? "free", storiesUsedThisMonth: profile.stories_this_month ?? 0,
    monthlyStoryLimit: getMonthlyStoryLimit(profile), appliedAccessCode: profile.applied_access_code, remaining: left ?? "unlimited",
  };
}

// ---- Saved, marked, and closed. ----

/** What is kept with the story about where it came from. The caught note's number is how the note goes when the story does (lib/app/story-delete.ts). */
const markOf = ({ writeId, observedAt, momentId }: Press) => ({ writeId, app: "ios", ...(observedAt ? { observedAt } : {}), ...(isStoryId(momentId) ? { momentId } : {}) });

/**
 * The writer reads the first 3,000 characters of a note, and its route keeps 2,000 of them. The page is worked out from what is
 * kept, so with less than was read it would say that a quote from the end is not in the note. Kept here as far as it was read.
 */
const wholeNote = (press: Press) => (noteOf(press).length > SAVED_NOTE_CHARS ? { observations: cut(noteOf(press), STORY_READS) } : {});

/** The story with this press's number on it. When it cannot be put on, the story as it is: it is found by its words next time. */
async function marked({ supabase, user }: AppPerson, press: Press, saved: SavedRow): Promise<SavedRow> {
  const more = asRecord(saved.metadata);
  if (more.writeId === press.writeId) return saved;
  try {
    return (await row<SavedRow>(supabase.from("stories").update({ metadata: { ...more, ...markOf(press) }, ...wholeNote(press) }).eq("id", saved.id).eq("user_id", user.id).select(PAGE_COLUMNS).maybeSingle())) ?? saved;
  } catch (error) {
    console.error("App write: the story is saved, without its number.", error instanceof Error ? error.message : "unknown");
    return saved;
  }
}

/** The row the writer saved, or one saved here when it was counted and not saved, or only what the writer said when neither can be. */
async function savedOrFrom(person: AppPerson, press: Press, said: Loose): Promise<PageRow> {
  const { supabase, user, profile } = person;
  const { asked } = press;
  const id = isStoryId(said.storyId) ? said.storyId : null;
  const preferences = mergeStoryPreferences(sanitizeStoryPreferences(profile.story_preferences));
  const settings = {
    tone: normalizeTone(asText(asked.tone) ?? preferences.preferredTone), depth: normalizeDepth(asText(asked.depth) ?? preferences.depthPreference),
    framework: normalizeAnyFramework(typeof asked.location === "string" ? asked.location : preferences.defaultFramework),
  };
  const from = (child: { name: string | null; age: string | null }) => rowFromWriter(said, {
    note: noteOf(press), childName: child.name, childId: isStoryId(asked.childId) ? asked.childId : null, ageGroup: child.age, framework: settings.framework,
    more: { ...markOf(press), inputMethod: asText(asked.inputMethod) ?? "typed", educatorNames: asList(asked.educatorNames), clarificationAnswers: asList(asked.clarificationAnswers), sourceStoryId: asText(asked.sourceStoryId) ?? undefined, storySettings: settings },
  });
  const spoken = { name: asText(asked.childName) ?? (inferPrimaryChildName(noteOf(press)) || null), age: asAge(asked.ageGroup) };
  try {
    if (id) {
      const saved = await row<SavedRow>(supabase.from("stories").select(PAGE_COLUMNS).eq("id", id).eq("user_id", user.id).maybeSingle());
      return saved ? await marked(person, press, saved) : { ...from(spoken), id };
    }
    // A saved child's own name and age win, as they do in the writer.
    const child = isStoryId(asked.childId) ? await row<{ name: string; age_group: string | null }>(supabase.from("child_profiles").select("name, age_group").eq("id", asked.childId).eq("user_id", user.id).maybeSingle()) : null;
    const whole = from(child ? { name: child.name, age: child.age_group } : spoken);
    const saved = await row<SavedRow>(supabase.from("stories").insert({ ...columnsOf(whole, user.id), tone: settings.tone }).select(PAGE_COLUMNS).single());
    return saved ?? whole;
  } catch (error) {
    console.error("App write: the story could not be read or saved.", error instanceof Error ? error.message : "unknown");
    return { ...from(spoken), id };
  }
}

/** What this story came from is done with: the caught moment, and the story it followed on from. Neither is a reason to lose a story. */
async function closeSources({ supabase, user }: AppPerson, { momentId, asked: { sourceStoryId } }: Press) {
  const now = new Date().toISOString();
  const work = [
    isStoryId(momentId) ? rows(supabase.from("daily_captures").update({ status: "story_ready", updated_at: now }).eq("id", momentId).eq("user_id", user.id).neq("status", "story_ready").select("id")) : null,
    isStoryId(sourceStoryId) ? (async () => {
      const source = await row<{ metadata: unknown }>(supabase.from("stories").select("metadata").eq("id", sourceStoryId).eq("user_id", user.id).maybeSingle());
      if (source && asRecord(source.metadata).followUpStatus !== "revisited") await rows(supabase.from("stories").update({ metadata: { ...asRecord(source.metadata), followUpStatus: "revisited" }, updated_at: now }).eq("id", sourceStoryId).eq("user_id", user.id).select("id"));
    })() : null,
  ];
  for (const done of await Promise.allSettled(work)) if (done.status === "rejected") console.error("App write: what the story came from is still open.", done.reason instanceof Error ? done.reason.message : "unknown");
}

/** "Who's next?": the others in this note, then whoever has waited longest. Nobody written about in the last hour. */
async function whoIsNext(person: AppPerson, note: string, saved: PageRow): Promise<NextChoice[]> {
  try {
    const { known } = await readChildren(person);
    const inNote = didSomething(childrenInNote(note, { known, adults: [person.profile.full_name ?? ""] })).map((child) => child.name);
    const writtenHere = known.filter((child) => child.lastAt && Date.now() - Date.parse(child.lastAt) < 60 * MINUTE_MS).map((child) => child.name);
    return whosNext({ inNote, known, justWritten: { name: saved.child_name ?? "", childId: saved.child_id }, writtenHere, now: new Date() });
  } catch (error) {
    console.error("App write: who is next could not be read.", error instanceof Error ? error.message : "unknown");
    return [];
  }
}

async function finish(person: AppPerson, press: Press, said: Loose, saved: PageRow, already: boolean): Promise<Response> {
  await closeSources(person, press);
  const [next, page] = await Promise.all([whoIsNext(person, noteOf(press), saved), pageOf("write", saved, person)]);
  return answer({
    ...said, ...(saved.id ? { storyId: saved.id } : {}), already, childName: asText(saved.child_name), childId: saved.child_id, ageGroup: asAge(saved.age_group), framework: normalizeAnyFramework(saved.location),
    createdAt: saved.created_at, observedAt: asText(asRecord(saved.metadata).observedAt), storiesLeft: typeof said.remaining === "number" ? said.remaining : null, next, page,
  });
}
