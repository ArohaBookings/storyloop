import { answer } from "@/lib/app/answers";
import { readChildren } from "@/lib/app/children";
import type { AppPerson } from "@/lib/app/guard";
import { asList, asRecord } from "@/lib/app/reading";
import { fold, onlyChildNamed, sameName, spokenName } from "@/lib/child-names";
import { looksNonLatin } from "@/lib/note-language";
import { hasMissedMark, nameChecks } from "@/lib/room-mode";
import { ROOM_MAX_CHARS } from "@/lib/room-sort";
import { offerLine } from "@/lib/room-words";
import { getStoryClarification, MIN_STORY_OBSERVATION_CHARACTERS } from "@/lib/story-clarification";
import { inferPrimaryChildName } from "@/lib/story-context";
import { childrenInNote, didSomething, looksLikeAName } from "@/lib/whole-room";

/** The writer reads this much of a note and no more (lib/ai/generate.ts), so past it the app says so. */
export const STORY_READS = 3000;

/**
 * A name in the note that is nearly one of their children's: typed in a hurry,
 * or misheard. By the rule of the website's room page (lib/room-mode.ts), and
 * only for a word that could be a name: "Made a tower" is not Maia. It is
 * asked about and never put right here. Pure.
 */
function nearlyNamed(note: string, children: string[], adults: string[]): Array<{ heard: string; name: string }> {
  const names = children.map(spokenName).filter((name) => name && !name.includes(" "));
  if (!names.length) return [];
  const known = new Set([...names, ...adults.map(spokenName)].map(fold));
  const words = new Set((note.match(/\p{Lu}[\p{L}\p{M}'’-]*/gu) ?? []).map((word) => word.replace(/['’]s$/i, "")));
  return [...words].filter((word) => !known.has(fold(word)) && looksLikeAName(word)).flatMap((word) => {
    const [near] = nameChecks(word, names.filter((name) => name[0].toLowerCase() === word[0].toLowerCase())).suggestions;
    return near ? [{ heard: near.heard, name: near.suggest }] : [];
  });
}

/**
 * What is in this note (29 December 2026): the child it is about, whether it is
 * really a whole room, and the question the writer would ask, all before
 * anyone waits for a story. No model is asked and nothing is kept. Works
 * before there is an account, with nobody's saved children to look for.
 */
export async function readNote(person: AppPerson | null, body: unknown): Promise<Response> {
  const sent = asRecord(body);
  const whole = typeof sent.note === "string" ? sent.note.trim() : "";
  const note = whole.slice(0, ROOM_MAX_CHARS);
  const adults = [person?.profile.full_name ?? "", ...asList(sent.adults).slice(0, 12).map((name) => name.slice(0, 80))].filter(Boolean);
  const known = person && note ? (await readChildren(person)).known : [];
  const children = childrenInNote(note, { known, adults });
  const did = didSomething(children);
  // Whoever did something comes first: asked the other way round, "Kai stacked the blocks. Zoe watched." is about Zoe.
  // Both of these look at what the writer will read. Past that they only get slower, and anybody can call this.
  const read = note.slice(0, STORY_READS);
  const guess = did.length ? "" : inferPrimaryChildName(read);
  const guessed = guess && !adults.some((adult) => sameName(spokenName(adult), spokenName(guess))) ? { name: guess, childId: null } : null;
  const chip = did[0] ?? (guessed && (onlyChildNamed(known, guessed.name) ?? guessed));
  const asks = note.length >= MIN_STORY_OBSERVATION_CHARACTERS ? getStoryClarification({ observations: read, childName: chip?.name }) : null;
  return answer({
    childName: chip?.name ?? null,
    childId: chip?.childId ?? null,
    children: children.map(({ name, childId, known: saved, did: active }) => ({ name, childId, known: saved, did: active })),
    wholeRoom: did.length >= 2,
    offer: did.length >= 2 ? offerLine(did.map((child) => child.name)) : null,
    didYouMean: nearlyNamed(note, known.map((child) => child.name), adults),
    question: asks?.needsClarification ? { kind: asks.kind, reason: asks.reason, questions: asks.questions } : null,
    unclear: note.match(/\[unclear\]/gi)?.length ?? 0,
    missed: hasMissedMark(note),
    notEnglish: looksNonLatin(note),
    characters: whole.length,
    words: whole ? whole.split(/\s+/).length : 0,
    tooLong: whole.length > STORY_READS,
  });
}
