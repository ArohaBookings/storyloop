/**
 * The whole room, sorted by child (22 December 2026, switch WHOLE_ROOM_ON).
 *
 * Takes a messy week of notes and works out which line belongs to whom, for
 * the screen that says "Here is what you wrote about each child". The promise
 * on that screen is "These are your own words", so everything here only ever
 * copies: a line is one whole sentence of the note, moved but never reworded,
 * and every line is somewhere on the screen (tests/room-sort.test.ts checks
 * every word of 240 notes).
 *
 * The placing is done by the splitter that has been live since 23 September
 * (/api/group-split, protected, used as it is): up to 3,000 characters and
 * eight children a call. This file cuts a longer note at days and paragraphs,
 * puts the answers back together in order, and places by plain rules:
 *  - a line that names a child is about that child, and so is a line written
 *    under that child's name;
 *  - every other line is asked about, whoever sorted it: "Whose is this?".
 *    The splitter, or the rules when it cannot be reached, only ever offers a
 *    best guess as the first button (23 December 2026: with silent guesses,
 *    another child's line reached 10 of 120 made-up children's notes);
 *  - the guess for "He tried again" is the child before it; for a line that
 *    sets the scene, the children in that same moment, never the whole week.
 * The gate is tests/whole-room-wrong-child.test.ts: 120 notes, none with
 * another child's line.
 *
 * Pure, for the browser: no model, no request, no look-behind.
 */
import { getStoryClarification } from "@/lib/story-clarification";
import { fold, isVerbWord, nameList, nameOrWord, namesSomeoneElse, namesTheChild, sameName, spokenName, swapName, withoutSpeech } from "@/lib/whole-room";

/** What /api/group-split takes in one call. */
export const SORTER_MAX_CHARS = 3000;
export const SORTER_MAX_NAMES = 8;
const SORTER_MIN_WORDS = 6;
/** The most one go can hold: eight full calls. */
export const ROOM_MAX_CHARS = 24_000;

export type RoomLine = {
  id: string;
  /** The educator's own words: one whole sentence, or one jotted line. */
  text: string;
  /** The moment it belongs to: a paragraph, or the notes under one day. */
  block: number;
  /** The line of the page it was written on, so a child's notes keep their shape. */
  row: number;
  /** The day written above it ("Tues 10 Nov"), shown beside it. */
  day: string | null;
  /** The child's name written above it as a heading, or at the start of its line. */
  scope: string | null;
  /** Which children it is about. Nobody yet: "Whose is this?". */
  to: string[];
  /** While it is being asked about: who the sorter thinks it is. Never written from until the educator says so. */
  guess?: string[];
  /** The educator said it is for everyone, whoever is added later. */
  everyone: boolean;
  out: boolean;
};

export type RoomChild = {
  key: string;
  name: string;
  childId: string | null;
  /** How the notes write this child, first spelling first. */
  spellings: string[];
  /** "Add something you remember": the educator's own words too. */
  extra: string;
  /** Their tick, or null while the page decides by whether there is enough to write from. */
  tick: boolean | null;
};

export type ChildToSort = { name: string; childId: string | null; written?: string };

/**
 * What the educator changed on the sorting screen, in order. Lines and children
 * are named by their words, not their place, so the same changes can be made
 * again after they go back and add to their notes (doAgain).
 */
export type Change =
  | { kind: "move"; line: string; /** Which one, when the same words are there twice. */ nth: number; to: string[] | "everyone" | "out"; /** It answered "Whose is this?", with the first button or another. */ asked?: "guess" | "other" }
  | { kind: "tick"; child: string; tick: boolean }
  | { kind: "extra"; child: string; extra: string }
  | { kind: "add"; child: ChildToSort }
  | { kind: "off"; child: string }
  | { kind: "name"; child: string; to: ChildToSort };

export type Room = { lines: RoomLine[]; children: RoomChild[]; changes: Change[] };

// ---- Reading the notes into lines. ----

export type Piece = { kind: "line" | "day" | "name" | "mark"; text: string; block: number; row: number; day: string | null; scope: string | null };

const DAY = "(?:mon|tues?|wed(?:s|nes)?|thu(?:rs?)?|fri|sat(?:ur)?|sun)(?:day)?";
const MONTH = "(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)";
const DATE = `(?:\\d{1,2}(?:st|nd|rd|th)?\\s+${MONTH}(?:,?\\s+\\d{4})?|${MONTH}\\s+\\d{1,2}(?:st|nd|rd|th)?(?:,?\\s+\\d{4})?|\\d{1,2}[/.]\\d{1,2}(?:[/.]\\d{2,4})?)`;
const PART = "(?:am|pm|morning|afternoon|arvo)";
/** A day or a date at the start of a line, with whatever follows it. */
const DAY_START = new RegExp(`^((?:${DAY}\\.?(?:,?\\s+${DATE})?|${DATE})(?:\\s+${PART})?)(?=[\\s:.,–—-]|$)([\\s\\S]*)$`, "i");
const WHOLE_DAY = /^(mon|tues|wednes|thurs|fri|satur|sun)day\b/i;
const BULLET = /^([-–—*•·>]+\s+)(?=\S)/;

