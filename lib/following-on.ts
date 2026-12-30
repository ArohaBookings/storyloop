/**
 * Following on (23 December 2026, CHILD_THREAD_ON): what this child was doing
 * last time, beside today's note, and the loop joined up afterwards.
 *
 * Why: writers often come back to the same child on a later day, and hardly
 * anyone found the follow-up link, because it was at the bottom of a closed row
 * in Story history. The people who stay with StoryLoop do this far more than
 * others. Teachers call it closing the cycle: what I saw, what I planned, what
 * happened when I went back.
 *
 * No model is asked. Everything shown is copied from the educator's own saved
 * stories: their note, the next step on that story, and the dates. Pure, except
 * the "hide this" memory at the end.
 */
import { fold, sameName, spokenName } from "@/lib/child-names";

/** One saved story, as the queries read it. */
export type StoryRow = {
  id: string;
  child_id: string | null;
  child_name: string | null;
  created_at: string;
  observations?: string | null;
  next_steps?: unknown;
  metadata?: unknown;
};

export type LastTime = { id: string; at: string; name: string; saw: string; plan: string; /** How many stories this child has. */ stories: number };
export type LoopStep = { id: string; at: string; saw: string; /** The whole note, for the page that is printed. */ note: string; plan: string; /** The whole step, for the same page. */ planWhole: string };

const SAW_MAX = 150;
const PLAN_MAX = 170;
/** Both the line this build puts in the box and the block it put there before end with these words. */
const MARK = "What happened this time:";
/** The writer's made-up example. A story written from it is nobody's last time (tests/following-on.test.ts holds the two together). */
export const MADE_UP_NOTE = "Today Lily spent time building a tower with wooden blocks.";

const tidy = (value: string) => value.replace(/\s+/g, " ").trim();

/** The educator's own words: a follow-up note without the line the page put on top of it. Pure. */
export function ownWords(note: string | null | undefined): string {
  const whole = String(note ?? "");
  const at = whole.indexOf(MARK);
  const heading = at >= 0 && /^\s*(Following on from |Follow-up to the earlier story)/.test(whole);
  return (heading ? whole.slice(at + MARK.length) : whole).trim();
}

