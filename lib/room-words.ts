/**
 * Every sentence the whole room says (22 December 2026), in one place so the
 * same thing keeps the same name all the way through: notes, line, sort, write,
 * check. Plain New Zealand English for someone tired, on a phone, at 9pm. Pure.
 */
import { nameList } from "@/lib/child-names";
import type { Enough } from "@/lib/room-sort";
import { ROOM_KEEP_DAYS, type RoomPlace } from "@/lib/room-keep";
import { itemOf, nextToCheck, type Run, type RunItem } from "@/lib/room-run";

const NAMES_SHOWN = 5;
const plural = (n: number, one: string, many: string) => (n === 1 ? one : many);
export const possessive = (name: string) => `${name}'s`;

/** "You've named 3 children: Mia, Tama and Zoe." */
export function offerLine(names: string[]): string {
  return `You've named ${names.length} children: ${nameList(names, NAMES_SHOWN)}.`;
}

/** Over the box. A home visit (/generate?room=visit) is the same job, told on the way back to the car. */
export const roomIntro = (place: RoomPlace) =>
  place === "visit"
    ? { heading: "What did you see at today's visit?", line: "Tap the microphone and say it while it is fresh, or type it. Name each child. StoryLoop sorts it, you check it, then it writes a story for each." }
    : { heading: "What happened this week?", line: "Put in everything you jotted, for as many children as you like. Name each child. StoryLoop sorts it, you check it, then it writes a story for each." };

export const writeLabel = (n: number) => `Write ${n} ${plural(n, "story", "stories")}`;

/** Under "Whose is this?". */
export function whoseLine(n: number): string {
  return n === 1 ? "This line doesn't say who it is about. Tap the child. A big name is our best guess." : `${n} lines don't say who they are about. Tap the child for each one. A big name is our best guess.`;
}

/** By the button, while a story is waiting on a question. */
export function answerFirst(n: number): string {
  return `${n} ${plural(n, "line", "lines")} to answer first.`;
}

/** On a child's sheet while a line at the top could still be theirs. */
export const maybeMore = (name: string) => `There may be more about ${name} in the lines at the top.`;

/** "Last story 3 December", or "" when there is none. */
export function lastStoryLine(at: string | null, now: number, timeZone?: string): string {
  const ms = at ? Date.parse(at) : NaN;
  if (!Number.isFinite(ms)) return "";
  const word = dayWord(ms, now, timeZone);
  if (word === "today" || word === "yesterday") return `Last story ${word}`;
  const old = now - ms > 300 * 86_400_000;
  return `Last story ${new Intl.DateTimeFormat("en-NZ", { timeZone, day: "numeric", month: "long", ...(old ? { year: "numeric" } : {}) }).format(ms)}`;
}

/** By the button, when lines are still waiting for a child. */
export function unplacedLine(n: number): string {
  if (n === 0) return "";
  return n === 1 ? "1 line has no child yet, so it won't be in any story." : `${n} lines have no child yet, so they won't be in any story.`;
}

/** On a child's sheet when there is not enough to write from. */
export function tooLittle(enough: Exclude<Enough, "ok">, name: string): string {
  if (enough === "none") return `Nothing here about ${name} yet. Add something you remember, or leave it for next time.`;
  if (enough === "hurt") return "This reads as if someone was hurt. Add what an adult did next, or leave this one out.";
  return `Only a few words about ${name}. Add one more thing they did, or leave it for next time.`;
}

/** What pressing Write will use, said before they press. "" on a paid plan. */
export function allowanceLine(left: number | null, limit: number | null, names: string[]): string {
  if (left === null) return "";
  if (left <= 0) return `You've used this month's ${limit ?? ""} free stories. These notes are kept on this device for ${ROOM_KEEP_DAYS} days.`.replace("  ", " ");
  if (names.length === 0) return "";
  if (names.length <= left) {
    if (left === 1) return "This uses the last free story you have this month.";
    return `This uses ${names.length} of the ${left} free stories you have left this month.`;
  }
  const now = names.slice(0, left);
  const later = names.slice(left);
  return `You have ${left} free ${plural(left, "story", "stories")} left this month, so ${nameList(now)} now. ${possessive(nameList(later, NAMES_SHOWN))} notes will be kept.`;
}

