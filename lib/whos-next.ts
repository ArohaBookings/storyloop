/**
 * "Who's next?" under every finished story (22 December 2026, WHOS_NEXT_ON).
 *
 * Why: 29 of 40 second stories were written in the same sitting as the first,
 * and 27 of the 32 people who stopped at one story were never seen again after
 * day one. The next child has to be one tap away while they are still here.
 *
 * The order is the job's own: the other children in the note they just wrote
 * from, then the saved children who have waited longest (lib/who-is-waiting.ts,
 * the same three weeks and four months as in Story history). Names and dates
 * from the educator's own account only, never a note or a story. Pure.
 */
import { nameList, onlyChildNamed, sameName, spokenName } from "@/lib/child-names";
import { WAITING_UNTIL_DAYS, whoIsWaiting } from "@/lib/who-is-waiting";

export const WHOS_NEXT_NAMES = 4;

export type KnownChildRow = {
  name: string;
  childId: string | null;
  ageGroup: string | null;
  /** Their last story, or null when there is none yet. */
  lastAt: string | null;
  stories: number;
  /** When the profile was saved, for a child with no story yet. */
  savedAt: string | null;
};

export type NextChoice = { kind: "in_note" | "waiting"; name: string; childId: string | null; ageGroup: string | null; /** Why they are here: "5 weeks ago". Never "5 weeks" alone, which reads as a baby's age. */ hint: string };

const DAY_MS = 86_400_000;

/** Up to four names, in order. Pure. */
export function whosNext(input: {
  /** Children the note named, whoever did something. */
  inNote: string[];
  known: KnownChildRow[];
  justWritten: { name: string; childId: string | null };
  /** Written about in this sitting already. */
  writtenHere: string[];
  now: Date;
}): NextChoice[] {
  const choices: NextChoice[] = [];
  const done = [input.justWritten.name, ...input.writtenHere].filter(Boolean);
  const is = (a: string, b: string) => sameName(a, b) || sameName(spokenName(a), spokenName(b));
  const add = (choice: NextChoice) => {
    if (choices.length >= WHOS_NEXT_NAMES || done.some((name) => is(name, choice.name)) || choices.some((one) => is(one.name, choice.name))) return;
    choices.push(choice);
  };
  for (const name of input.inNote) {
    const child = onlyChildNamed(input.known, name);
    add({ kind: "in_note", name: child?.name ?? name, childId: child?.childId ?? null, ageGroup: child?.ageGroup ?? null, hint: "" });
  }
  const view = whoIsWaiting(input.known.filter((child) => child.lastAt).map((child) => ({ child_id: child.childId, child_name: child.name, created_at: child.lastAt as string })), input.now);
  const row = (name: string) => input.known.find((child) => child.name === name);
  for (const waiting of view.waiting) add({ kind: "waiting", name: waiting.name, childId: row(waiting.name)?.childId ?? null, ageGroup: row(waiting.name)?.ageGroup ?? null, hint: `${waiting.weeks} weeks ago` });
  // Saved, and nobody has written about them yet: they have waited since the day they were saved.
  const never = input.known.filter((child) => child.stories === 0 && child.savedAt && input.now.getTime() - Date.parse(child.savedAt) <= WAITING_UNTIL_DAYS * DAY_MS);
  for (const child of never.sort((a, b) => Date.parse(a.savedAt as string) - Date.parse(b.savedAt as string))) add({ kind: "waiting", name: child.name, childId: child.childId, ageGroup: child.ageGroup, hint: "no story yet" });
  // Then whoever was longest ago, but not from today.
  const recent = input.known.filter((child) => child.lastAt && input.now.getTime() - Date.parse(child.lastAt) >= DAY_MS && input.now.getTime() - Date.parse(child.lastAt) <= WAITING_UNTIL_DAYS * DAY_MS);
  for (const child of recent.sort((a, b) => Date.parse(a.lastAt as string) - Date.parse(b.lastAt as string))) add({ kind: "waiting", name: child.name, childId: child.childId, ageGroup: child.ageGroup, hint: "" });
  return choices;
}

/** Read out when the row arrives, so it is not only something to see. */
export const whosNextHeard = (choices: NextChoice[]) => (choices.length ? `Who's next? ${nameList(choices.map((choice) => choice.name))}, or someone else.` : "Who's next?");
