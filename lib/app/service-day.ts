import type { AppPerson } from "@/lib/app/guard";
import { row } from "@/lib/app/reading";
import { isMissingTermSettingsColumn, parseTermSettings, type TermSettings } from "@/lib/term-settings";
import { localDate, termSoFar } from "@/lib/terms";

export type ServiceDay = { settings: TermSettings; /** Today, where the service is. */ today: string; /** The day something happened there. */ dayOf: (instant: string) => string; /** This term so far, only where the calendar is known to be theirs: a wrong term is worse than none. */ term: ReturnType<typeof termSoFar> };

/**
 * What day it is where the service is (29 December 2026): the pages that talk
 * about today, a week or a term all start here. A story saved at 9pm in Perth
 * is that day's, not the server's.
 *
 * Whoever never saved a curriculum is where their newest story was written for. On 30 December 2026 that was 47 of
 * 138 accounts, all of them in New Zealand and taken for New South Wales. Australia has eight calendars, so there a
 * term is only named once somebody has chosen their state, as the bell does (app/api/notifications/route.ts).
 */
export async function readServiceDay({ supabase, user, profile }: AppPerson): Promise<ServiceDay> {
  const asked = supabase.from("profiles").select("term_settings").eq("id", user.id).maybeSingle();
  // The column is newer than the oldest databases this can meet: without it nothing has been chosen yet, which is not a failure.
  const saved = await row<{ term_settings: unknown }>(asked.then((answer) => (answer.error && isMissingTermSettingsColumn(answer.error) ? { data: null, error: null } : answer)));
  let settings = parseTermSettings(saved?.term_settings, profile.story_preferences.defaultFramework ?? null);
  if (!settings.configured && !profile.story_preferences.defaultFramework) {
    const newest = await row<{ location: string | null }>(supabase.from("stories").select("location").eq("user_id", user.id).order("created_at", { ascending: false }).limit(1).maybeSingle());
    settings = parseTermSettings(null, newest?.location ?? null);
  }
  const dayOf = (instant: string) => localDate(instant, settings.jurisdiction) ?? instant.slice(0, 10);
  const today = dayOf(new Date().toISOString());
  return { settings, today, dayOf, term: settings.configured || settings.jurisdiction === "NZ" ? termSoFar(today, settings.jurisdiction) : null };
}