/** Sentences and separate lines, as written. Pure. */
function pieces(value: string): string[] {
  return value
    .split(/\n+/)
    .flatMap((line) => line.split(/(?<=[.!?]["'”’)]?)\s+(?=["'“‘(]?[\p{Lu}\d])/u))
    .map(tidy)
    .filter(Boolean);
}

/** Never cut inside a word, and always marked when cut. Pure. */
export function shorten(value: string, max: number): string {
  if (value.length <= max) return value;
  const cut = value.slice(0, max - 1);
  return `${cut.slice(0, Math.max(cut.lastIndexOf(" "), Math.floor(max / 2))).replace(/[\s,;:]+$/, "")}…`;
}

const names = (sentence: string, name: string) => {
  const first = fold(spokenName(name));
  return first.length > 0 && ` ${fold(sentence).replace(/[^\p{L}\p{N}']+/gu, " ")} `.replace(/'s\b/g, " ").includes(` ${first} `);
};

/** What was seen: the first sentence of their note that is about this child, else the first that says anything. Pure. */
export function whatWasSeen(note: string | null | undefined, name: string): string {
  // "Tues 10 Nov" and "Ruby:" on a line of their own are headings, not something a child did.
  const all = pieces(ownWords(note)).filter((piece) => piece.split(" ").length >= 3);
  const best = all.find((piece) => names(piece, name) && piece.split(" ").length >= 4) ?? all[0] ?? "";
  return shorten(best, SAW_MAX);
}

/** The next step still open on that story, whole. Pure. */
export function wholePlan(row: Pick<StoryRow, "next_steps" | "metadata">): string {
  const metadata = row.metadata && typeof row.metadata === "object" ? (row.metadata as Record<string, unknown>) : {};
  const progress = Array.isArray(metadata.nextStepProgress) ? (metadata.nextStepProgress as Array<Record<string, unknown> | null>) : [];
  const open = progress.find((step) => typeof step?.text === "string" && step.text.trim() && step.status !== "tried")?.text;
  const first = open ?? (Array.isArray(row.next_steps) ? row.next_steps.find((step) => typeof step === "string" && step.trim()) : "");
  return tidy(String(first ?? ""));
}

/** Its first sentence, for a line beside the box. Pure. */
export const whatWasPlanned = (row: Pick<StoryRow, "next_steps" | "metadata">) => shorten(pieces(wholePlan(row))[0] ?? "", PLAN_MAX);

/**
 * This child's stories, newest first. By the saved profile when there is one,
 * with older stories that only had the name; else by the name. When two
 * children share a first name and only "Mia" was typed, nothing: another
 * child's story must never be shown. Pure.
 */
export function storiesOf<T extends Pick<StoryRow, "child_id" | "child_name" | "created_at">>(rows: T[], child: { id?: string | null; name?: string | null }): T[] {
  const name = tidy(child.name ?? "");
  const sorted = [...rows].sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at));
  if (child.id) {
    // An older story with only "Mia" on it could be either Mia's when there are two: then it is nobody's.
    const shared = Boolean(name) && sorted.some((row) => row.child_id && row.child_id !== child.id && sameName(row.child_name ?? "", name));
    return sorted.filter((row) => row.child_id === child.id || (!row.child_id && !shared && name && sameName(row.child_name ?? "", name)));
  }
  if (!name) return [];
  const oneChild = (found: T[]) => (new Set(found.map((row) => row.child_id).filter(Boolean)).size <= 1 ? found : []);
  const exact = sorted.filter((row) => sameName(row.child_name ?? "", name));
  if (exact.length) return oneChild(exact);
  if (name.includes(" ")) return [];
  const first = sorted.filter((row) => row.child_name && sameName(spokenName(row.child_name), name));
  return new Set(first.map((row) => fold(row.child_name ?? ""))).size === 1 ? oneChild(first) : [];
}

export function lastTime(row: StoryRow, name: string, stories: number): LastTime | null {
  if (String(row.observations ?? "").startsWith(MADE_UP_NOTE)) return null;
  const child = tidy(name || row.child_name || "");
  const saw = whatWasSeen(row.observations, child);
  return saw ? { id: row.id, at: row.created_at, name: child, saw, plan: whatWasPlanned(row), stories } : null;
}

/** "3 December", with the year when it is not this one. Pure. */
export function dayAndMonth(at: string | number, now: number, timeZone?: string): string {
  const year = (ms: number) => new Intl.DateTimeFormat("en-NZ", { timeZone, year: "numeric" }).format(ms);
  const when = typeof at === "number" ? at : Date.parse(at);
  return new Intl.DateTimeFormat("en-NZ", { timeZone, day: "numeric", month: "long", ...(year(when) === year(now) ? {} : { year: "numeric" }) }).format(when);
}

const sameDay = (a: number, b: number, timeZone?: string) => {
  const day = (ms: number) => new Intl.DateTimeFormat("en-CA", { timeZone }).format(ms);
  return day(a) === day(b);
};
/** Coming back is a later day: a second story in the same sitting is not a follow-up. Pure. */
export const isAnotherDay = (at: string, now: number, timeZone?: string) => !sameDay(Date.parse(at), now, timeZone);

/** The one line put on top of their box. It says when, never what happened: that is theirs to write. Pure. */
export const followLine = (day: string) => `Following on from ${day}. ${MARK}`;
const FOLLOW_LINE = /^\s*Following on from [^\n]{3,30}\. What happened this time:[ \t]*\n?/;
/** Their own words so far stay, under the line. Pure. */
export const withFollowLine = (note: string, day: string) => `${followLine(day)}\n${note.replace(FOLLOW_LINE, "")}`;
export const withoutFollowLine = (note: string) => note.replace(FOLLOW_LINE, "");
/** Only our line in the box: nothing to write a story from yet. Pure. */
export const onlyFollowLine = (note: string) => FOLLOW_LINE.test(note) && !withoutFollowLine(note).trim();

/** The story this one follows on from, by id, or "". Pure. */
export function followedFrom(row: Pick<StoryRow, "metadata">): string {
  const id = row.metadata && typeof row.metadata === "object" ? (row.metadata as Record<string, unknown>).sourceStoryId : "";
  return typeof id === "string" ? id : "";
}

/**
 * The loop this story closes, oldest first: this story, the one it followed on
 * from, and so on back. Nothing when it follows on from nothing, or from a
 * story about somebody else. Pure.
 */
export function theLoop(rows: StoryRow[], id: string, limit = 12): LoopStep[] {
  const byId = new Map(rows.map((row) => [row.id, row]));
  const chain: StoryRow[] = [];
  for (let row = byId.get(id); row && chain.length < limit && !chain.includes(row); row = byId.get(followedFrom(row))) chain.push(row);
  if (chain.length < 2) return [];
  return chain.reverse().map((row) => ({ id: row.id, at: row.created_at, saw: whatWasSeen(row.observations, row.child_name ?? ""), note: ownWords(row.observations), plan: whatWasPlanned(row), planWhole: wholePlan(row) }));
}

// ---- "Hide this": for one child, or for good. On this device, for this account. ----

export type Hidden = { all: boolean; children: string[] };
const HIDE_KEY = "storyloop_last_time:";

/** A short code for a child, so no name is left readable in the browser after signing out. Pure. */
export function childCode(child: { id?: string | null; name: string }): string {
  if (child.id) return child.id;
  let hash = 5381;
  for (const letter of fold(child.name)) hash = ((hash * 33) ^ (letter.codePointAt(0) ?? 0)) >>> 0;
  return `n${hash.toString(36)}`;
}

export function readHidden(user: string): Hidden {
  try {
    const raw = JSON.parse(window.localStorage.getItem(HIDE_KEY + user) ?? "null") as Partial<Hidden> | null;
    return { all: raw?.all === true, children: Array.isArray(raw?.children) ? raw.children.filter((one): one is string => typeof one === "string").slice(0, 300) : [] };
  } catch {
    return { all: false, children: [] };
  }
}

export function writeHidden(user: string, hidden: Hidden) {
  try {
    if (!hidden.all && hidden.children.length === 0) window.localStorage.removeItem(HIDE_KEY + user);
    else window.localStorage.setItem(HIDE_KEY + user, JSON.stringify(hidden));
  } catch {
    /* hidden for this visit only */
  }
}
