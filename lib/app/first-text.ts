import type { Loose } from "@/lib/app/reading";

/**
 * The words as the writer first gave them (29 December 2026), so somebody who
 * has changed a story can always go back to its first draft.
 *
 * Kept in the story's own details the first time its words are changed, by the
 * one route that both the website and the app save through, and never written
 * over. Stories saved before this was here may have been changed already, and
 * nobody can say, so nothing is kept for those: an educator's own words are
 * never shown as the writer's.
 *
 * Only for a change made in the app, which shows the old words and lets them be
 * taken back. The website shows neither, and somebody who takes a name out there
 * must not leave it behind where they cannot see it (30 December 2026). A change
 * there is only marked, so that its words are not taken for the writer's later.
 */
export function keepFirstText(saved: { text: unknown; details: Loose }, next: string | undefined, inApp: boolean): { firstText?: string; asWritten?: boolean } {
  const { text, details } = saved;
  if (typeof text !== "string" || typeof details.firstText === "string") return {};
  const changed = next !== undefined && next !== text.trim();
  if (!inApp) return changed && (details.asWritten === true || (details.app === "ios" && details.asWritten !== false)) ? { asWritten: false } : {};
  // Never saved by anybody, or written in the app, which has only ever saved with this here.
  const sure = details.asWritten !== false && (!details.editedAt || details.asWritten === true || details.app === "ios");
  if (!sure) return {};
  // A tick or a reflection comes first as often as not. It says the words were still the writer's when it was made.
  return changed ? { firstText: text } : details.editedAt ? {} : { asWritten: true };
}

/** What to go back to, or null: never changed, not known, or gone back to already. Pure. */
export const firstTextOf = (details: Loose, text: string): string | null =>
  (typeof details.firstText === "string" && details.firstText.trim() && details.firstText.trim() !== text.trim() ? details.firstText : null);
