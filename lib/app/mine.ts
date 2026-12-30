import { answer, refuse } from "@/lib/app/answers";
import { NEWEST, readProfiles, withAnOwner } from "@/lib/app/children";
import type { AppPerson } from "@/lib/app/guard";
import { isOneChild } from "@/lib/app/one-child";
import { howMany, rows } from "@/lib/app/reading";
import { readServiceDay } from "@/lib/app/service-day";
import { knownChildren } from "@/lib/known-children";
import { createAdminSupabase } from "@/lib/supabase/admin";

const DAY_MS = 86_400_000;
const WEEK_MS = 7 * DAY_MS;
const at = (day: string) => Date.parse(`${day}T00:00:00Z`);
const plain = (time: number) => new Date(time).toISOString().slice(0, 10);
/** The Monday of the week a plain date is in. */
const mondayOf = (day: string) => plain(at(day) - ((new Date(at(day)).getUTCDay() + 6) % 7) * DAY_MS);
const weeksFrom = (first: string, day: string) => Math.round((at(mondayOf(day)) - at(first)) / WEEK_MS);
const wordsIn = (text: string | null) => text?.trim().split(/\s+/).filter(Boolean).length ?? 0;

type Written = { child_id: string | null; child_name: string | null; created_at: string; observations: string | null; story_text: string };

/**
 * The top of Me (29 December 2026): a ring of weeks, and what they came to in
 * numbers that are true. The last twelve months, so that nobody's is empty in
 * January; or one calendar year, to look back on. "Saved" is the words in the
 * stories less the words in the notes they came from, story by story, and a note
 * longer than its story takes nothing off. No child, title or note is in it.
 */
export async function readMine(person: AppPerson, asked: string | null = null): Promise<Response> {
  const { supabase, user } = person;
  const { today, dayOf } = await readServiceDay(person);
  const year = asked === null ? null : /^20\d\d$/.test(asked) ? Number(asked) : NaN;
  // The first story anybody has here is from 2026; a few years before it costs nothing and is simply empty.
  if (year !== null && !(year >= 2020 && year <= Number(today.slice(0, 4)))) return refuse(400, "invalid", "There is nothing to show for that year.");

  const first = year === null ? plain(at(mondayOf(today)) - 52 * WEEK_MS) : mondayOf(`${year}-01-01`);
  const from = year === null ? first : `${year}-01-01`;
  const to = year === null ? today : `${year}-12-31`;
  // A day more at each end, for places ahead of the clock in London; dayOf then says which day each one was.
  const [since, before] = [new Date(at(from) - DAY_MS).toISOString(), new Date(at(to) + 2 * DAY_MS).toISOString()];
  const inTime = (instant: string | null) => instant !== null && dayOf(instant) >= from && dayOf(instant) <= to;
  const month = `${today.slice(0, 7)}-01`;
  const admin = createAdminSupabase();
  const [profiles, written, ever, thisMonth, shares, replies, checks, reviews] = await Promise.all([
    readProfiles(person),
    rows<Written>(supabase.from("stories").select("child_id, child_name, created_at, observations, story_text").eq("user_id", user.id).gte("created_at", since).lt("created_at", before).order("created_at", { ascending: false }).limit(NEWEST)),
    howMany(supabase.from("stories").select("id", { count: "exact", head: true }).eq("user_id", user.id)),
    rows<{ created_at: string }>(supabase.from("stories").select("created_at").eq("user_id", user.id).gte("created_at", new Date(at(month) - DAY_MS).toISOString()).limit(NEWEST)),
    rows<{ shared_at: string }>(admin.from("family_shares").select("shared_at").eq("user_id", user.id).gte("shared_at", since).lt("shared_at", before).limit(NEWEST)),
    rows<{ created_at: string }>(admin.from("family_replies").select("created_at").eq("user_id", user.id).gte("created_at", since).lt("created_at", before).limit(NEWEST)),
    rows<{ story_id: string; decided_at: string | null }>(admin.from("story_checks").select("story_id, decided_at").eq("user_id", user.id).eq("status", "approved").gte("decided_at", since).lt("decided_at", before).limit(NEWEST)),
    rows<{ story_id: string; updated_at: string }>(admin.from("centre_story_reviews").select("story_id, updated_at").eq("author_id", user.id).neq("status", "note").gte("updated_at", since).lt("updated_at", before).limit(NEWEST)),
  ]);

  const stories = written.filter((one) => inTime(one.created_at));
  const weeks = Array.from({ length: weeksFrom(first, to) + 1 }, (_, n) => ({ from: plain(at(first) + n * WEEK_MS), stories: 0 }));
  let notes = 0, words = 0, saved = 0;
  for (const one of stories) {
    weeks[weeksFrom(first, dayOf(one.created_at))].stories += 1;
    const note = wordsIn(one.observations), made = wordsIn(one.story_text);
    notes += note;
    words += made;
    saved += Math.max(made - note, 0);
  }
  const yes = new Set([...checks.filter((one) => inTime(one.decided_at)), ...reviews.filter((one) => inTime(one.updated_at))].map((one) => one.story_id));

  return answer({
    year,
    from,
    today,
    weeks,
    stories: { month: thisMonth.filter((one) => dayOf(one.created_at) >= month).length, year: stories.length, ever },
    children: knownChildren(profiles, withAnOwner(stories, profiles), isOneChild).filter((child) => child.stories > 0).length,
    words: { notes, stories: words, saved },
    families: { shared: shares.filter((one) => inTime(one.shared_at)).length, replies: replies.filter((one) => inTime(one.created_at)).length },
    leader: { yes: yes.size },
    partial: written.length === NEWEST,
  });
}
