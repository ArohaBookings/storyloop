/**
 * Thanks that mean something (23 December 2026, lane F, EDUCATOR_THANKS_ON).
 *
 * One quiet line under a finished story when an educator reaches their 1st,
 * 10th, 25th, 50th or 100th. About the children and the work, never about us:
 * no pop-up, no badge, nothing to collect. Every number is the count of their
 * own saved stories at that moment, so a room of eight that takes them from 22
 * to 30 says 30 once, and never "That's 25" to somebody who has 30. Pure.
 */
export const THANKS_MARKS = [1, 10, 25, 50, 100] as const;
export type ThanksMark = (typeof THANKS_MARKS)[number];
/** How far past a mark still counts as reaching it: a whole room can jump over the exact number. */
export const THANKS_ROOM = 8;

/** The mark just reached and not yet said, or null. The first story only ever at exactly one. */
export function thanksDue(stories: number, said: Record<string, unknown> | null | undefined): ThanksMark | null {
  const mark = [...THANKS_MARKS].reverse().find((n) => stories >= n);
  if (!mark || stories > (mark === 1 ? 1 : mark + THANKS_ROOM) || said?.[String(mark)]) return null;
  return mark;
}

export function thanksLine(stories: number, children: number): string {
  if (stories === 1) return "That's your first story. One child's learning is written down, and it started with your note.";
  if (children > 1) return `That's ${stories} stories. ${children} children have their learning written down because you noticed it.`;
  return `That's ${stories} stories, each from something you noticed and wrote down.`;
}
