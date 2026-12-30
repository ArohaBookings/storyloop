import type { AppPerson } from "@/lib/app/guard";
import { row } from "@/lib/app/reading";
import { isMissingTermSettingsColumn, parseTermSettings, type TermSettings } from "@/lib/term-settings";
import { localDate } from "@/lib/terms";

export type ServiceDay = { settings: TermSettings; /** Today, where the service is. */ today: string; /** The day something happened there. */ dayOf: (instant: string) => string };

/**
 * What day it is where the service is (29 December 2026): the pages that talk
 * about today, a week or a term all start here. A story saved at 9pm in Perth
 * is that day's, not the server's.
 */
export async function readServiceDay({ supabase, user, profile }: AppPerson): Promise<ServiceDay> {
  const asked = supabase.from("profiles").select("term_settings").eq("id", user.id).maybeSingle();
  // The column is newer than the oldest databases this can meet: without it nothing has been chosen yet, which is not a failure.
  const saved = await row<{ term_settings: unknown }>(asked.then((answer) => (answer.error && isMissingTermSettingsColumn(answer.error) ? { data: null, error: null } : answer)));
  const settings = parseTermSettings(saved?.term_settings, profile.story_preferences.defaultFramework ?? null);
  const dayOf = (instant: string) => localDate(instant, settings.jurisdiction) ?? instant.slice(0, 10);
  return { settings, today: dayOf(new Date().toISOString()), dayOf };
}
