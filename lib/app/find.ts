import { APOSTROPHES } from "@/lib/child-names";

/**
 * Finding a word the way an educator types it: "Maia" finds Māia, "whanau"
 * finds whānau, in capitals or not. The database cannot do that, so it is done
 * here. Each letter remembers where it came from, so the words around the
 * place can be shown exactly as they were written. Pure.
 */
function flat(text: string): { letters: string; from: number[] } {
  let letters = "";
  const from: number[] = [];
  let at = 0;
  for (const written of text) {
    for (const letter of written.normalize("NFD").replace(/\p{M}/gu, "").replace(APOSTROPHES, "'").replace(/\s/g, " ").toLowerCase()) { letters += letter; from.push(at); }
    at += written.length;
  }
  return { letters, from };
}

export const wordToFind = (typed: string) => flat(typed.replace(/\s+/g, " ").trim().slice(0, 60)).letters;

const BEFORE = 40;
const SHOWN = 100;

/** The words around the first place it is found, or null. `word` comes from wordToFind(). */
export function foundIn(text: string | null | undefined, word: string): string | null {
  const whole = (text ?? "").replace(/\s+/g, " ").trim();
  const { letters, from } = flat(whole);
  const at = letters.indexOf(word);
  if (at < 0) return null;
  const start = from[at];
  const end = (from[at + word.length] ?? whole.length);
  let first = Math.max(0, start - BEFORE);
  if (first > 0) { const space = whole.indexOf(" ", first); if (space >= 0 && space < start) first = space + 1; }
  let last = Math.min(whole.length, Math.max(end, first + SHOWN));
  if (last < whole.length) { const space = whole.lastIndexOf(" ", last); if (space >= end) last = space; }
  return `${first > 0 ? "…" : ""}${whole.slice(first, last).trim()}${last < whole.length ? "…" : ""}`;
}
