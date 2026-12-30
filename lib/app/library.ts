import { answer } from "@/lib/app/answers";
import { childOfMoment, hasNoName, readChildren, storiesByChild } from "@/lib/app/children";
import type { AppPerson } from "@/lib/app/guard";
import { rows } from "@/lib/app/reading";
import { readServiceDay } from "@/lib/app/service-day";
import { happenedAt } from "@/lib/app/story-view";
import { createAdminSupabase } from "@/lib/supabase/admin";
import { addDays } from "@/lib/terms";
import { WAITING_AFTER_DAYS } from "@/lib/who-is-waiting";
import { whosNext, type KnownChildRow } from "@/lib/whos-next";

const DAY_MS = 86_400_000;
/** A child's string of beads: today and the 365 days before it, and never more than can be drawn. */
const BEADS_BACK_DAYS = 365;
const BEADS_MAX = 200;

/** The one child to write about next: three weeks or more since their last story, or saved and never written about. Null when nobody is waiting. */
function nextChild(known: KnownChildRow[], now: Date) {
  const [first] = whosNext({ inNote: [], known, justWritten: { name: "", childId: null }, writtenHere: [], now });
  const child = first && known.find((one) => one.name === first.name && one.childId === first.childId);
  if (!child) return null;
  const days = child.lastAt ? Math.floor((now.getTime() - Date.parse(child.lastAt)) / DAY_MS) : null;
  if (days !== null && days < WAITING_AFTER_DAYS) return null;
  return { name: child.name, childId: child.childId, ageGroup: child.ageGroup, lastStoryAt: child.lastAt, weeks: days === null ? null : Math.floor(days / 7) };
}

/** The class (29 December 2026): each child with their stories and the days they happened, a family's reply to read, and a note waiting. */
export async function readLibrary(person: AppPerson): Promise<Response> {
  const { supabase, user } = person;
  const [{ known, stories, storyCount, partial }, { today, dayOf }, replies, moments] = await Promise.all([
    readChildren(person),
    readServiceDay(person),
    // A reply whose story is gone cannot be opened, so it is not something to read.
    rows<{ child_id: string; story_id: string }>(createAdminSupabase().from("family_replies").select("child_id, story_id").eq("user_id", user.id).is("seen_at", null).not("story_id", "is", null).order("created_at", { ascending: false }).limit(50)),
    rows<{ child_id: string | null; child_name: string | null }>(supabase.from("daily_captures").select("child_id, child_name").eq("user_id", user.id).in("status", ["captured", "planned"]).limit(500)),
  ]);
  const waiting = moments.map((moment) => childOfMoment(known, moment));
  const written = storiesByChild(known, stories);
  const since = addDays(today, -BEADS_BACK_DAYS);
  const daysOf = (child: KnownChildRow) => (written.get(child) ?? []).map((story) => dayOf(happenedAt(story.observed_at, story.created_at))).filter((day) => day >= since).sort().reverse().slice(0, BEADS_MAX);
  const newest = (child: KnownChildRow) => (child.lastAt ? Date.parse(child.lastAt) : -Infinity);
  const children = [...known].sort((a, b) => (newest(b) === newest(a) ? a.name.localeCompare(b.name) : newest(b) - newest(a))).map((child) => {
    const theirs = child.childId ? replies.filter((reply) => reply.child_id === child.childId) : [];
    return {
      id: child.childId, name: child.name, ageGroup: child.ageGroup, storyCount: child.stories, lastStoryAt: child.lastAt, days: daysOf(child),
      unseenReplies: theirs.length, replyStoryId: theirs[0]?.story_id ?? null, notesWaiting: waiting.filter((one) => one === child).length,
    };
  });
  return answer({ storyCount, whosNext: nextChild(known, new Date()), children, noName: stories.filter(hasNoName).length, partial });
}