/** The wall, in words for this moment. The price and the button are the wall's own (components/app/AppLimitWall.tsx). */
export function wallWords(run: Run): { heading: string; line: string } {
  const done = run.items.filter((item) => item.status === "written").map((item) => item.name);
  const waiting = run.items.filter((item) => item.status === "kept").map((item) => item.name);
  const doneWords = done.length ? `${nameList(done, NAMES_SHOWN)} ${plural(done.length, "is", "are")} done. ` : "";
  return {
    heading: `${doneWords}${nameList(waiting, NAMES_SHOWN)} ${plural(waiting.length, "is", "are")} sorted and waiting.`,
    line: "You've used this month's free stories. Their notes are kept on this device, and you carry on from here once your plan starts.",
  };
}

/** The wall on the sorting screen, when the month's free stories were used up before they sorted. */
export const noneLeftWords = (limit: number | null) => ({
  heading: "Your notes are sorted and waiting.",
  line: `You've used this month's ${limit ? `${limit} ` : ""}free stories. These notes are kept on this device, and you carry on from here once your plan starts.`,
});

/** The one button under a story. */
export function nextLabel(run: Run, key: string | null): string {
  const here = itemOf(run, key);
  const next = itemOf(run, nextToCheck(run, key));
  const looks = here?.status === "written" && !here.checked ? "Looks right. " : "";
  if (next) return `${looks}Next: ${next.name}`;
  return looks ? "Looks right. That's everyone" : "That's everyone";
}

/** Where one child is, in words as well as a mark. */
export function chipWord(item: RunItem): string {
  if (item.status === "written") return item.checked ? "Checked" : "Written";
  return { waiting: "Waiting", writing: "Writing now", failed: "Not written", kept: "Kept" }[item.status];
}

/** "today", "yesterday", or the day it was. */
export function dayWord(at: number, now: number, timeZone?: string): string {
  const day = (ms: number) => new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(ms);
  if (day(at) === day(now)) return "today";
  if (day(at) === day(now - 86_400_000)) return "yesterday";
  return new Intl.DateTimeFormat("en-NZ", { timeZone, weekday: "long" }).format(at);
}

/** One quiet line at the top of the writer when they come back. */
export function returnLine(run: Run | null, names: string[], when: string): string {
  if (!run) return `Your notes about ${nameList(names, NAMES_SHOWN)} are sorted, from ${when}.`;
  const waiting = run.items.filter((item) => item.status !== "written").map((item) => item.name);
  if (waiting.length) return `${nameList(waiting, NAMES_SHOWN)} ${plural(waiting.length, "is", "are")} still waiting from ${when}.`;
  const toCheck = run.items.filter((item) => !item.checked).map((item) => item.name);
  const list = nameList(toCheck, NAMES_SHOWN);
  return toCheck.length === 1 ? `${possessive(list)} story from ${when} is written and ready for you to check.` : `The stories for ${list} from ${when} are written and ready for you to check.`;
}

/** "3 stories, checked, in 9 minutes". The time is left out when it would not be one true sitting. */
export function doneHeading(stories: number, minutes: number | null): string {
  const what = `${stories} ${plural(stories, "story", "stories")}, checked`;
  return minutes && minutes > 0 ? `${what}, in ${minutes} ${plural(minutes, "minute", "minutes")}` : what;
}

/** Children in the notes who got no story, said at the end so nobody is forgotten by accident. */
export const missingLine = (names: string[]) => `${nameList(names, NAMES_SHOWN)} ${plural(names.length, "was", "were")} left out this time.`;

/** Every story of the room as one piece of text, each under its child's name. */
export function copyAllText(stories: Array<{ name: string; story: string }>): string {
  return stories.map((one) => `${one.name}\n\n${one.story.trim()}`).join(`\n\n${"-".repeat(24)}\n\n`);
}
