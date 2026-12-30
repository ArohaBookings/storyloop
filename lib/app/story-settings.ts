import { answer, locked, refuse } from "@/lib/app/answers";
import { appPerson } from "@/lib/app/guard";
import { jsonBody } from "@/lib/app/json-body";
import { hasFeatureAccess } from "@/lib/plans";
import { sanitizeStoryPreferences, type StoryPreferences } from "@/lib/story-options";
import { createAdminSupabase } from "@/lib/supabase/admin";

/**
 * Story settings in the iPhone app (29 Dec 2026).
 *
 * The website's PATCH /api/me/preferences adds to what is there: a phrase can
 * never be taken out, an emptied box keeps its old text, and a save without the
 * focus sets it back. Here what is sent replaces what was saved, nothing else is
 * touched, and a value we do not know is refused, never swapped for another. The
 * values and their limits are lib/story-options.ts's own, which is not changed.
 */
const LISTS = new Set(["likedPhrases", "avoidedPhrases", "privacyRules", "emphasis"]);
const TEXTS = new Set(["centrePhilosophy", "approvedStoryExample", "qualityNotes", "notes"]);
const CHOICES = new Set(["defaultFramework", "preferredTone", "depthPreference", "includeTeReoLevel", "pedagogyFocus", "includeKowhitiWhakapae", "includeTapasa"]);
/** The Centre tools page's own three. */
const CENTRE_ONLY = new Set(["approvedStoryExample", "qualityNotes", "privacyRules"]);

/**
 * Not shown to the app: the export layout, whose values are other products'
 * names; the language style, which is always the same; and the older name for how
 * long a story is.
 */
const NOT_SHOWN = new Set(["exportStyle", "languageStyle", "preferredStoryLength"]);

export function appSettings(saved: unknown): Partial<StoryPreferences> {
  const settings = Object.entries(sanitizeStoryPreferences(saved)).filter(([key, value]) => value !== undefined && !NOT_SHOWN.has(key) && !(key === "emphasis" && !(value as string[]).length));
  return Object.fromEntries(settings);
}

const REFUSED = Symbol("refused");

/** The value to keep, undefined to clear it, or REFUSED. */
function cleaned(key: string, value: unknown): unknown {
  if (value === null || value === "" || (LISTS.has(key) && Array.isArray(value) && !value.length)) return undefined;
  const kept = sanitizeStoryPreferences({ [key]: value })[key as keyof StoryPreferences];
  if (LISTS.has(key)) return Array.isArray(value) && value.every((item) => typeof item === "string") ? kept : REFUSED;
  if (TEXTS.has(key)) return typeof value === "string" ? kept : REFUSED;
  return kept === value ? kept : REFUSED;
}

export async function putStorySettings(request: Request, { person: who }: { person: typeof appPerson } = { person: appPerson }): Promise<Response> {
  const person = await who();
  if (person instanceof Response) return person;

  const sent = Object.entries((await jsonBody(request)) ?? {}).map(([key, value]) => [key, LISTS.has(key) || TEXTS.has(key) || CHOICES.has(key) ? cleaned(key, value) : REFUSED] as const);
  if (!sent.length || sent.some(([, value]) => value === REFUSED)) return refuse(400, "bad_setting", "That setting is not one we know.");
  // Taking one away is always theirs to do, whatever the plan is today.
  if (sent.some(([key, value]) => CENTRE_ONLY.has(key) && value !== undefined) && !hasFeatureAccess(person.profile.plan, "centreQualityCalibration")) {
    return locked("centreQualityCalibration", "Centre tools are part of a centre plan.", {
      title: "Your centre's voice",
      body: "Your philosophy, the words you like and avoid, and your privacy rules, kept in one place.",
    });
  }

  try {
    const profiles = () => createAdminSupabase().from("profiles");
    const { data: row, error } = await profiles().select("story_preferences").eq("id", person.user.id).single();
    if (error) throw new Error(error.message);
    const next: Record<string, unknown> = { ...(row.story_preferences as Record<string, unknown> | null), ...Object.fromEntries(sent) };
    // One answer to how long a story is: left behind, the older name would go on saying the old length to the writer.
    if (sent.some(([key]) => key === "depthPreference")) delete next.preferredStoryLength;
    const { data: saved, error: saveError } = await profiles().update({ story_preferences: next }).eq("id", person.user.id).select("story_preferences").single();
    if (saveError) throw new Error(saveError.message);
    return answer({ settings: appSettings(saved.story_preferences) });
  } catch (error) {
    console.error("App story settings were not saved:", error);
    return refuse(500, "failed", "Could not save story settings.");
  }
}
