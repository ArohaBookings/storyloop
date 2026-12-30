import { splitGroupNote } from "@/lib/ai/group-split";
import { answer, refuse } from "@/lib/app/answers";
import { readChildren } from "@/lib/app/children";
import type { AppPerson } from "@/lib/app/guard";
import { asRecord, cut, type Loose } from "@/lib/app/reading";
import { sameName } from "@/lib/child-names";
import { isStoryId } from "@/lib/following-on-server";
import { hasUnclearMark } from "@/lib/notes-photo";
import { consumeRateLimit } from "@/lib/rate-limit";
import { hasMissedMark } from "@/lib/room-mode";
import {
  addChild, couldBe, cutForSorter, doAgain, enoughFor, holdingUp, leaveOut, moveLine, noteFor, placeFromSorter, removeChild, renameChild, ROOM_MAX_CHARS, setTick, sheets, startRoom, tickedChildren, writeExtra,
  type Change, type ChildToSort, type Room, type RoomChild, type RoomLine, type SorterAnswer,
} from "@/lib/room-sort";
import { ROOM_MAX_CHILDREN } from "@/lib/room-tab";
import { allowanceLine, answerFirst, tooLittle, writeLabel } from "@/lib/room-words";
import { getMonthlyStoryLimit, getRemainingStories } from "@/lib/story-limits";
import { childrenInNote, didSomething } from "@/lib/whole-room";

/**
 * The whole room for the iPhone app (29 December 2026). On the website the
 * browser sorts it (components/app/room/useRoom.ts); here the server runs the
 * very same functions, lib/room-sort.ts, and nothing of its own: a line in the
 * wrong child's story is the worst mistake this product can make, and
 * tests/whole-room-wrong-child.test.ts holds those functions at none.
 * tests/app-note-and-room.test.ts puts the same 120 notes through this route.
 *
 * Nothing is kept here. The phone holds the room and sends it back with each
 * change, so it is checked before it is used.
 */
type Source = "ai" | "rules" | "mixed";

const CALLS_AT_ONCE = 3;
const SORTER_WAIT_MS = 20_000;
const EXTRA_MAX = 1500;
const NAME_MAX = 80;
/** More lines than this in 24,000 characters is not a week of notes. */
const LINES_MAX = 2500;

const lost = () => refuse(400, "invalid", "That did not send properly. Go back to your notes and sort them again.");

// ---- Sorting. ----

/** Who to sort for: the ones the app names, or everyone in the note who did something. How the note spells each comes from the note. */
async function childrenFor(person: AppPerson, note: string, sent: unknown): Promise<ChildToSort[]> {
  if (!Array.isArray(sent)) {
    const { known } = await readChildren(person);
    return didSomething(childrenInNote(note, { known, adults: [person.profile.full_name ?? ""] })).map(({ name, childId, written }) => ({ name, childId, written }));
  }
  const given = sent.flatMap((one) => childFrom(asRecord(one)) ?? []);
  const inNote = childrenInNote(note, { known: given });
  return given.map((child) => ({ ...child, written: inNote.find((one) => sameName(one.name, child.name))?.written }));
}

