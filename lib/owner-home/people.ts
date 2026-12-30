import type { LikelyPayer, Payer } from "./types";
import { ago, daysBetween, things } from "./words";

/** Who pays, who may next, and why, in a line each. Pure. */

/**
 * Quiet is three weeks with no story, no statement and no page while signed in
 * (23 Dec 2026). It was two weeks without a story, which called a payer quiet
 * who writes statements or reads their stories, and people write about every
 * six days with school holidays in between. supabase/migrations/20261223_owner_home.sql
 * uses the same number.
 */
export const QUIET_DAYS = 21;
/** "Paying and writing": a story or a statement in this many days. */
export const WRITING_DAYS = 30;

export const isQuiet = (lastHere: string | null, now: number) => !lastHere || now - Date.parse(lastHere) > QUIET_DAYS * 86_400_000;
export const isWriting = (lastWrote: string | null, now: number) => Boolean(lastWrote) && now - Date.parse(lastWrote!) <= WRITING_DAYS * 86_400_000;

/** A payer in three words: writing, here without writing, or quiet. */
export function payerState(payer: { last_wrote: string | null; last_here: string | null }, now: number): { tone: "good" | "plain" | "warn"; words: string } {
  if (isQuiet(payer.last_here, now)) return { tone: "warn", words: payer.last_here ? `Quiet for ${daysBetween(payer.last_here, now)} days` : "Not seen since they joined" };
  if (isWriting(payer.last_wrote, now)) return { tone: "good", words: `Wrote ${ago(payer.last_wrote, now)}` };
  return { tone: "plain", words: `Here ${ago(payer.last_here, now)}, not writing` };
}

const USE_WORDS: Record<string, string> = {
  by_typed: "typed notes", by_voice: "voice", by_photo: "photo of notes", by_sample: "the example note", by_backlog: "whole week at once", by_demo: "the public demo",
  statement_created: "statements", room_started: "whole room", child_thread_used: "a child's last story", family_link_made: "family links", leader_check_sent: "send to my leader",
  copy_pack_copied: "copy pack", stories_downloaded: "download everything", writing_day_set: "writing day", whos_next_tap: "who's next",
};

/** What a payer has used in 60 days, most used first, three at most. New kinds appear by their own name. */
export function usesInWords(uses: Record<string, number>) {
  const top = Object.entries(uses).filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 3);
  return top.length ? top.map(([key]) => USE_WORDS[key] ?? key.replace(/^by_/, "").replace(/_/g, " ")).join(", ") : "nothing in 60 days";
}

/** Payers who write first, then the quiet ones, quietest last. */
export function sortPayers(payers: Payer[], now: number) {
  return [...payers].sort((a, b) => Number(isQuiet(a.last_here, now)) - Number(isQuiet(b.last_here, now)) || (Date.parse(b.last_wrote ?? "") || 0) - (Date.parse(a.last_wrote ?? "") || 0) || (Date.parse(b.last_here ?? "") || 0) - (Date.parse(a.last_here ?? "") || 0));
}

/** Since when they have paid. The payment log starts on 25 September 2026, so anyone in its first month may be older. */
export function payingSince(payer: Payer, logStart: string | null) {
  if (!payer.first_paid) return { known: false, at: payer.joined };
  const unsure = logStart != null && Date.parse(payer.first_paid) - Date.parse(logStart) < 35 * 86_400_000 && Date.parse(payer.joined) < Date.parse(logStart);
  return { known: !unsure, at: payer.first_paid };
}

export type Reason = { rank: number; words: string };

/** Why this free account may pay next, strongest sign first. */
export function whyLikely(person: LikelyPayer, now: number): Reason {
  if (person.pressed) return { rank: 4, words: `opened checkout ${ago(person.pressed, now)} and did not finish` };
  if (person.full_months >= 2) return { rank: 3, words: `used all three free stories in ${things(person.full_months, "month")}` };
  if (person.price_seen) return { rank: 2, words: `saw the price ${ago(person.price_seen, now)}` };
  return { rank: 1, words: "is writing on the free plan" };
}

export function rankLikely(list: LikelyPayer[], now: number, limit = 6) {
  return list.map((person) => ({ ...person, why: whyLikely(person, now) }))
    .sort((a, b) => b.why.rank - a.why.rank || b.stories - a.stories || daysBetween(a.last_story, now) - daysBetween(b.last_story, now) || a.id.localeCompare(b.id)).slice(0, limit);
}