/** "Wed - he cried all morning" and "Wed - tears at drop off" are about a child, not the name of a day. */
const ABOUT_SOMEONE = /\b(?:he|she|they|his|hers?|him|them|their|tears?|tearful|upset|crying|cried|biting|bit|hit|hurt|sore|sick|unwell|unsettled|settled|sleep|slept|asleep|toilet|toileting|nappy|accident|tantrum|meltdown|bumped?|fell|boy|girl|child|baby)\b/i;
const aboutSomeone = (text: string) => ABOUT_SOMEONE.test(text) || (text.match(/[\p{L}\p{M}'’-]+/gu) ?? []).some((word) => !/ing$/i.test(word) && isVerbWord(fold(word)));

const wordsIn = (text: string) => text.trim().split(/\s+/).filter(Boolean).length;
const tidy = (text: string) => text.replace(/\s+/g, " ").trim();
const SHORT_FORMS = /(?:^|[\s(])(?:mr|mrs|ms|miss|dr|st|e\.g|i\.e|eg|ie|approx|vs)\.$/i;
/** "No. 5" and "blocks etc." are short forms too, unless a new sentence plainly starts: "Mia said no. Tama said yes." */
const SOMETIMES_SHORT = /(?:^|[\s(])(?:no|etc)\.$/i;

/** "Mia T. built" is one child's name; "Eden wrote an E. Tommy wrote a T." is two sentences. */
function isInitial(before: string, after: string, names: string[]): boolean {
  const lone = /(?:^|\s)([\p{L}\p{M}'’-]+)?\s*(?:^|\s|\()\p{L}\.$/u.exec(before);
  if (!lone) return false;
  const word = lone[1] ?? "";
  if (names.some((name) => startsWithName(after, name))) return false;
  return !word || (word.length > 1 && /^\p{Lu}/u.test(word) && !/^\p{Lu}+$/u.test(word));
}
const startsWithName = (text: string, name: string) => fold(text).startsWith(fold(name)) && namesTheChild(text.slice(0, name.length + 1), name);

/**
 * One written line, cut into whole sentences. Pure, and every character is
 * kept. Two children's sentences left in one line would put each in the
 * other's story, so it cuts in notes typed with no capitals too, and at a
 * semicolon when a child's name comes next.
 */
function sentences(line: string, names: string[] = []): string[] {
  const out: string[] = [];
  const told = withoutSpeech(line);
  let from = 0;
  for (let i = 0; i < line.length; i += 1) {
    const list = line[i] === ";" && names.some((name) => startsWithName(line.slice(i + 1).trimStart(), name));
    if (!list && !/[.!?…]/.test(line[i])) continue;
    let end = i + 1;
    while (end < line.length && /[.!?…]/.test(line[end])) end += 1;
    while (end < line.length && /["”'’)\]]/.test(line[end])) end += 1;
    // "stood up.Mia tried": typed on a phone with no space, still two sentences.
    const runOn = /\p{Ll}{2}$/u.test(line.slice(from, i)) && /^\p{Lu}\p{Ll}/u.test(line.slice(end));
    if (end < line.length && !/\s/.test(line[end]) && !runOn) { i = end - 1; continue; }
    let next = end;
    while (next < line.length && /\s/.test(line[next])) next += 1;
    if (line[i] === "." && end === i + 1) {
      const before = line.slice(from, end);
      const after = line.slice(next);
      if (SHORT_FORMS.test(before) || isInitial(before, after, names) || (SOMETIMES_SHORT.test(before) && !/^\p{Lu}/u.test(after) && !names.some((name) => startsWithName(after, name)))) { i = end - 1; continue; }
    }
    // `"Look!" said Theo` and "so many... then none" carry on, and so does a wrong cut like "stopped. wrote an E":
    // a sentence does not open with a small letter and a verb. Typed with no capitals, "tama held it" is a new one.
    if (!list && next < line.length && /\p{Ll}/u.test(line[next])) {
      const word = fold(/^[\p{L}\p{M}'’-]+/u.exec(line.slice(next))?.[0] ?? "");
      const child = names.some((name) => startsWithName(line.slice(next), name));
      // Speech carries on too: "rua! rua! rua!" is one thing said.
      if (told[i] !== line[i] || (!child && (/["”'’)\]…]/.test(line[end - 1]) || line.slice(i, end).startsWith("..") || isVerbWord(word)))) { i = end - 1; continue; }
    }
    const text = tidy(line.slice(from, end));
    if (text) out.push(text);
    from = end;
    i = end - 1;
  }
  const rest = tidy(line.slice(from));
  if (rest) out.push(rest);
  return out;
}

/** "1. Ava drew 2. Noah wrote": a list on one line, marks apart from words. Null when it is not one. */
function numberedList(line: string): Array<{ mark: string; text: string }> | null {
  if (!/^1[.)]\s+\S/.test(line)) return null;
  const items: Array<{ mark: string; text: string }> = [];
  let rest = line;
  for (let n = 1; ; n += 1) {
    const mark = new RegExp(`^${n}[.)]\\s+`).exec(rest);
    if (!mark) break;
    const body = rest.slice(mark[0].length);
    const next = new RegExp(`\\s${n + 1}[.)]\\s+(?=\\S)`).exec(body);
    items.push({ mark: mark[0].trim(), text: next ? body.slice(0, next.index) : body });
    if (!next) break;
    rest = body.slice(next.index + 1);
  }
  return items.length ? items : null;
}

/**
 * The notes as the page will show them: lines, and the headings they were
 * written under. Every word of the note is in exactly one piece. Pure.
 */
export function readNotes(note: string, names: string[]): Piece[] {
  const rows: string[] = [];
  // Someone who types with no capitals starts every jotting small: nothing says a row carries on.
  const capitals = /(?:^|\n)\s*(?:[-*•·]\s*)?\p{Lu}/u.test(note);
  for (const raw of note.normalize("NFC").replace(/\r\n?/g, "\n").replace(/\u00a0/g, " ").split("\n")) {
    const row = raw.trim();
    const last = rows[rows.length - 1];
    // Pasted text that wraps mid-sentence is one sentence, not two.
    if (row && last && capitals && last.length >= 60 && /[\p{L}\p{N},]$/u.test(last) && /^\p{Ll}/u.test(row) && !names.some((name) => startsWithName(row, name))) rows[rows.length - 1] = `${last} ${row}`;
    else rows.push(row);
  }

  const pieces: Piece[] = [];
  let block = 0;
  let day: string | null = null;
  let heading: string | null = null;
  let underHeading = 0;
  const startsWith = (text: string) => names.find((name) => startsWithName(text, name));
  const add = (kind: Piece["kind"], text: string, row: number, scope: string | null = null) => pieces.push({ kind, text, block, row, day, scope });

  rows.forEach((written, row) => {
    if (!written) {
      block += 1;
      if (underHeading > 0) heading = null;
      return;
    }
    let text = written;
    const bullet = BULLET.exec(text);
    if (bullet) { add("mark", bullet[1].trim(), row); text = text.slice(bullet[1].length); }

    const dated = DAY_START.exec(text);
    if (dated) {
      const [, when, after] = dated;
      const content = tidy(after.replace(/^[\s:.,–—-]+/, ""));
      const separated = /^\s*[:.–—-]/.test(after) || !content;
      const label = content && !/[.!?]$/.test(content) && wordsIn(content) <= 5 && !aboutSomeone(content) && !names.some((name) => namesTheChild(content, name));
      if (separated) {
        block += 1;
        heading = null;
        day = tidy(label ? text.replace(/[\s:.,–—-]+$/, "") : when);
        add("day", day, row);
        if (!content || label) return;
        text = content;
      } else if (WHOLE_DAY.test(text)) {
        block += 1;
        heading = null;
        day = null;
      }
    }

    const list = numberedList(text);
    for (const item of list ?? [{ mark: "", text }]) {
      if (item.mark) add("mark", item.mark, row);
      const alone = item.text.replace(/[\s:–—-]+$/, "");
      const who = names.find((name) => sameName(alone, name));
      if (who) { add("name", item.text, row); heading = who; underHeading = 0; continue; }
      const opens = startsWith(item.text);
      if (opens && heading && !sameName(opens, heading)) heading = null;
      const led = opens && /^(\s*\([^)]{0,30}\))?\s*[:–—-]/.test(item.text.slice(opens.length)) ? opens : null;
      for (const sentence of sentences(item.text, names)) { add("line", sentence, row, led ?? heading); if (heading) underHeading += 1; }
    }
  });
  return pieces;
}

/** The room before anything is placed: the children, and the notes as lines. Pure. */
export function startRoom(note: string, found: ChildToSort[]): Room {
  const children: RoomChild[] = [];
  for (const child of found) {
    const name = tidy(child.name);
    const written = tidy(child.written ?? child.name);
    if (!name) continue;
    const twin = children.find((one) => sameName(one.name, name));
    if (twin) { if (!twin.spellings.some((one) => sameName(one, written))) twin.spellings.push(written); continue; }
    children.push({ key: `c${children.length}`, name, childId: child.childId, spellings: sameName(written, name) ? [written] : [written, spokenName(name)], extra: "", tick: null });
  }
  const spellings = children.flatMap((child) => child.spellings);
  const keyOf = (name: string | null) => (name ? children.find((child) => child.spellings.some((one) => sameName(one, name)))?.key ?? null : null);
  const lines = readNotes(note, spellings)
    .filter((piece) => piece.kind === "line")
    .map((piece, index): RoomLine => ({ id: `l${index}`, text: piece.text, block: piece.block, row: piece.row, day: piece.day, scope: keyOf(piece.scope), to: [], guess: [], everyone: false, out: false }));
  return { lines, children, changes: [] };
}

// ---- Placing by rule. ----

/** Read once: a line is looked at many times while a big room is sorted and shown. */
const read = new WeakMap<RoomChild[], Map<string, string[]>>();

/** The children a line names, outside anything said aloud in it. */
function namedIn(text: string, children: RoomChild[]): string[] {
  const lines = read.get(children) ?? new Map<string, string[]>();
  read.set(children, lines);
  const before = lines.get(text);
  if (before) return before;
  const named = readNames(text, children);
  lines.set(text, named);
  return named;
}

function readNames(text: string, children: RoomChild[]): string[] {
  const told = withoutSpeech(text);
  const exact = children.filter((child) => child.spellings.some((spelling) => namesTheChild(told, spelling) && nameOrWord(told, spelling) === "name"));
  // "Mia T built the ramp" is Mia T, not the other Mia.
  return exact.filter((child) => !exact.some((other) => other !== child && other.spellings[0].length > child.spellings[0].length && fold(other.spellings[0]).startsWith(`${fold(child.spellings[0])} `) && !namesTheChild(swapName(told, other.spellings[0], "x"), child.spellings[0]))).map((child) => child.key);
}

const ONE_PERSON = /^(?:(?:and|but|so|then|after that|when|because|while|at first|later|finally|next|afterwards|by the end)[\s,]+)?(?:he|she|his|hers?|him)\b/i;
const SEVERAL = /^(?:(?:and|but|so|then|after that|later|finally|next)[\s,]+)?(?:they|both|together|the two|the pair|each)\b/i;
const THE_LOT = /^(?:(?:and|but|so|then|after that|later|finally|next)[\s,]+)?(?:we|they all|all|everyone|everybody|the (?:boys|girls|children|kids|tamariki|group|three|four|five|whole))\b/i;

/** How a line with no name in it begins: with "he" or "she" (or "'My go' he said"), with "they", with everyone, with a verb and nobody, or only with speech. */
function opening(text: string): "one" | "several" | "all" | "carries_on" | "other" {
  const told = withoutSpeech(text);
  const after = told.replace(/^["“”\s,.!?]+/, "");
  if (THE_LOT.test(after)) return "all";
  if (SEVERAL.test(after)) return "several";
  if (ONE_PERSON.test(after)) return "one";
  if (/["“”]/.test(told) && !/[\p{L}]/u.test(told)) return "carries_on";
  const first = fold(/^[\p{L}\p{M}'’-]+/u.exec(text)?.[0] ?? "");
  return first && !/ing$/.test(first) && isVerbWord(first) ? "carries_on" : "other";
}

/** "he" or "she", when a line says one and not the other. "Her" and "him" may be somebody else, so they do not count. */
function pronoun(text: string): "he" | "she" | null {
  const told = withoutSpeech(text);
  const he = /\b(?:he|his|himself)\b/i.test(told);
  const she = /\b(?:she|herself)\b/i.test(told) || /^(?:her|hers)\b/i.test(told);
  return he === she ? null : he ? "he" : "she";
}

const union = (lines: RoomLine[]) => [...new Set(lines.flatMap((line) => line.to))];

/**
 * Every line of `ids` placed, or asked about with a best guess. A line is only
 * ever placed by a name the educator wrote: in it, or above it with nobody else
 * named since. `said`: what the splitter answered; `scene`: what it called the
 * setting for everyone. Pure.
 */
function fill(room: Room, ids: Set<string>, scene: Set<string> = new Set(), said: Map<string, string[]> = new Map()): Room {
  const order = room.children.map((child) => child.key);
  const inOrder = (keys: string[]) => order.filter((key) => keys.includes(key));
  const mine = (line: RoomLine) => ids.has(line.id) && line.to.length === 0 && !line.everyone && !line.out;
  const names = new Map(room.lines.map((line) => [line.id, namedIn(line.text, room.children)]));
  // The guesses are worked out on a copy, line after line, so "she laughed" can follow "she jumped".
  const at = new Map(room.lines.map((line) => [line.id, line]));
  const lines = room.lines.map((line) => ({ ...line, to: line.to.length ? [...line.to] : mine(line) ? inOrder(said.get(line.id) ?? []) : [...(line.guess ?? [])] }));
  const open = (line: RoomLine) => line.to.length === 0 && ids.has(line.id) && !line.everyone && !line.out;

  for (const line of lines) {
    if (!open(line) || scene.has(line.id)) continue;
    const named = [...(names.get(line.id) ?? [])];
    if (line.scope && !named.includes(line.scope)) named.push(line.scope);
    line.to = inOrder(named);
  }
  const spellings = room.children.flatMap((child) => child.spellings);
  const stranger = new Set(lines.filter((line) => mine(at.get(line.id) as RoomLine) && namesSomeoneElse(line.text, spellings)).map((line) => line.id));
  const waiting: RoomLine[] = [];
  // How the note itself speaks of a child ("Georgia's tower was taller than she was"), so "he" is not offered for her.
  const spoken = new Map<string, "he" | "she">();
  lines.forEach((line, index) => {
    const says = pronoun(line.text);
    if (says && line.to.length === 1 && (names.get(line.id) ?? []).length === 1) spoken.set(line.to[0], says);
    // "Zephyr knocked it over" has no guess. "She called it Brian" still follows whoever she is.
    if (!open(line) || (stranger.has(line.id) && opening(line.text) !== "one")) return;
    const before = lines.slice(0, index).filter((one) => one.block === line.block && one.to.length > 0);
    const last = before[before.length - 1];
    if (scene.has(line.id) || !last) { waiting.push(line); return; }
    const kind = opening(line.text);
    if (kind === "one" && says) {
      const who = [...before].reverse().find((one) => one.to.length === 1 && (spoken.get(one.to[0]) ?? says) === says);
      if (who && (who === last || spoken.get(last.to[0]) !== undefined)) { line.to = [...who.to]; spoken.set(who.to[0], says); }
    } else if ((kind === "one" || kind === "carries_on") && last.to.length === 1) line.to = [...last.to];
    else if (kind === "carries_on" && last.to.length > 1 && !/["“”'‘]/.test(line.text[0])) line.to = [...last.to];
    else if (kind === "all") waiting.push(line);
    else if (kind === "several") {
      const near = last.to.length > 1 ? last.to : union(before.slice(-2));
      if (near.length > 1) line.to = inOrder(near);
    }
  });
  // A moment with one child in it is about that child, line by line, whoever else is about.
  for (const line of lines.filter((one) => open(one) && !stranger.has(one.id))) {
    const moment = union(lines.filter((one) => one.block === line.block));
    if (moment.length === 1) line.to = moment;
  }
  // What sets the scene is for the children in the same moment, or failing that the same day.
  for (const line of waiting.filter(open)) {
    const moment = union(lines.filter((one) => one.block === line.block));
    const sameDay = line.day ? union(lines.filter((one) => one.day === line.day)) : [];
    line.to = inOrder(moment.length ? moment : sameDay);
  }

  // What is placed, and what is asked.
  const alone = room.children.length === 1 && !room.lines.some((line) => namesSomeoneElse(line.text, spellings));
  return {
    ...room,
    lines: room.lines.map((line, index) => {
      if (!mine(line)) return line;
      const named = names.get(line.id) ?? [];
      const best = lines[index].to;
      const others = (said.get(line.id) ?? []).filter((key) => !named.includes(key));
      const ask = (guess: string[]): RoomLine => ({ ...line, to: [], guess: inOrder(guess) });
      const put = (to: string[]): RoomLine => ({ ...line, to: inOrder(to), guess: [] });
      // One child in the room and nobody else in the notes: it is their note, as a single story's is.
      if (alone) return best.length ? put(best) : ask([]);
      const start = opening(line.text);
      if (named.length > 0) {
        const about = (said.get(line.id) ?? []).filter((key) => named.includes(key));
        const under = line.scope !== null && !named.includes(line.scope);
        // "She taped it up for Noah": Noah is named, and somebody else did it.
        const before = start === "one" || start === "several" ? lines.slice(0, index).filter((one) => one.block === line.block && one.to.length > 0).at(-1)?.to ?? [] : null;
        if (under || others.length > 0 || before) return ask([...named, ...others, ...(under ? [line.scope as string] : []), ...(before ?? [])]);
        return put(about.length ? about : named);
      }
      if (line.scope && others.every((key) => key === line.scope) && !stranger.has(line.id)) {
        let first = index;
        while (first > 0 && room.lines[first - 1].scope === line.scope) first -= 1;
        if (room.lines.slice(first, index).every((one) => (names.get(one.id) ?? []).every((key) => key === line.scope) && !namesSomeoneElse(one.text, spellings))) return put([line.scope]);
      }
      return ask(best);
    }),
  };
}

/** Every line placed by the rules alone. Pure. */
export function placeByRules(room: Room): Room {
  return fill(room, new Set(room.lines.map((line) => line.id)));
}

// ---- The splitter: what goes to it, and what comes back. ----

export type Cut = { text: string; names: string[]; lineIds: string[]; /** Nothing to ask: the rules place it. */ local: boolean };
/** What /api/group-split answers with (lib/ai/group-split.ts GroupSplit). */
export type SorterAnswer = { source: "ai" | "rules"; children: Array<{ name: string; fragments: string[] }>; shared: string[] };

/** The text of a run of lines as it is sent: their days and name headings with them, so "she" can be followed. */
function cutText(lines: RoomLine[], children: RoomChild[]): { text: string; at: Array<{ id: string; start: number; end: number }> } {
  let text = "";
  const at: Array<{ id: string; start: number; end: number }> = [];
  let previous: RoomLine | null = null;
  for (const line of lines) {
    if (previous) text += line.block !== previous.block ? "\n\n" : line.row !== previous.row ? "\n" : " ";
    if (line.day && line.day !== previous?.day) text += `${line.day}:\n`;
    const above = line.scope && line.scope !== previous?.scope ? children.find((child) => child.key === line.scope)?.spellings[0] : null;
    if (above && !namesTheChild(line.text, above)) text += `${above}:\n`;
    const start = plain(text).length + (text ? 1 : 0);
    text += line.text;
    at.push({ id: line.id, start, end: start + plain(line.text).length });
    previous = line;
  }
  return { text, at };
}

/** The splitter's own way of comparing: one kind of quote mark, one kind of space. */
const plain = (text: string) => text.replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/\s+/g, " ").trim();

/** The note cut into calls, at days and paragraphs first, then between sentences. In order, every line once. Pure. */
export function cutForSorter(room: Room): Cut[] {
  // Measured once per line: a big room is 400 lines and 24 names.
  const about = new Map(room.lines.map((line) => [line.id, [...new Set([...namedIn(line.text, room.children), ...(line.scope ? [line.scope] : [])])]]));
  const keysOf = (lines: RoomLine[]) => [...new Set(lines.flatMap((line) => about.get(line.id) ?? []))];
  const HEADINGS = 60; // a day and a name heading, at their longest
  const size = (lines: RoomLine[]) => lines.reduce((sum, line, index) => sum + line.text.length + 2 + (line.day !== lines[index - 1]?.day || line.scope !== lines[index - 1]?.scope ? HEADINGS : 0), 0);
  const fits = (lines: RoomLine[]) => size(lines) <= SORTER_MAX_CHARS && keysOf(lines).length <= SORTER_MAX_NAMES;

  const groups: RoomLine[][] = [];
  for (const line of room.lines) {
    const last = groups[groups.length - 1];
    if (last && last[0].block === line.block) last.push(line);
    else groups.push([line]);
  }
  const runs: RoomLine[][] = [];
  let run: RoomLine[] = [];
  const close = () => { if (run.length) runs.push(run); run = []; };
  for (const group of groups) {
    if (fits([...run, ...group])) { run = [...run, ...group]; continue; }
    close();
    if (fits(group)) { run = group; continue; }
    for (const line of group) {
      if (!fits([...run, line])) close();
      run = [...run, line];
      if (!fits([line])) close();
    }
  }
  close();
  return runs.map((lines) => {
    const keys = keysOf(lines);
    const { text } = cutText(lines, room.children);
    return {
      text, lineIds: lines.map((line) => line.id),
      names: room.children.filter((child) => keys.includes(child.key)).map((child) => child.spellings[0]),
      local: keys.length < 2 || keys.length > SORTER_MAX_NAMES || text.length > SORTER_MAX_CHARS || wordsIn(text) < SORTER_MIN_WORDS,
    };
  });
}

/** One answer from the splitter put onto its lines; what it left out is placed by rule or left to be asked about. Pure. */
export function placeFromSorter(room: Room, cut: Cut, answer: SorterAnswer | null): Room {
  const ids = new Set(cut.lineIds);
  if (cut.local || !answer || answer.source === "rules") return fill(room, ids);
  const mine = room.lines.filter((line) => ids.has(line.id));
  const { text, at } = cutText(mine, room.children);
  const hay = plain(text);
  const spots = (fragment: string) => {
    const needle = plain(fragment).replace(/^[\s,;:.-]+|[\s,;]+$/g, "");
    const found: Array<{ start: number; end: number }> = [];
    if (needle.length < 3) return found;
    for (let i = hay.indexOf(needle); i >= 0; i = hay.indexOf(needle, i + needle.length)) found.push({ start: i, end: i + needle.length });
    return found;
  };
  const touched = (spot: { start: number; end: number }) => at.filter((line) => line.start < spot.end && spot.start < line.end).map((line) => line.id);
  const to = new Map<string, Set<string>>();
  for (const child of answer.children) {
    const key = room.children.find((one) => one.spellings.some((spelling) => sameName(spelling, child.name)))?.key;
    if (!key) continue;
    const all = child.fragments.map(spots).filter((found) => found.length > 0);
    const sure = all.filter((found) => found.length === 1).map((found) => found[0].start);
    for (const found of all) {
      // "She laughed." twice in one note: the one nearest the rest of what is about this child.
      const gap = (spot: { start: number }) => Math.min(...sure.map((start) => (spot.start >= start ? spot.start - start : (start - spot.start) * 3)), Infinity);
      const best = found.length === 1 || sure.length === 0 ? found[0] : [...found].sort((a, b) => gap(a) - gap(b))[0];
      for (const id of touched(best)) to.set(id, (to.get(id) ?? new Set()).add(key));
    }
  }
  const scene = new Set(answer.shared.flatMap((fragment) => spots(fragment).slice(0, 1).flatMap(touched)).filter((id) => !to.has(id)));
  return fill(room, ids, scene, new Map([...to].map(([id, keys]) => [id, [...keys]])));
}

// ---- "Whose is this?": what is still being asked. ----

/** Lines nobody has answered for yet. */
export const openLines = (room: Room) => room.lines.filter((line) => !line.out && !line.everyone && line.to.length === 0);

/** The children a line with no name could be about: the ones in the same moment, or the same day, or anyone. */
export function couldBe(room: Room, line: RoomLine): string[] {
  const near = (same: (one: RoomLine) => boolean) => [...new Set(room.lines.filter((one) => one !== line && !one.out && same(one)).flatMap((one) => [...one.to, ...(one.guess ?? []), ...namedIn(one.text, room.children)]))];
  const moment = near((one) => one.block === line.block);
  const day = moment.length || !line.day ? moment : near((one) => one.day === line.day);
  const keys = new Set([...(line.guess ?? []), ...day]);
  return room.children.map((child) => child.key).filter((key) => (keys.size > 0 ? keys.has(key) : true));
}

/**
 * The questions that hold a story up: any that could be about a child who is
 * still to be written about. A child the educator has unticked holds up nobody.
 */
export function holdingUp(room: Room): RoomLine[] {
  const wanted = new Set(room.children.filter((child) => child.tick !== false).map((child) => child.key));
  if (wanted.size === 0) return [];
  return openLines(room).filter((line) => couldBe(room, line).some((key) => wanted.has(key)));
}

/** "Leave these out": the lines they would rather not answer for, out of every story and still on the screen. */
export function leaveOut(room: Room, lines: RoomLine[]): Room {
  return lines.reduce((so, line) => moveLine(so, line.id, { to: "out" }), room);
}

// ---- What the screen shows. ----

/** Whether a line goes to every child in the room. */
export function forEveryone(room: Room, line: RoomLine): boolean {
  return line.everyone || (room.children.length > 1 && line.to.length === room.children.length);
}

const nameOf = (room: Room, key: string) => room.children.find((child) => child.key === key)?.name ?? "";
const isTheirs = (room: Room, line: RoomLine, key: string) => !line.out && (line.to.includes(key) || line.everyone);

export type SheetLine = RoomLine & { /** The others who get this line too. */ also: string[] };
export type Sheets = { unplaced: RoomLine[]; everyone: RoomLine[]; out: RoomLine[]; byChild: Array<{ child: RoomChild; lines: SheetLine[] }> };

/** Every line of the notes, once, or marked with who else gets it. Pure. */
export function sheets(room: Room): Sheets {
  const placed = room.lines.filter((line) => !line.out);
  return {
    unplaced: placed.filter((line) => !line.everyone && line.to.length === 0),
    everyone: placed.filter((line) => forEveryone(room, line)),
    out: room.lines.filter((line) => line.out),
    byChild: room.children.map((child) => ({
      child,
      lines: placed.filter((line) => !forEveryone(room, line) && line.to.includes(child.key)).map((line) => ({ ...line, also: line.to.filter((key) => key !== child.key).map((key) => nameOf(room, key)) })),
    })),
  };
}

/** What a child's story is written from: their lines, the ones for everyone, their days, and what the educator added. Pure. */
export function noteFor(room: Room, key: string): string {
  let text = "";
  let previous: RoomLine | null = null;
  for (const line of room.lines.filter((one) => isTheirs(room, one, key))) {
    if (previous) text += line.row === previous.row ? " " : "\n";
    if (line.day && line.day !== previous?.day) text += `${line.day}: `;
    text += line.text;
    previous = line;
  }
  const extra = room.children.find((child) => child.key === key)?.extra.trim() ?? "";
  return [text, extra].filter(Boolean).join("\n");
}

/** A home visit as one plain record: each child, and the visitor's own sentences about them. The names are the only headings. Pure. */
export function visitSummary(room: Room): string {
  return room.children.map((child) => ({ name: child.name, note: noteFor(room, child.key).trim() })).filter((one) => one.note).map((one) => `${one.name}\n${one.note}`).join("\n\n");
}

export type Enough = "ok" | "few" | "none" | "hurt";

/** Fewer words than this about a child is a mention, not a moment: "Zoe watched." */
const ENOUGH_WORDS = 6;

/**
 * Whether there is enough about this child to write from: a few words that are
 * really about them (not the weather that day), and the writer's own test for a
 * thin note (lib/story-clarification.ts). Pure.
 */
export function enoughFor(room: Room, key: string): Enough {
  const child = room.children.find((one) => one.key === key);
  if (!child) return "none";
  const about = room.lines.filter((line) => isTheirs(room, line, key) && ((line.to.length === 1 && !line.everyone) || line.scope === key || namedIn(line.text, [child]).length > 0));
  const own = [...about.map((line) => line.text), child.extra.trim()].filter(Boolean).join("\n");
  if (!own) return "none";
  const check = getStoryClarification({ observations: own, childName: child.name });
  if (check.kind === "safety_review") return "hurt";
  return check.needsClarification || wordsIn(own) < ENOUGH_WORDS ? "few" : "ok";
}

/** The children a story will be written for: ticked by the educator, or by default when there is enough. Pure. */
export function tickedChildren(room: Room): RoomChild[] {
  return room.children.filter((child) => child.tick ?? enoughFor(room, child.key) === "ok").filter((child) => noteFor(room, child.key).trim().length > 0);
}

export const isTicked = (room: Room, key: string) => tickedChildren(room).some((child) => child.key === key);

// ---- What the educator changes. ----

export type MoveTo = { to: string[] | "everyone" | "out" };

export function moveLine(room: Room, id: string, move: MoveTo): Room {
  const moved = room.lines.find((line) => line.id === id);
  if (!moved) return room;
  const nth = room.lines.filter((line) => line.text === moved.text).indexOf(moved);
  const lines = room.lines.map((line) => {
    if (line.id !== id) return line;
    if (move.to === "everyone") return { ...line, to: [], everyone: true, out: false };
    if (move.to === "out") return { ...line, out: true };
    return { ...line, to: room.children.map((child) => child.key).filter((key) => (move.to as string[]).includes(key)), everyone: false, out: false };
  });
  const to = typeof move.to === "string" ? move.to : move.to.map((key) => nameOf(room, key));
  const wasOpen = !moved.out && !moved.everyone && moved.to.length === 0;
  const guess = moved.guess ?? [];
  const everybody = guess.length > 0 && guess.length === room.children.length;
  const right = guess.length > 0 && (move.to === "everyone" ? everybody : move.to !== "out" && move.to.length === guess.length && guess.every((key) => move.to.includes(key)));
  return { ...room, lines, changes: [...room.changes, { kind: "move", line: moved.text, nth, to, ...(wasOpen ? { asked: right ? "guess" as const : "other" as const } : {}) }] };
}

export function setTick(room: Room, key: string, tick: boolean): Room {
  return { ...room, children: room.children.map((child) => (child.key === key ? { ...child, tick } : child)), changes: [...room.changes, { kind: "tick", child: nameOf(room, key), tick }] };
}

export function writeExtra(room: Room, key: string, extra: string): Room {
  const child = nameOf(room, key);
  // Typed a letter at a time: one change, not forty.
  const last = room.changes[room.changes.length - 1];
  const before = last?.kind === "extra" && last.child === child ? room.changes.slice(0, -1) : room.changes;
  return { ...room, children: room.children.map((one) => (one.key === key ? { ...one, extra } : one)), changes: [...before, { kind: "extra", child, extra }] };
}

/** "Mia T" is also just "Mia", unless there is another Mia in the room: then a plain "Mia" is asked about, never given to both. */
function spellingsFor(name: string, others: RoomChild[]): string[] {
  const spoken = spokenName(name);
  return sameName(spoken, name) || others.some((child) => sameName(spokenName(child.name), spoken)) ? [name] : [spoken, name];
}

/** Another child in the room: the lines that name them come with them. Pure. */
export function addChild(room: Room, found: ChildToSort): Room {
  const name = tidy(found.name);
  if (!name || room.children.some((child) => sameName(child.name, name) || (found.childId && child.childId === found.childId))) return room;
  const next = Math.max(-1, ...room.children.map((child) => Number(child.key.slice(1)))) + 1;
  const child: RoomChild = { key: `c${next}`, name, childId: found.childId, spellings: spellingsFor(name, room.children), extra: "", tick: null };
  const lines = room.lines.map((line) => (!line.out && !line.everyone && namedIn(line.text, [child]).length > 0 ? { ...line, to: [...line.to, child.key] } : line));
  return { ...room, children: [...room.children, child], lines, changes: [...room.changes, { kind: "add", child: { name, childId: found.childId } }] };
}

/** Not a child after all: their lines, and anything typed for them, go back to "Whose is this?". Pure. */
export function removeChild(room: Room, key: string): Room {
  const child = room.children.find((one) => one.key === key);
  if (!child) return room;
  const lines = room.lines.map((line) => (line.to.includes(key) || line.guess?.includes(key) || line.scope === key ? { ...line, to: line.to.filter((one) => one !== key), guess: (line.guess ?? []).filter((one) => one !== key), scope: line.scope === key ? null : line.scope } : line));
  if (child.extra.trim()) {
    const last = room.lines[room.lines.length - 1];
    const id = `l${Math.max(-1, ...room.lines.map((line) => Number(line.id.slice(1)))) + 1}`;
    lines.push({ id, text: tidy(child.extra), block: (last?.block ?? 0) + 1, row: (last?.row ?? 0) + 1, day: null, scope: null, to: [], guess: [], everyone: false, out: false });
  }
  return { ...room, children: room.children.filter((one) => one.key !== key), lines, changes: [...room.changes, { kind: "off", child: child.name }] };
}

/**
 * A name put right. A misspelling is put right in the lines as well, on screen,
 * by its first name only; a name that is already in the room joins the two. Pure.
 */
export function renameChild(room: Room, key: string, to: ChildToSort): Room {
  const name = tidy(to.name);
  const child = room.children.find((one) => one.key === key);
  if (!child || !name) return room;
  const spoken = spokenName(name);
  const wrong = child.spellings.filter((spelling) => !sameName(spelling, spoken) && !sameName(spelling, name));
  const lines = room.lines.map((line) => {
    const text = wrong.reduce((so, spelling) => swapName(so, spelling, spoken), line.text);
    return text === line.text ? line : { ...line, text };
  });
  const changes: Change[] = [...room.changes, { kind: "name", child: child.name, to: { name, childId: to.childId } }];
  const twin = room.children.find((one) => one.key !== key && (sameName(one.name, name) || (to.childId !== null && one.childId === to.childId)));
  if (twin) {
    const order = room.children.map((one) => one.key).filter((one) => one !== key);
    return {
      changes,
      children: room.children.filter((one) => one.key !== key).map((one) => (one.key === twin.key ? { ...one, extra: [one.extra.trim(), child.extra.trim()].filter(Boolean).join("\n"), childId: one.childId ?? to.childId } : one)),
      lines: lines.map((line) => {
        const joined = (keys: string[]) => (keys.includes(key) ? order.filter((one) => keys.includes(one) || one === twin.key) : keys);
        return { ...line, to: joined(line.to), guess: joined(line.guess ?? []) };
      }),
    };
  }
  return { changes, lines, children: room.children.map((one) => (one.key === key ? { ...one, name, childId: to.childId, spellings: spellingsFor(name, room.children.filter((other) => other.key !== key)) } : one)) };
}

/**
 * The same changes made again, to notes that were sorted a second time: a line
 * they moved stays moved, a name they put right stays right, and nothing they
 * typed is lost. A line or a child who is no longer there is passed over. Pure.
 */
export function doAgain(room: Room, changes: Change[]): Room {
  return changes.reduce((so, change): Room => {
    const keyOf = (name: string) => (so.children.find((child) => sameName(child.name, name)) ?? so.children.find((child) => child.spellings.some((spelling) => sameName(spelling, name))))?.key ?? "";
    if (change.kind === "add") return addChild(so, change.child);
    if (change.kind === "move") {
      const line = so.lines.filter((one) => one.text === change.line)[change.nth];
      const to = typeof change.to === "string" ? change.to : change.to.map(keyOf).filter(Boolean);
      return line && to.length > 0 ? moveLine(so, line.id, { to }) : so;
    }
    const key = keyOf(change.child);
    if (!key) return so;
    if (change.kind === "tick") return setTick(so, key, change.tick);
    if (change.kind === "extra") return writeExtra(so, key, change.extra);
    return change.kind === "off" ? removeChild(so, key) : renameChild(so, key, change.to);
  }, room);
}

/** What they changed and what they were asked, for one count when they press Write (room_fixed). Numbers only. */
export function fixesOf(room: Room): { moved: number; edited: number; added: number; removed: number; asked: number; as_guessed: number } {
  const count = (kind: Change["kind"]) => room.changes.filter((change) => change.kind === kind).length;
  const answers = room.changes.flatMap((change) => (change.kind === "move" && change.asked ? [change.asked] : []));
  return { moved: count("move") - answers.length, asked: answers.length, as_guessed: answers.filter((answer) => answer === "guess").length, edited: room.children.filter((child) => child.extra.trim()).length, added: count("add"), removed: count("off") };
}

/** "Mia and Tama" for a line that names them both: the one tap that keeps a shared line shared. */
export function togetherOption(room: Room, line: RoomLine): { keys: string[]; label: string } | null {
  const keys = namedIn(line.text, room.children);
  if (keys.length < 2 || keys.length >= room.children.length) return null;
  return { keys, label: nameList(room.children.filter((child) => keys.includes(child.key)).map((child) => child.name), 3) };
}