/** The splitter's answer, or null when it is late or down: that piece is then sorted by name, and the screen says so. */
async function inTime(answerComing: Promise<SorterAnswer>, waitMs: number): Promise<SorterAnswer | null> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([answerComing, new Promise<null>((done) => { timer = setTimeout(() => done(null), waitMs); })]);
  } catch (error) {
    console.error("App room sort: a piece was sorted by name.", error instanceof Error ? error.message : "unknown");
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export async function sortRoom(person: AppPerson, body: unknown, { split = splitGroupNote, waitMs = SORTER_WAIT_MS }: { split?: typeof splitGroupNote; waitMs?: number } = {}): Promise<Response> {
  const sent = asRecord(body);
  const note = typeof sent.note === "string" ? sent.note.trim() : "";
  if (note.split(/\s+/).length < 6) return refuse(400, "too_short", "Write a little more about the moment first.");
  if (note.length > ROOM_MAX_CHARS) return refuse(400, "too_long", `That is more than one go can hold. Take out about ${Math.ceil((note.length - ROOM_MAX_CHARS) / 100) * 100} characters, sort these, then do the rest.`);
  // A word the photo could not read, or a gap in a recording, never reaches a story.
  if (hasUnclearMark(note)) return refuse(400, "unclear", "A word from your photo is still marked [unclear]. Replace it with what you wrote, or delete it, then sort.");
  if (hasMissedMark(note)) return refuse(400, "unclear", "A piece of your recording was lost, and is marked where it was. Type what you said there, or delete the mark, then sort.");
  const before = sent.room === undefined ? null : readRoom(sent.room);
  if (sent.room !== undefined && !before) return lost();
  const children = (await childrenFor(person, note, sent.children)).slice(0, ROOM_MAX_CHILDREN);
  if (!children.length) return refuse(400, "no_children", "Name each child in your notes first, or choose who they are about.");

  let room = startRoom(note, children);
  if (room.lines.length > LINES_MAX) return refuse(400, "too_long", "That is more than one go can hold. Sort about half of these, then do the rest.");
  const cuts = cutForSorter(room);
  const asked = cuts.filter((cut) => !cut.local);
  const queue: typeof cuts = [];
  // One of the hour's thirty for each piece, as the website counts them.
  for (const cut of asked) {
    if (await consumeRateLimit({ scope: "group-split", key: person.user.id, limit: 30, windowSeconds: 3600 })) queue.push(cut);
    else if (!queue.length) return refuse(429, "rate_limited", "That is a lot of group notes in an hour. Try again shortly.");
    else break;
  }
  const answers = new Map<(typeof cuts)[number], SorterAnswer | null>();
  const worker = async () => { for (let cut = queue.shift(); cut; cut = queue.shift()) answers.set(cut, await inTime(split(cut.text, cut.names), waitMs)); };
  await Promise.all(Array.from({ length: CALLS_AT_ONCE }, worker));
  for (const cut of cuts) room = placeFromSorter(room, cut, answers.get(cut) ?? null);
  // Back from their own notes: what they had already moved, answered or typed is done again.
  if (before) room = doAgain(room, before.room.changes);

  const byModel = asked.filter((cut) => answers.get(cut)?.source === "ai").length;
  return answer(shown(person, room, byModel === asked.length ? "ai" : byModel > 0 ? "mixed" : "rules"));
}

// ---- Changing. ----

export function changeRoom(person: AppPerson, body: unknown): Response {
  const sent = asRecord(body);
  const held = readRoom(sent.room);
  if (!held || !Array.isArray(sent.changes) || sent.changes.length > 200) return lost();
  let room = held.room;
  for (const change of sent.changes) {
    const next = changed(room, asRecord(change));
    if (!next) return lost();
    if (next.children.length > ROOM_MAX_CHILDREN) return refuse(400, "too_many", `One go can hold ${ROOM_MAX_CHILDREN} children. Write these, then do the rest.`);
    room = next;
  }
  return answer(shown(person, room, held.source));
}

/** One change made, by the website's own functions. Null when it is not one we know, or is about a line or child who is not there. */
function changed(room: Room, change: Loose): Room | null {
  const { kind, id, to } = change;
  const key = room.children.find((child) => child.key === change.key)?.key;
  if (kind === "leaveOutQuestions") return leaveOut(room, holdingUp(room));
  if (kind === "move") {
    if (!room.lines.some((line) => line.id === id)) return null;
    if (to === "everyone" || to === "out") return moveLine(room, id as string, { to });
    return keysIn(to, room.children) ? moveLine(room, id as string, { to: to as string[] }) : null;
  }
  if (kind === "add") { const child = childFrom(change); return child && addChild(room, child); }
  if (!key) return null;
  if (kind === "tick") return typeof change.tick === "boolean" ? setTick(room, key, change.tick) : null;
  if (kind === "extra") return typeof change.extra === "string" ? writeExtra(room, key, cut(change.extra, EXTRA_MAX)) : null;
  if (kind === "remove") return removeChild(room, key);
  if (kind === "rename") { const child = childFrom(change); return child && renameChild(room, key, child); }
  return null;
}

const childFrom = (sent: Loose): { name: string; childId: string | null } | null => {
  const name = typeof sent.name === "string" ? cut(sent.name.replace(/\s+/g, " ").trim(), NAME_MAX).trim() : "";
  return name ? { name, childId: isStoryId(sent.childId) ? sent.childId : null } : null;
};

// ---- What the screen shows: the website's sums and sentences (components/app/room/RoomSort.tsx). ----

function shown({ profile }: AppPerson, room: Room, source: Source) {
  const view = sheets(room);
  const ticked = tickedChildren(room);
  const holding = holdingUp(room);
  const left = getRemainingStories(profile);
  const willWrite = left === null ? ticked.length : Math.min(left, ticked.length);
  const line = ({ id, text, day }: RoomLine) => ({ id, text, day });
  /** The sentence before it in their notes: "She laughed" means nothing alone. */
  const before = (one: RoomLine) => { const last = room.lines[room.lines.indexOf(one) - 1]; return last?.block === one.block ? last.text : ""; };
  return {
    // How it was sorted goes with the room, so it is still said after a change.
    room: { ...room, source },
    source,
    questions: view.unplaced.map((one) => ({ ...line(one), before: before(one), guess: one.guess ?? [], couldBe: couldBe(room, one) })),
    children: view.byChild.map(({ child, lines }) => {
      const enough = enoughFor(room, child.key);
      return {
        key: child.key, name: child.name, childId: child.childId, lines: lines.map((one) => ({ ...line(one), also: one.also })), note: noteFor(room, child.key), extra: child.extra,
        enough, tooLittle: enough === "ok" ? null : tooLittle(enough, child.name), ticked: ticked.includes(child),
      };
    }),
    everyone: view.everyone.map(line),
    leftOut: view.out.map(line),
    canWrite: holding.length === 0 && willWrite > 0,
    answerFirst: holding.length ? answerFirst(holding.length) : null,
    writeLabel: writeLabel(Math.max(willWrite, 1)),
    allowanceLine: allowanceLine(left, getMonthlyStoryLimit(profile), ticked.map((child) => child.name)) || null,
  };
}

// ---- A room that has been on a phone. It is checked piece by piece, and one wrong piece refuses it all. ----

/** All the words in one room: a full page of notes, and everything that can be added for 24 children. */
const WORDS_MAX = 64_000;
/** What they changed, kept so it can be done again after they go back to their notes. The newest of it. */
const CHANGES_MAX = 500;

const only = (value: Loose, keys: string) => Object.keys(value).every((key) => keys.split(" ").includes(key));
const words = (value: unknown, max: number): value is string => typeof value === "string" && value.length <= max;
const count = (value: unknown) => Number.isInteger(value) && (value as number) >= 0 && (value as number) < 100_000;
const key = (value: unknown) => typeof value === "string" && /^c\d{1,3}$/.test(value);
const keysIn = (value: unknown, children: RoomChild[]) => Array.isArray(value) && new Set(value).size === value.length && value.every((one) => children.some((child) => child.key === one));
const different = (values: unknown[]) => new Set(values).size === values.length;

const goodChild = (one: Loose) => only(one, "key name childId spellings extra tick") && key(one.key) && words(one.name, NAME_MAX) && Boolean(one.name) && (one.childId === null || isStoryId(one.childId))
  && Array.isArray(one.spellings) && one.spellings.length > 0 && one.spellings.length <= 8 && one.spellings.every((spelling) => words(spelling, NAME_MAX)) && words(one.extra, WORDS_MAX) && (one.tick === null || typeof one.tick === "boolean");

const goodLine = (one: Loose, children: RoomChild[]) => only(one, "id text block row day scope to guess everyone out") && typeof one.id === "string" && /^l\d{1,5}$/.test(one.id) && words(one.text, ROOM_MAX_CHARS) && count(one.block) && count(one.row)
  // A child whose name was joined to another's can still be the heading a line was written under.
  && (one.day === null || words(one.day, 400)) && (one.scope === null || key(one.scope)) && keysIn(one.to, children) && (one.guess === undefined || keysIn(one.guess, children)) && typeof one.everyone === "boolean" && typeof one.out === "boolean";

const goodName = (value: unknown) => { const one = asRecord(value); return only(one, "name childId written") && words(one.name, NAME_MAX) && (one.childId === null || isStoryId(one.childId)) && (one.written === undefined || words(one.written, NAME_MAX)); };
const goodChange = (one: Loose) => {
  if (one.kind === "move") return only(one, "kind line nth to asked") && words(one.line, ROOM_MAX_CHARS) && count(one.nth) && (one.to === "everyone" || one.to === "out" || (Array.isArray(one.to) && one.to.length <= ROOM_MAX_CHILDREN && one.to.every((name) => words(name, NAME_MAX)))) && (one.asked === undefined || one.asked === "guess" || one.asked === "other");
  if (one.kind === "add") return only(one, "kind child") && goodName(one.child);
  if (one.kind === "name") return only(one, "kind child to") && words(one.child, NAME_MAX) && goodName(one.to);
  if (!words(one.child, NAME_MAX)) return false;
  if (one.kind === "off") return only(one, "kind child");
  if (one.kind === "tick") return only(one, "kind child tick") && typeof one.tick === "boolean";
  return one.kind === "extra" && only(one, "kind child extra") && words(one.extra, WORDS_MAX);
};

/** The room as we gave it, or null when anything in it is not. Pure. */
export function readRoom(value: unknown): { room: Room; source: Source } | null {
  const sent = asRecord(value);
  const { lines, children, changes, source = "ai" } = sent;
  if (!only(sent, "lines children changes source") || !Array.isArray(lines) || !Array.isArray(children) || !Array.isArray(changes) || !["ai", "rules", "mixed"].includes(source as string)) return null;
  // Removing a child puts what was typed for them back as a line, so a room can grow a little past what was sorted.
  if (children.length > ROOM_MAX_CHILDREN || lines.length > LINES_MAX + ROOM_MAX_CHILDREN) return null;
  if (!children.map(asRecord).every(goodChild) || !different(children.map((child: RoomChild) => child.key))) return null;
  if (!lines.map(asRecord).every((line) => goodLine(line, children as RoomChild[])) || !different(lines.map((line: RoomLine) => line.id))) return null;
  if ([...lines.map((line: RoomLine) => line.text), ...children.map((child: RoomChild) => child.extra)].reduce((sum, text) => sum + text.length, 0) > WORDS_MAX) return null;
  if (!changes.map(asRecord).every(goodChange)) return null;
  return { room: { lines, children, changes: changes.slice(-CHANGES_MAX) } as Room & { changes: Change[] }, source: source as Source };
}
