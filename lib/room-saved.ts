/**
 * Was this child's story already saved? (22 December 2026, WHOLE_ROOM_ON.)
 *
 * A page that is refreshed, or a phone that loses its signal, while a story is
 * being written: the server finishes and saves the story all the same. Before
 * the page writes that child again it asks, so nobody gets the same story
 * twice and no free story is used up for nothing. Pure; the route is
 * app/api/room/saved/route.ts.
 */
export type SavedWanted = {
  key: string;
  note: string;
  /** "" when nobody was named or picked: the note and the time are enough. */
  name: string;
  childId: string | null;
  /** When writing began, in ms. */
  since: number;
  /** They asked for it again: the story they had does not count. */
  not?: string | null;
};
export type SavedStory = { id: string; observations: string | null; child_id: string | null; child_name: string | null; created_at: string };

/** The stories table keeps this much of a note (app/api/generate/route.ts). */
export const SAVED_NOTE_CHARS = 2000;
/** The server's clock and the educator's may differ a little. */
const CLOCK_SLACK_MS = 30_000;

/** How long a story still being saved by the server is waited for before it is written again: the route's own limit and a little more. */
export const SAVED_WAIT_MS = 75_000;

/**
 * Asked for before a refresh or a dropped line: the story, once the server has
 * saved it, or null when it is plain that it did not. Used by the whole room
 * and by the one-story box, so neither ever writes the same words twice.
 */
export async function savedSince<T>(since: number, look: () => Promise<T | null>, now = Date.now, pause = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))): Promise<T | null> {
  for (;;) {
    const found = await look();
    if (found || now() >= since + SAVED_WAIT_MS) return found;
    await pause(3000);
  }
}

/** For each child, the story saved from exactly this note since writing began. One story answers for one child. Pure. */
export function matchSaved(wanted: SavedWanted[], stories: SavedStory[]): Record<string, string> {
  const found: Record<string, string> = {};
  const used = new Set<string>();
  const newest = [...stories].sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at));
  for (const want of wanted) {
    const note = want.note.slice(0, SAVED_NOTE_CHARS);
    const story = newest.find((one) =>
      !used.has(one.id) && one.id !== want.not && one.observations === note
      && (want.childId ? one.child_id === want.childId : !want.name.trim() || (one.child_name ?? "").trim().toLowerCase() === want.name.trim().toLowerCase())
      && Date.parse(one.created_at) >= want.since - CLOCK_SLACK_MS);
    if (!story) continue;
    used.add(story.id);
    found[want.key] = story.id;
  }
  return found;
}
