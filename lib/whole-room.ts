/**
 * Who is in this note (22 December 2026, switch WHOLE_ROOM_ON).
 *
 * An educator tips in a week of notes and the writer says "You've named 3
 * children: Mia, Tama and Zoe." This file finds them, in the browser, with no
 * model and nothing sent anywhere. Why it matters: writing
 * about a room means doing the same thing once per child, and the people who do
 * it are the ones who stay.
 *
 * It must be right far more often than it is clever. A wrong name in front of
 * an educator costs trust; a missed one costs a tap on the next screen. So:
 *  - children this account already has come first, in any case;
 *  - any other name must be seen DOING or SAYING something in the note;
 *  - names that are also words (Will, Grace, May, Kai, Tui) need a person's
 *    verb after them; names rare among under-sixes (Karen, Steve) need an age;
 *  - kaiako, nanas, pets, brands, characters, places and room names are out,
 *    and a name introduced that way ("Kaiako Ben") stays out for the whole note.
 *
 * Pure and tested on more than 240 made-up notes, half of which must bring no offer
 * (tests/whole-room.test.ts).
 * No look-behind in any pattern: iPhones before iOS 16.4 cannot load one.
 */
import { APOSTROPHES, fold, sameName, spokenName } from "@/lib/child-names";
import { ROOM_MAX_CHILDREN } from "@/lib/room-tab";
import { blankDates } from "@/lib/story-context";
import {
  BETWEEN, CHARACTER_NAMES, CLAUSE_WORDS, COMMON_CAPITALS, FIRST_NAMES, GROWN_UP_NAMES, GROWN_UP_TITLES, NEVER_NAMES, NOT_A_CHILD_PHRASES, NOT_HERE, NOT_VERBS,
  OTHER_VERBS, PERSON_VERBS, PREPOSITIONS, RISKY_IN_LOWER_CASE, SEEING_VERBS, THING_AFTER, VISITS_FROM, WHAT_THEY_ARE, WORD_NAMES, WORK_VERBS,
} from "@/lib/whole-room-words";

export { fold, nameList, sameName, spokenName } from "@/lib/child-names";

/** A child this account already has: a saved profile, or a name from its own stories. */
export type KnownChild = { name: string; childId?: string | null };

export type NamedChild = {
  /** What to call them on the page: the saved spelling, or the note's. */
  name: string;
  /** How the note spells it, for the splitter, which looks for the exact word. */
  written: string;
  childId: string | null;
  known: boolean;
  /** They did or said something in this note, and were not only mentioned. */
  did: boolean;
  /** Where they first appear, so they stay in the order they were written about. */
  at: number;
};

export { ROOM_MAX_CHILDREN } from "@/lib/room-tab";

// ---- Letters. ----

/** The same, one letter for one letter, so positions still match the note. The last one is kept: a line is asked about once per child. */
let foldedFrom = "";
let foldedTo = "";
function foldInPlace(text: string): string {
  if (text === foldedFrom) return foldedTo;
  let out = "";
  for (let i = 0; i < text.length; i += 1) {
    const plain = text[i].normalize("NFD")[0] ?? " ";
    const lower = plain.toLowerCase();
    out += lower.length === 1 ? lower : plain;
  }
  foldedFrom = text;
  foldedTo = out.replace(APOSTROPHES, "'");
  return foldedTo;
}

