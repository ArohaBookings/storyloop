import { answer } from "@/lib/app/answers";
import { withChild } from "@/lib/app/children";
import type { AppPerson } from "@/lib/app/guard";
import { asList, asRecord, asText, rows } from "@/lib/app/reading";
import { readServiceDay } from "@/lib/app/service-day";
import { happenedAt } from "@/lib/app/story-view";
import { buildPickupBrief, EARLIER_WINDOW_DAYS, type PickupMoment } from "@/lib/pickup-brief";
import { buildRelieverBrief, type BriefMoment } from "@/lib/reliever-brief";
import { packStoryFromRow } from "@/lib/transition-pack";

/** Today in the room (29 December 2026): what to say at the door, and what a reliever needs before nine. The same reads as the two pages on the website, and withChild() for what only carries a name. */
type Caught = { child_id: string | null; child_name: string | null; note: string; observed_at: string };
const daysAgo = (days: number) => new Date(Date.now() - days * 86_400_000).toISOString();

export async function readPickup(person: AppPerson): Promise<Response> {
  const { supabase, user } = person;
  const since = daysAgo(EARLIER_WINDOW_DAYS + 1);
  const [{ today, dayOf }, children, captures, stories, words] = await Promise.all([
    readServiceDay(person),
    rows<{ id: string; name: string }>(supabase.from("child_profiles").select("id, name").eq("user_id", user.id).order("name")),
    rows<Caught>(supabase.from("daily_captures").select("child_id, child_name, note, observed_at").eq("user_id", user.id).gte("observed_at", since).order("observed_at", { ascending: false }).limit(300)),
    rows<{ child_id: string | null; child_name: string | null; created_at: string; metadata: unknown }>(supabase.from("stories").select("child_id, child_name, created_at, metadata").eq("user_id", user.id).gte("created_at", since).order("created_at", { ascending: false }).limit(300)),
    rows<{ child_id: string; words: string; said_at: string }>(supabase.from("child_voice_notes").select("child_id, words, said_at").eq("user_id", user.id).gte("said_at", since).order("said_at", { ascending: false }).limit(300)),
  ]);
  const moments: PickupMoment[] = [
    ...withChild(captures, children).map((one) => ({ childId: one.child_id, date: dayOf(one.observed_at), text: one.note, source: "capture" as const })),
    ...withChild(stories, children).map((one) => ({ childId: one.child_id, date: dayOf(happenedAt(asRecord(one.metadata).observedAt, one.created_at)), text: asText(asRecord(one.metadata).learningSummary) ?? "", source: "story" as const })),
    ...words.map((one) => ({ childId: one.child_id, date: dayOf(one.said_at), text: one.words, source: "child-voice" as const })),
  ];
  return answer(buildPickupBrief({ children, moments, today }));
}

/** Far enough back to find a last moment for a quiet child, and no further. */
const LOOK_BACK_DAYS = 60;
type RoomChild = { id: string; name: string; age_group: string | null; interests: string[] | null; home_languages: string[] | null; notes: string | null; developmental_focus: string | null };

export async function readReliever(person: AppPerson): Promise<Response> {
  const { supabase, user } = person;
  const since = daysAgo(LOOK_BACK_DAYS);
  const [{ today, dayOf }, children, stories, captures] = await Promise.all([
    readServiceDay(person),
    rows<RoomChild>(supabase.from("child_profiles").select("id, name, age_group, interests, home_languages, notes, developmental_focus").eq("user_id", user.id).order("name")),
    rows<{ id: string; child_id: string | null; child_name: string | null; created_at: string; next_steps: unknown; metadata: unknown }>(supabase.from("stories").select("id, child_id, child_name, created_at, next_steps, metadata").eq("user_id", user.id).gte("created_at", since).order("created_at", { ascending: false }).limit(500)),
    rows<Caught>(supabase.from("daily_captures").select("child_id, child_name, note, observed_at").eq("user_id", user.id).gte("observed_at", since).order("observed_at", { ascending: false }).limit(500)),
  ]);
  const moments: BriefMoment[] = [
    ...withChild(stories, children).map((one) => {
      const story = packStoryFromRow({ id: one.id, date: dayOf(happenedAt(asRecord(one.metadata).observedAt, one.created_at)), next_steps: one.next_steps, metadata: one.metadata });
      return { childId: one.child_id, date: story.date, title: story.title, summary: story.learningSummary, dispositions: asList(asRecord(one.metadata).learningDispositions), nextSteps: story.nextSteps };
    }),
    ...withChild(captures, children).map((one) => ({ childId: one.child_id, date: dayOf(one.observed_at), title: null, summary: one.note, dispositions: [], nextSteps: [] })),
  ];
  return answer(buildRelieverBrief({
    children: children.map((child) => ({ id: child.id, name: child.name, ageGroup: child.age_group, interests: child.interests, homeLanguages: child.home_languages, notes: child.notes, developmentalFocus: child.developmental_focus })),
    moments, today,
  }));
}
