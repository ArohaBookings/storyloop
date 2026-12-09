/**
 * "Not written about lately" (9 December 2026): the children in an educator's
 * own stories whose last story was three weeks ago or more, longest first.
 *
 * The story writer is what educators use most, and the job behind it is that
 * every child in the room gets seen. This reads only the educator's own saved
 * stories (child, date) and never the notes or the story text; it changes
 * nothing about how a story is written. Pure.
 */
export type WaitingStory = { child_id?: string | null; child_name?: string | null; created_at: string };
export type WaitingChild = { name: string; days: number; weeks: number; stories: number };
export type WaitingView = { waiting: WaitingChild[]; children: number; seenLately: number };

/** Three weeks: about the gap a weekly writer would notice. */
export const WAITING_AFTER_DAYS = 21;
/** Past about four months a child has most likely left the room: not listed. */
export const WAITING_UNTIL_DAYS = 120;
const DAY_MS = 86_400_000;

function keyOf(story: WaitingStory): string | null {
  const name = (story.child_name ?? "").replace(/\s+/g, " ").trim();
  if (story.child_id) return `id:${story.child_id}`;
  if (!name) return null;
  return `name:${name.toLowerCase()}`;
}

export function whoIsWaiting(stories: WaitingStory[], now: Date = new Date()): WaitingView {
  const byChild = new Map<string, { name: string; last: number; stories: number }>();
  for (const story of stories) {
    const key = keyOf(story);
    const at = Date.parse(story.created_at);
    if (!key || !Number.isFinite(at)) continue;
    const name = (story.child_name ?? "").replace(/\s+/g, " ").trim();
    const seen = byChild.get(key);
    if (!seen) {
      byChild.set(key, { name, last: at, stories: 1 });
      continue;
    }
    seen.stories += 1;
    if (at > seen.last) {
      seen.last = at;
      if (name) seen.name = name;
    }
  }
  const waiting: WaitingChild[] = [];
  let seenLately = 0;
  for (const child of byChild.values()) {
    const days = Math.floor((now.getTime() - child.last) / DAY_MS);
    if (days < WAITING_AFTER_DAYS) {
      seenLately += 1;
      continue;
    }
    if (days > WAITING_UNTIL_DAYS || !child.name) continue;
    waiting.push({ name: child.name, days, weeks: Math.floor(days / 7), stories: child.stories });
  }
  waiting.sort((a, b) => b.days - a.days || a.name.localeCompare(b.name));
  return { waiting, children: byChild.size, seenLately };
}

/** Shown only when it can help: three stories or more, two children or more, someone waiting. Pure. */
export function showWhoIsWaiting(view: WaitingView, storyCount: number): boolean {
  return storyCount >= 3 && view.children >= 2 && view.waiting.length > 0;
}