/** How a name is looked up: "Ma'ata" as maata, "Lily-Rose" by its first half. */
const lookUp = (key: string) => key.replace(/'/g, "");
const inNames = (names: ReadonlySet<string>, key: string) => names.has(lookUp(key)) || (names === FIRST_NAMES && /^hine[a-z]{3,}$/.test(key)) || (key.includes("-") && names.has(lookUp(key.split("-")[0])));

/** A name on our own list of first names, for telling "Tamihana, Mia" from "Mia, Tama". */
export const isFirstName = (word: string) => inNames(FIRST_NAMES, fold(word)) || WORD_NAMES.has(fold(word));

const isLetter = (char: string | undefined) => Boolean(char) && /[\p{L}\p{M}]/u.test(char as string);
const isUpper = (char: string | undefined) => Boolean(char) && /\p{Lu}/u.test(char as string);
const titleCase = (word: string) => word.split(/([ '-])/).map((part) => (part ? part[0].toUpperCase() + part.slice(1).toLowerCase() : part)).join("");

/** One child's name, as a saved story may hold it: not "Mia and Tama", "Tues", "The group" or "Room 3". */
export function looksLikeAName(text: string): boolean {
  const name = text.trim();
  if (name.length < 2 || name.length > 40 || /[\d,&+/()]/.test(name) || !isLetter(name[0].replace(/['’ʻ]/, "a"))) return false;
  const parts = fold(name).split(/\s+/);
  if (parts.length > 3 || parts.includes("and") || GROWN_UP_TITLES.has(parts[0])) return false;
  const first = /^(te|nga)$/.test(parts[0]) ? parts.slice(0, 2).join(" ") : parts[0];
  return inNames(FIRST_NAMES, first) || WORD_NAMES.has(first) || (!COMMON_CAPITALS.has(first) && !NEVER_NAMES.has(first) && !isVerbWord(first));
}

/** Whether a line names this child: whole words, any case, with or without macrons. A name that is also a word needs its capital. */
export function namesTheChild(line: string, name: string): boolean {
  const target = fold(name).replace(/\s+/g, " ");
  if (!target) return false;
  const text = line.normalize("NFC");
  const flat = foldInPlace(text);
  let from = 0;
  for (;;) {
    const at = flat.indexOf(target, from);
    if (at < 0) return false;
    from = at + 1;
    const before = text[at - 1];
    const after = text[at + target.length];
    if (isLetter(before) || isLetter(after)) continue;
    // "Lily-Rose" is not Lily, and "Rose" is not in "Lily-Rose".
    if ((after === "-" && isLetter(text[at + target.length + 1]) && isUpper(text[at + target.length + 1])) || (before === "-" && isLetter(text[at - 2]))) continue;
    if (WORD_NAMES.has(target) && !isUpper(text[at])) continue;
    return true;
  }
}

/**
 * Whether a line that opens with a name that is also a word is about the child:
 * "Kai was making a fort" is, "Kai was late today" and "Sunny day tomorrow" may
 * not be. Only the first word of a line is in doubt: its capital says nothing.
 */
export function nameOrWord(line: string, name: string): "name" | "word" {
  const target = fold(name).replace(/\s+/g, " ");
  const text = line.trimStart();
  if (!WORD_NAMES.has(target) || !foldInPlace(text).startsWith(target)) return "name";
  const rest = text.slice(target.length);
  if (/^(?:['’]s\b|\s*[:&+,(–—-])/.test(rest) || /^\s*$/.test(rest)) return "name";
  const next = rest.match(/[\p{L}\p{M}'’-]+/gu)?.map(fold) ?? [];
  while (next.length > 1 && (BETWEEN.has(next[0]) || /ly$/.test(next[0]))) next.shift();
  if (next[0] === "and" || next[0] === "n") return "name";
  if (/^(is|was|has|had|can|could|would|wanted|will)$/.test(next[0])) return /ing$/.test(next[1] ?? "") || /^(been|to|a|the|not|in|on|at|up|out|first|so)$/.test(next[1] ?? "") || isVerbWord(next[1] ?? "") ? "name" : namesTheChild(text.slice(target.length), name) ? "name" : "word";
  if (NOT_ENOUGH[target]?.has(next[0])) return "word";
  return isVerbWord(next[0]) ? "name" : "word";
}

/** A word in the line looks like somebody who is not on the list ("Zephyr knocked it over"): then it is not quietly given to the child before. */
export function namesSomeoneElse(line: string, names: string[]): boolean {
  const text = withoutSpeech(line.normalize("NFC"));
  const words = [...text.matchAll(/[\p{L}\p{M}ʻ](?:[\p{L}\p{M}ʻ]|['’-](?=[\p{L}\p{M}]))*/gu)];
  return words.some((match, index) => {
    const raw = match[0].replace(/['’]s$/i, "");
    const key = fold(raw);
    if (!isUpper(raw[0]) || raw.length < 2 || COMMON_CAPITALS.has(key) || NEVER_NAMES.has(key) || names.some((name) => namesTheChild(raw, name) || fold(name).split(" ").includes(key))) return false;
    if (index > 0 && !/[.!?]\s*$/.test(text.slice(0, match.index))) return true;
    const next = words[index + 1]?.[0] ?? "";
    return !isVerbWord(key) && next === next.toLowerCase() && isVerbWord(fold(next));
  });
}

/** One name put right wherever it stands as a whole word: "Mai's tower" becomes "Mia's tower", and nothing else in the line moves. */
export function swapName(line: string, from: string, to: string): string {
  const target = fold(from).replace(/\s+/g, " ");
  const text = line.normalize("NFC");
  if (!target || !to.trim()) return line;
  const flat = foldInPlace(text);
  let out = "";
  let last = 0;
  for (let at = flat.indexOf(target); at >= 0; at = flat.indexOf(target, at + target.length)) {
    if (isLetter(text[at - 1]) || isLetter(text[at + target.length]) || (WORD_NAMES.has(target) && !isUpper(text[at]))) continue;
    out += text.slice(last, at) + to.trim();
    last = at + target.length;
  }
  return out + text.slice(last);
}

/** The ones who did or said something: two or more of these bring the offer. */
export function didSomething(children: NamedChild[]): NamedChild[] {
  return children.filter((child) => child.did);
}

// ---- Clearing away what is not about a child in the room. ----

/** Tongan first names that open with a glottal stop, often typed as an apostrophe. */
const GLOTTAL_NAMES = new Set("ofa alisi akosita amanaki amelia ana atunaisa epeli eseta etuate isileli ilaisaane olioni unaloto uluaki otuhouma eleni emeline".split(" "));

const spaces = (n: number) => " ".repeat(n);

/** What a child or a colleague said is not the educator's account of who did what: blanked, with the marks kept. */
export function withoutSpeech(text: string): string {
  const out = text.split("");
  const close = (open: number, marks: string, max: number, single: boolean) => {
    for (let j = open + 1; j < Math.min(text.length, open + max); j += 1) {
      if (text[j] === "\n" && text[j + 1] === "\n") return -1;
      if (!marks.includes(text[j])) continue;
      if (single && (/\s/.test(text[j - 1]) || isLetter(text[j + 1]))) continue;
      return j;
    }
    return -1;
  };
  for (let i = 0; i < text.length; i += 1) {
    const char = text[i];
    if (char === '"' || char === "“") {
      const end = close(i, '"”', 600, false);
      if (end < 0) continue;
      for (let k = i + 1; k < end; k += 1) if (out[k] !== "\n") out[k] = " ";
      out[i] = '"'; out[end] = '"';
      i = end;
    } else if ((char === "'" || char === "‘") && (i === 0 || /[\s([,:;-]/.test(text[i - 1])) && text[i + 1] && !/\s/.test(text[i + 1])) {
      const word = /^[\p{L}\p{M}]+/u.exec(text.slice(i + 1, i + 24))?.[0] ?? "";
      if (word && isUpper(word[0]) && GLOTTAL_NAMES.has(fold(word))) { out[i] = "ʻ"; continue; }
      const end = close(i, "'’", 400, true);
      if (end < 0) continue;
      for (let k = i + 1; k < end; k += 1) if (out[k] !== "\n") out[k] = " ";
      out[i] = '"'; out[end] = '"';
      i = end;
    }
  }
  return out.join("");
}

const PHRASES = new RegExp(NOT_A_CHILD_PHRASES.map((phrase) => phrase.replace(/\s+/g, "\\s+")).join("|"), "g");

/** Books, songs, shows and set phrases that carry a name ("Jack and the Beanstalk", "mark making"). */
function blankPhrases(text: string): string {
  const flat = foldInPlace(text);
  let out = text;
  for (const match of flat.matchAll(PHRASES)) {
    const at = match.index ?? 0;
    if (isLetter(text[at - 1]) || isLetter(text[at + match[0].length])) continue;
    out = out.slice(0, at) + spaces(match[0].length) + out.slice(at + match[0].length);
  }
  return out;
}

// ---- Words. ----

type Token = {
  kind: "word" | "number" | "line" | "mark";
  text: string;
  /** Folded, without a possessive 's. */
  key: string;
  start: number;
  end: number;
  capital: boolean;
  shout: boolean;
  owns: boolean;
  /** Opens a sentence, a line or a bullet: its capital says nothing. */
  opens: boolean;
  /** Opens a line (after any bullet). */
  opensLine: boolean;
  /** Only spaces between this and the token before. */
  touches: boolean;
};

const WORDS = /[\p{L}\p{M}ʻ](?:[\p{L}\p{M}ʻ]|['’-](?=[\p{L}\p{M}]))*|\d+(?:[.,]\d+)?|\n|[^\s]/gu;

function tokenise(text: string, isName: (key: string) => boolean): Token[] {
  const tokens: Token[] = [];
  const push = (raw: string, start: number) => {
    const previous = tokens[tokens.length - 1];
    const word = isLetter(raw[0]) || raw[0] === "ʻ";
    const owns = word && /['’]s$/i.test(raw);
    const body = owns ? raw.slice(0, -2) : raw;
    const lineOpen = !previous || previous.kind === "line" || (previous.kind === "mark" && /^[-–—*•·]$/.test(previous.text) && previous.opensLine);
    const opens = lineOpen || (previous.kind === "mark" && (/^[.!?:]$/.test(previous.text) || (previous.text === '"' && /^[.!?]$/.test(tokens[tokens.length - 2]?.text ?? ""))));
    const first = raw[0] === "ʻ" ? raw[1] : raw[0];
    tokens.push({
      kind: word ? "word" : raw === "\n" ? "line" : /^\d/.test(raw) ? "number" : "mark",
      text: raw, key: word ? fold(body) : raw, start, end: start + raw.length,
      capital: isUpper(first), shout: body.length > 1 && body === body.toUpperCase() && body !== body.toLowerCase(),
      owns, opens, opensLine: lineOpen, touches: Boolean(previous) && previous.kind !== "line",
    });
  };
  for (const match of text.matchAll(WORDS)) {
    const raw = match[0];
    const at = match.index ?? 0;
    // "Mia-painting at the easel": a name, a dash with no spaces, and what they did.
    const dash = raw.indexOf("-");
    if (dash > 0 && raw.indexOf("-", dash + 1) < 0 && isUpper(raw[0]) && raw[dash + 1] === raw[dash + 1].toLowerCase() && isName(fold(raw.slice(0, dash)))) {
      push(raw.slice(0, dash), at);
      push("-", at + dash);
      push(raw.slice(dash + 1), at + dash + 1);
      continue;
    }
    push(raw, at);
  }
  return tokens;
}

type Verb = "person" | "other" | null;

function verbOf(token: Token | undefined): Verb {
  if (!token || token.kind !== "word" || token.owns) return null;
  const key = token.key.replace(/'/g, "");
  if (PERSON_VERBS.has(key)) return "person";
  if (OTHER_VERBS.has(key)) return "other";
  if (NOT_VERBS.has(key) || token.capital) return null;
  if (key.length >= 5 && /ed$/.test(key)) return "other";
  if (key.length >= 5 && /ing$/.test(key)) return "other";
  return null;
}

/** "Said 'more sand'", "Babbled": a jotted sentence that opens with its verb. Never a name. */
export const isVerbWord = (key: string) => PERSON_VERBS.has(key) || OTHER_VERBS.has(key) || /(ed|ing)$/.test(key);

/** "copy", "paint", "build": the plain form, after "I watched Ari". */
function isPlainVerb(key: string): boolean {
  return PERSON_VERBS.has(`${key}s`) || PERSON_VERBS.has(`${key}es`) || PERSON_VERBS.has(key.replace(/y$/, "ies")) || PERSON_VERBS.has(key);
}

/** "building", "running", "making": what a person is in the middle of doing. */
function isDoing(token: Token | undefined): boolean {
  if (!token || token.kind !== "word" || token.capital || !/^[a-z]{2,}ing$/.test(token.key) || NOT_VERBS.has(token.key)) return false;
  const stem = token.key.slice(0, -3);
  return isPlainVerb(stem) || isPlainVerb(`${stem}e`) || (stem.length > 3 && stem[stem.length - 1] === stem[stem.length - 2] && isPlainVerb(stem.slice(0, -1)));
}

const SAYS = new Set("said says asked asks told shouted shouts yelled yells whispered whispers called replied answered exclaimed laughed giggled cried announced explained".split(" "));
const ARTICLES = new Set("the a an some this that these those no".split(" "));
const BEING = new Set("be being been become becoming became as like called named pretend dressed".split(" "));
const RELATIONS = new Set("sister sisters brother brothers cousin cousins sibling twin".split(" "));
const FRIENDS = new Set("friend friends mate buddy".split(" "));
const JOINERS = new Set(["and", "&", "+", "n"]);
const WHERE = new Set("at in on by outside inside under beside".split(" "));
const DAYS = /^(mon|tue|wed|thu|fri|sat|sun)[a-z]*$/;
/** Same in the past and after "will" or "may", so "Will put the cups away" could be a plan, not a child. */
const SAME_FORM = new Set("put cut let hit shut hurt spread read set".split(" "));
/** Seasons, months, weather, food and birds do these too. */
const SEASONAL = new Set("started starts stopped stops finished finishes arrived arrives turned turns opened opens closed closes dropped drops moved moves lifted passed needed needs kept keeps brought brings gave gives took takes".split(" "));
const NOT_ENOUGH: Record<string, Set<string>> = {
  ...Object.fromEntries("summer autumn winter april june august may dawn eve storm sky river ocean star reef".split(" ").map((name) => [name, SEASONAL])),
  kai: new Set("started starts stopped finished finishes arrived arrives smelled smelt tasted looked looks".split(" ")),
  tui: new Set("sang sings called calls".split(" ")),
  huia: new Set(["sang", "called"]), kea: new Set(["sang", "called"]), ruru: new Set(["sang", "called"]), manu: new Set(["sang", "called"]),
};

type Mention = { key: string; token: number; from: number; to: number; first: string; initial: string; second: string; owns: boolean; opens: boolean; opensLine: boolean; shout: boolean; lower: boolean };
type Case = { first: number; strong: number; weak: number; spoke: number; age: number; middle: number; listed: boolean; mentions: Mention[] };

/** Everyone named in the note who could be a child in the room, in the order they appear (pure). */
export function childrenInNote(note: string, options: { known?: KnownChild[]; adults?: string[] } = {}): NamedChild[] {
  const original = (note ?? "").normalize("NFC");
  if (!original.trim()) return [];
  const known = (options.known ?? []).map((child) => ({ name: child.name.trim().replace(/\s+/g, " "), childId: child.childId ?? null })).filter((child) => child.name);
  const knownFirst = new Set(known.map((child) => fold(spokenName(child.name)).split(" ")[0]));
  const grownUps = new Set((options.adults ?? []).map((name) => fold(spokenName(name))).filter(Boolean));

  const text = blankPhrases(blankDates(withoutSpeech(original)));
  const isName = (key: string) => inNames(FIRST_NAMES, key) || WORD_NAMES.has(key) || knownFirst.has(key);
  const tokens = tokenise(text, isName);
  const allLower = !tokens.some((token) => token.kind === "word" && token.capital && token.key !== "i");

  const at = (index: number) => tokens[index];
  const adjacent = (index: number) => at(index)?.kind === "word" && at(index).touches;

  /** The name starting at this word, or null. */
  const readName = (index: number): Mention | null => {
    const token = at(index);
    if (!token || token.kind !== "word") return null;
    const savedHere = knownFirst.has(token.key);
    // Without a capital, only a child they already have, or a plain first name in a note typed all in lower case.
    if (!token.capital) {
      const plainName = allLower && FIRST_NAMES.has(token.key) && !WORD_NAMES.has(token.key) && token.key.length >= 3 && !COMMON_CAPITALS.has(token.key) && !RISKY_IN_LOWER_CASE.has(token.key);
      const te = /^(te|nga)$/.test(token.key) && savedHere && adjacent(index + 1);
      if (WORD_NAMES.has(token.key) || (!savedHere && !plainName) || (/^(te|nga)$/.test(token.key) && !te)) return null;
    }
    if (token.shout && !isName(token.key)) return null;
    const mention: Mention = {
      key: token.key, token: index, from: index, to: index, first: token.key, initial: "", second: "", owns: token.owns,
      opens: token.opens, opensLine: token.opensLine, shout: token.shout, lower: !token.capital,
    };
    const next = adjacent(index + 1) ? at(index + 1) : undefined;
    if (token.owns || !next) return token.key === "te" || token.key === "nga" ? null : mention;
    if (/^(te|nga)$/.test(token.key)) {
      if (!next.capital && !savedHere) return null;
      return { ...mention, key: `${token.key} ${next.key}`, first: `${token.key} ${next.key}`, to: index + 1, owns: next.owns };
    }
    if (next.capital && !next.owns && next.text.length === 1 && next.text !== "I" && (next.text !== "A" || verbOf(at(index + 2)))) {
      return { ...mention, key: `${token.key} ${next.key}`, initial: next.key, to: index + 1 };
    }
    // "Aroha Te Rangi": a surname.
    if (/^(te|nga)$/.test(next.key) && next.capital && adjacent(index + 2) && at(index + 2).capital && isName(token.key)) return { ...mention, to: index + 2, owns: at(index + 2).owns };
    // "Anna Maria" is one child; in "Mia Thompson" the second word is a surname, which never goes on the page.
    if (next.capital && !next.shout && isName(token.key) && !COMMON_CAPITALS.has(next.key) && !NEVER_NAMES.has(next.key)) {
      const both = inNames(FIRST_NAMES, next.key);
      return { ...mention, key: both ? `${token.key} ${next.key}` : token.key, second: both ? next.key : "", to: index + 1, owns: next.owns };
    }
    return mention;
  };

  const notChildren = new Set<string>();
  /** Seen as a thing ("Amelia Earhart book", "Elsa dress"): out, unless the note goes on to show a child of that name. */
  const things = new Set<string>();
  const skip = new Set<number>();
  const isKnown = (mention: Mention) => knownFirst.has(mention.first.split(" ")[0]) || knownFirst.has(mention.first);
  /** Out for this mention; for a child they do not already have, out for the whole note. */
  const rule = (mention: Mention) => {
    skip.add(mention.token);
    if (!isKnown(mention)) notChildren.add(mention.first);
  };
  const ruleThing = (mention: Mention) => {
    if (!inNames(FIRST_NAMES, mention.first) || WORD_NAMES.has(mention.first) || CHARACTER_NAMES.has(mention.first)) return rule(mention);
    skip.add(mention.token);
    things.add(mention.first);
  };

  // First pass: who is a grown-up, a pet, a character, a place or a room.
  const mentions: Mention[] = [];
  for (let i = 0; i < tokens.length; i += 1) {
    const mention = readName(i);
    if (!mention) continue;
    mentions.push(mention);
    const here = i;
    const before = at(here - 1);
    const beforeKey = before && before.kind === "word" && at(here).touches ? before.key : "";
    const comma = before?.text === "," && !at(here - 2)?.capital ? at(here - 2)?.key ?? "" : "";
    i = mention.to;
    const after = at(mention.to + 1);
    const afterTouches = Boolean(after?.touches);

    const missing = beforeKey === "miss" && !before.capital;
    if ((GROWN_UP_TITLES.has(beforeKey) && !missing) || (comma && WHAT_THEY_ARE.has(comma) && !isKnown(mention))) rule(mention);
    if (ARTICLES.has(beforeKey)) { skip.add(mention.token); if (!isName(mention.first)) notChildren.add(mention.first); }
    if (!mention.owns && after?.kind === "word" && afterTouches && THING_AFTER.has(after.key)) ruleThing(mention);
    if (CHARACTER_NAMES.has(mention.first) && BEING.has(beforeKey) && !verbOf(after)) rule(mention);
    if (CHARACTER_NAMES.has(mention.first) && /^(was|is|were|are|am|played|playing|watched|watching|sang|singing|read|reading)$/.test(beforeKey) && !verbOf(after)) rule(mention);

    // "Sam (reliever)", but not "Zoe (Tui room)" or "Ruby (3)".
    if (after?.text === "(") {
      const inside: Token[] = [];
      for (let j = mention.to + 2; j < tokens.length && inside.length < 7 && at(j).text !== ")"; j += 1) inside.push(at(j));
      const keys = inside.map((token) => token.key);
      if (keys.some((key) => WHAT_THEY_ARE.has(key)) && !keys.some((key) => key === "room") && !inside.some((token) => token.kind === "number")) rule(mention);
    }
    // "Priya, our reliever" and "Snowy the rabbit".
    let j = mention.to + 1;
    const said = at(j)?.text === ",";
    if (said) j += 1;
    if (/^(the|our|my|a|an|her|his|their)$/.test(at(j)?.key ?? "")) {
      const giving = /^(gave|handed|passed|showed|told|offered|brought|lent|threw|taught|asked|gives|hands|passes|shows|tells|offers|got|made|read|sent|fed|let|helped)$/.test(beforeKey);
      const role = [at(j + 1), at(j + 2), at(j + 3)].filter((token) => token?.kind === "word").findIndex((token) => WHAT_THEY_ARE.has((token as Token).key));
      if (role >= 0 && role <= 1 && !giving && (said || at(j).key === "the")) rule(mention);
    } else if (said && WHAT_THEY_ARE.has(at(j)?.key ?? "") && !isKnown(mention)) rule(mention);
    // "Emma from the library", but not "Mia from the Tui room".
    if (after?.key === "from") {
      const k = /^(the|our)$/.test(at(mention.to + 2)?.key ?? "") ? mention.to + 3 : mention.to + 2;
      if ((VISITS_FROM.has(at(k)?.key ?? "") || NEVER_NAMES.has(at(k)?.key ?? "")) && at(k + 1)?.key !== "room") rule(mention);
    }
    // "James is Theo's dad".
    if (/^(is|was)$/.test(after?.key ?? "") && at(mention.to + 2)?.owns && WHAT_THEY_ARE.has(at(mention.to + 3)?.key ?? "")) rule(mention);
    // "Sarah and I", "I and Sarah": somebody the educator worked beside. Silence is safer.
    if ((after?.key === "and" && /^(i|myself|me)$/.test(at(mention.to + 2)?.key ?? "")) || (beforeKey === "and" && /^(i|me)$/.test(at(here - 2)?.key ?? ""))) rule(mention);
  }

  // Second pass: who did or said something.
  const cases = new Map<string, Case>();
  const open = (mention: Mention): Case => {
    const found = cases.get(mention.key) ?? { first: mention.token, strong: 0, weak: 0, spoke: 0, age: 0, middle: 0, listed: false, mentions: [] };
    cases.set(mention.key, found);
    return found;
  };
  const byToken = new Map(mentions.map((mention) => [mention.token, mention]));
  const ruledOut = (mention: Mention) => skip.has(mention.token) || notChildren.has(mention.first) || grownUps.has(mention.first) || NEVER_NAMES.has(mention.first);

  /** Past an age or a bracket: "Isla (2.5yo)", "Jack, 3,", "aged 4". Says whether an age was there. */
  const pastAge = (index: number): { index: number; age: boolean } => {
    if (at(index)?.text === "(") {
      let j = index + 1;
      let age = false;
      while (j < tokens.length && j < index + 12 && at(j).text !== ")") { if (at(j).kind === "number") age = true; j += 1; }
      return at(j)?.text === ")" ? { index: j + 1, age } : { index, age: false };
    }
    const j = at(index)?.text === "," ? index + 1 : index;
    if (/^(aged|age)$/.test(at(j)?.key ?? "") && at(j + 1)?.kind === "number") return { index: at(j + 2)?.text === "," ? j + 3 : j + 2, age: true };
    if (at(j)?.kind === "number" && Number(at(j).text.replace(",", ".")) < 7) {
      let k = j + 1;
      if (/^(yo|yrs|yr|years|year|y|months|mths|mos|mo|m)$/.test(at(k)?.key ?? "")) k += 1;
      if (at(k)?.key === "old") k += 1;
      if (at(k)?.text === ",") return { index: k + 1, age: true };
      return k > j + 1 ? { index: k, age: true } : { index, age: false };
    }
    return { index, age: false };
  };

  const done = new Set<number>();
  for (const head of mentions) {
    if (done.has(head.token)) continue;

    // The whole list: "Mia, Tama and Zoe", "Mia and her friend Tama", "Mia, 4, and Tama, 3,".
    const list: Mention[] = [head];
    let end = head.to + 1;
    let ownClause = false;
    for (;;) {
      const aged = pastAge(end);
      if (aged.age) open(list[list.length - 1]).age += 1;
      let j = aged.index;
      const comma = at(j)?.text === "," || (aged.age && at(j - 1)?.text === ",");
      if (at(j)?.text === ",") j += 1;
      const joined = JOINERS.has(at(j)?.key ?? "");
      if (joined) j += 1;
      if (!comma && !joined) { end = aged.index; break; }
      if (joined && /^(her|his|their)$/.test(at(j)?.key ?? "")) {
        let k = j + 1;
        while (/^(best|good|new|wee|little)$/.test(at(k)?.key ?? "")) k += 1;
        if (FRIENDS.has(at(k)?.key ?? "")) j = at(k + 1)?.text === "," ? k + 2 : k + 1;
      }
      const next = byToken.get(j);
      if (!next || at(j).kind !== "word" || list[list.length - 1].owns) { end = aged.index; break; }
      ownClause = comma && joined && list.length === 1;
      list.push(next);
      done.add(next.token);
      end = next.to + 1;
    }

    // Where the list stands: the ones doing it, or the ones it is done to.
    const before = at(head.token - 1);
    const beforeKey = before?.kind === "word" && at(head.token).touches ? before.key : "";
    const seen = SEEING_VERBS.has(beforeKey);
    const doneTo = Boolean(beforeKey) && !CLAUSE_WORDS.has(beforeKey) && !seen
      && (PREPOSITIONS.has(beforeKey) || ARTICLES.has(beforeKey) || BEING.has(beforeKey) || RELATIONS.has(beforeKey) || verbOf(before) !== null || (isPlainVerb(beforeKey) && !before.capital));
    const speechBefore = SAYS.has(beforeKey) && at(head.token - 2)?.text === '"';

    // What comes straight after them.
    const last = list[list.length - 1];
    let j = end;
    for (let hops = 0; hops < 3 && at(j)?.kind === "word" && !at(j).capital && (BETWEEN.has(at(j).key) || (/ly$/.test(at(j).key) && at(j).key.length > 4)); hops += 1) j += 1;
    const next = at(j);
    let proof: "person" | "other" | "spoke" | null = null;
    let verbKey = "";
    if (last.owns) {
      const doing = next && next.kind === "word" && (/^(been|got|gone|not|very|so)$/.test(next.key) || (/ing$/.test(next.key) && /^(a|an|the|with|on|in|at|up|her|his|some)$/.test(at(j + 1)?.key ?? "")));
      proof = doing ? "other" : null;
    } else if (next?.text === '"' && next.touches) {
      proof = "spoke";
    } else {
      const verb = verbOf(next);
      verbKey = next?.key.replace(/'/g, "") ?? "";
      if (verb && !(next as Token).opens) {
        let k = j + 1;
        while (at(k)?.kind === "word" && (BETWEEN.has(at(k).key) || at(k).key === "been")) k += 1;
        proof = SAYS.has(verbKey) ? "spoke" : /^(is|was|are|were|has|kept|keeps)$/.test(verbKey) && isDoing(at(k)) ? "person" : verb;
      }
      else if (seen && next?.kind === "word" && isPlainVerb(next.key)) proof = "other";
    }
    // `Theo: "my turn"`, wherever it sits in the line.
    if (!proof && list.length === 1 && at(end)?.text === ":" && at(end + 1)?.text === '"') proof = "spoke";
    // "Priya covered the afternoon shift".
    if (WORK_VERBS.has(verbKey)) { list.forEach(rule); proof = null; }
    // "Rosie and Jim came to visit from the farm", "Pat came to fix the dryer".
    if (/^(visited|visits|visiting)$/.test(verbKey) || (/^(came|come|comes|coming|popped|here)$/.test(verbKey) && [1, 2, 3].some((hop) => /^(visit|fix|install|deliver|inspect)$/.test(at(j + hop)?.key ?? "")))) {
      list.forEach(rule);
      proof = null;
    }
    if (doneTo && !speechBefore && !(ownClause && proof)) proof = null;
    if (speechBefore) proof = "spoke";

    // "Mia: puzzles", "Mia - blocks", or the name on a line of its own with the notes under it.
    let heading = false;
    if (!proof && !last.owns && (head.opensLine || (head.opens && list.length === 1))) {
      const mark = at(end);
      const nothing = (token: Token | undefined) => !token || token.kind === "line";
      if (mark && /^[:–—-]$/.test(mark.text) && !nothing(at(end + 1))) heading = !NOT_HERE.has(at(end + 1).key) && !byToken.has(end + 1);
      else if (head.opensLine && list.length === 1) {
        const own = nothing(mark) || (/^[:–—-]$/.test(mark?.text ?? "") && nothing(at(end + 1)));
        if (own && mark) {
          let k = end;
          while (at(k) && (at(k).kind === "line" || /^[:–—*•-]$/.test(at(k).text))) k += 1;
          heading = Boolean(at(k)) && !byToken.has(k) && !NOT_HERE.has(at(k).key);
        } else if (mark?.kind === "word" && !mark.capital && !NOT_HERE.has(mark.key) && !THING_AFTER.has(mark.key) && !GROWN_UP_TITLES.has(mark.key) && !PREPOSITIONS.has(mark.key) && !JOINERS.has(mark.key) && FIRST_NAMES.has(head.first) && !WORD_NAMES.has(head.first)) {
          // "Mia sandpit, filled the big bucket": a jotted line with no verb straight after the name.
          let words = 0;
          for (let k = end; at(k) && at(k).kind !== "line"; k += 1) if (at(k).kind === "word") words += 1;
          heading = words >= 3;
        }
      }
    }

    // "Mia at the water trough. Filled the big bucket." and "Tama, sandpit, dug a river": the way notes
    // are really jotted, with the verb a comma or a full stop later and no "she" in front of it.
    if (!proof && !heading && head.opens && !last.owns && list.every((mention) => (inNames(FIRST_NAMES, mention.first) || isKnown(mention)) && !WORD_NAMES.has(mention.first))) {
      const after = at(end);
      const place = after?.kind === "word" && WHERE.has(after.key) && !DAYS.test(at(end + 1)?.key ?? "") && !NOT_HERE.has(at(end + 1)?.key ?? "");
      let doing = false;
      for (let k = end; at(k) && at(k).kind !== "line" && !byToken.has(k) && k < end + 40; k += 1) {
        const breaks = at(k - 1)?.text === "," || at(k).opens;
        if (breaks && at(k).kind === "word" && (PERSON_VERBS.has(at(k).key) || OTHER_VERBS.has(at(k).key)) && !/^(is|was|are|were)$/.test(at(k).key)) { doing = true; break; }
      }
      if (place) proof = "other";
      if (doing && after && !(after.kind === "word" && (GROWN_UP_TITLES.has(after.key) || NOT_HERE.has(after.key)))) proof = "person";
    }

    const mixed = list.some((mention) => ruledOut(mention) || GROWN_UP_TITLES.has(mention.first));
    const anyListed = list.some((mention) => isName(mention.first.split(" ")[0]) && !COMMON_CAPITALS.has(mention.first));
    for (const [index, mention] of list.entries()) {
      const found = open(mention);
      found.mentions.push(mention);
      found.first = Math.min(found.first, mention.token);
      if (!mention.opens || index > 0) found.middle += mention.lower ? 0 : 1;
      if (list.length > 1 && anyListed) found.listed = true;
      if (ruledOut(mention) || (mixed && list.length > 1)) continue;
      if (ownClause && doneTo && index < list.length - 1) continue;
      if (heading) { if (isName(mention.first) || /^(te|nga) /.test(mention.first) || isKnown(mention)) found.strong += 1; continue; }
      if (!proof) continue;
      const hard = WORD_NAMES.has(mention.first);
      const mild = hard && ((/^(will|may)$/.test(mention.first) && index === list.length - 1 && SAME_FORM.has(verbKey)) || NOT_ENOUGH[mention.first]?.has(verbKey));
      if (proof === "spoke") found.spoke += 1;
      if ((proof === "person" || proof === "spoke") && !mild) found.strong += 1;
      else if (!mild || (mention.first === "will" && /^(was|had|is|has|did|didnt|got|went|came)$/.test(verbKey))) found.weak += 1;
      // "Will was first up the ladder" cannot be the verb "will".
      if (mention.first === "will" && /^(was|had|is|has|did|didnt|got|went|came)$/.test(verbKey)) found.strong += 1;
    }
  }

  // Bring together the ways one child was written.
  const initials = new Map<string, Set<string>>();
  for (const key of cases.keys()) {
    const mention = cases.get(key)?.mentions[0];
    if (mention?.initial) initials.set(mention.first, (initials.get(mention.first) ?? new Set()).add(mention.initial));
  }
  const fold1 = (into: Case, from: Case) => {
    into.first = Math.min(into.first, from.first);
    into.strong += from.strong; into.weak += from.weak; into.spoke += from.spoke; into.age += from.age; into.middle += from.middle;
    into.listed ||= from.listed;
    into.mentions = [...into.mentions, ...from.mentions];
  };
  for (const [key, found] of [...cases.entries()]) {
    const mention = found.mentions[0];
    if (!mention) { cases.delete(key); continue; }
    const same = initials.get(mention.first);
    if (!mention.initial && !mention.second && same) {
      // "Mia" beside "Mia T": the same child when there is only one of them, nobody in particular when there are two.
      if (same.size === 1) fold1(cases.get(`${mention.first} ${[...same][0]}`) as Case, found);
      cases.delete(key);
    } else if (mention.second && cases.has(mention.first) && cases.get(mention.first) !== found) {
      // "Ava Grace" once and "Ava" the rest of the time: Ava.
      fold1(cases.get(mention.first) as Case, found);
      cases.delete(key);
    }
  }

  const spelling = (mention: Mention): string => {
    const raw = original.slice(at(mention.from).start, at(mention.second || mention.initial || mention.key.includes(" ") ? mention.to : mention.from).end);
    return raw.replace(/['’]s$/i, "").replace(/\s+/g, " ").trim();
  };

  const found: NamedChild[] = [];
  for (const entry of cases.values()) {
    const mention = entry.mentions.find((one) => !skip.has(one.token)) ?? entry.mentions[0];
    const first = mention.first;
    const written = spelling(mention);
    const proof = entry.strong + entry.weak;
    const hard = WORD_NAMES.has(first);
    const enough = hard ? entry.strong > 0 || entry.age > 0 || (entry.middle > 0 && entry.weak > 0) : proof > 0 || entry.age > 0;

    // A child they already have: by first name when only one has it, by initial when two share it.
    const matches = known.filter((child) => sameName(child.name, written) || (sameName(spokenName(child.name), first) && !mention.second));
    const exact = matches.filter((child) => sameName(child.name, written));
    const byInitial = mention.initial ? matches.filter((child) => fold(child.name.split(" ").slice(1).join(" ")).startsWith(mention.initial)) : [];
    if (matches.length > 0 && !(grownUps.has(first) && exact.length === 0 && matches.length === 0)) {
      const usable = entry.mentions.some((one) => !skip.has(one.token));
      if (!usable || (hard && !enough && entry.middle === 0)) continue;
      const child = byInitial.length === 1 ? byInitial[0] : mention.initial ? null : exact.length === 1 ? exact[0] : matches.length === 1 ? matches[0] : null;
      const shown = mention.initial ? titleCase(written) : child ? (sameName(child.name, written) ? child.name : spokenName(child.name)) : mention.lower || mention.shout ? titleCase(written) : written;
      found.push({ name: shown, written, childId: child?.childId ?? null, known: true, did: enough, at: at(mention.token).start });
      continue;
    }

    if (notChildren.has(first) || grownUps.has(first) || NEVER_NAMES.has(first)) continue;
    if (things.has(first) && entry.strong === 0) continue;
    if (GROWN_UP_NAMES.has(first) && entry.age === 0) continue;
    const te = /^(te|nga) /.test(first);
    const listed = inNames(FIRST_NAMES, first) || te;
    if (!listed && !hard && (COMMON_CAPITALS.has(first) || isVerbWord(first))) continue;
    const convinced = listed || hard
      ? enough && !(COMMON_CAPITALS.has(first) && !hard && entry.strong === 0)
      : entry.age > 0 || entry.spoke > 0 || entry.strong >= 2 || (entry.strong > 0 && (entry.middle > 0 || entry.listed));
    if (!convinced) continue;
    found.push({ name: mention.lower || mention.shout ? titleCase(written) : written, written, childId: null, known: false, did: true, at: at(mention.token).start });
  }

  return found.sort((a, b) => a.at - b.at).slice(0, ROOM_MAX_CHILDREN);
}
