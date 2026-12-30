import type OpenAI from "openai";
import { FIRST_NAMES, WORD_NAMES } from "@/lib/whole-room-words";

/**
 * A voice note, turned into words. The one place that names the voice model,
 * and the one place that tidies what it writes (29 December 2026; Leo: "it
 * needs to work perfectly, exactly the same, if not way better").
 *
 * OpenAI switches off gpt-4o-mini-transcribe on 26 February 2027. The new
 * model hears te reo Māori better. Left alone it did three things worse on our
 * made-up recordings: it wrote some names with a small letter, it heard some
 * Māori names as two words, and it never put a child's words in quote marks,
 * which the old one did about one time in five. tidyHeard mends those here, on
 * our own server, from what the model itself wrote. It never adds, drops or
 * swaps a word: only quote marks, capitals, gaps, macrons in names the
 * educator gave us, and an EYLF outcome's number can change.
 *
 * A list of te reo words can be sent with the sound. We do not: with one, the
 * model wrote "whānau, tamariki, kaiako" for a playground with nobody close by.
 */
export const VOICE_MODEL = "gpt-transcribe";
/** Asked only when the new one stays down. After 26 February 2027 it is gone, and the first reason stands. */
export const VOICE_MODEL_BEFORE = "gpt-4o-mini-transcribe";

export type Heard = { text: string; logprobs?: unknown };

/** The new model, the new model again after a hiccup, then the old one while it lasts. */
const TRIES = [VOICE_MODEL, VOICE_MODEL, VOICE_MODEL_BEFORE];
/**
 * The OpenAI library's own retry sends the recording a second time after it has
 * been used up: nothing arrives, and the educator watches a spinner for up to
 * ten minutes. So it gets one go at a time, and we try again with the whole file.
 */
const ONE_GO = { maxRetries: 0, timeout: 90_000 };
const PAUSE_MS = 300;

const statusOf = (error: unknown) => (error as { status?: number } | null)?.status;
/** About the recording itself: no model could read it. */
const isTheFile = (error: unknown) => [400, 413, 415].includes(statusOf(error) ?? 0);
/** Busy, broken for a moment, or a dropped line. Not a slow answer, and not a model we may not use. */
const isAHiccup = (error: unknown) => {
  const status = statusOf(error);
  return status === undefined ? !/time(?:d)? ?out/i.test(`${(error as Error)?.name} ${(error as Error)?.message}`) : status === 429 || status >= 500;
};

export async function hear(openai: Pick<OpenAI, "audio">, ask: { file: File; prompt: string; howSure?: boolean }): Promise<Heard> {
  let first: unknown;
  let last: unknown;
  for (const model of TRIES) {
    if (last !== undefined) {
      if (model === VOICE_MODEL && !isAHiccup(last)) continue;
      await new Promise((resolve) => setTimeout(resolve, PAUSE_MS));
    }
    try {
      const heard = await openai.audio.transcriptions.create({
        file: ask.file,
        model,
        prompt: ask.prompt,
        ...(ask.howSure ? { response_format: "json" as const, include: ["logprobs" as const] } : {}),
      }, ONE_GO);
      return { text: heard.text ?? "", logprobs: heard.logprobs };
    } catch (error) {
      first ??= error;
      last = error;
      if (isTheFile(error)) break;
      console.error(`Voice model ${model} failed:`, error instanceof Error ? error.message : error);
    }
  }
  throw first;
}

/** What the model wrote, tidied. `names`: the children's names as the educator typed them, when she has. Pure. */
export function tidyHeard(heard: string, names: string[] = []): string {
  let text = heard.normalize("NFC").replace(/[‘’]/g, "'").replace(/[“”]/g, '"');
  for (const step of [joinSplitNames, capitalTitles, sameNameEveryTime]) text = step(text);
  text = herSpelling(text, names);
  text = text.replace(/\b(outcome) (one|two|three|four|five)\b/gi, (_, outcome: string, number: string) => `${outcome} ${["one", "two", "three", "four", "five"].indexOf(number.toLowerCase()) + 1}`);
  return quoteSpeech(text);
}

// ------------------------------------------------------------------- names

/** The same letters with no macrons or capitals, one for one, so a place in it is a place in the text. */
const plain = (text: string) => [...text].map((char) => { const base = char.normalize("NFD")[0].toLowerCase(); return base.length === char.length ? base : char; }).join("");
const capital = (word: string) => word.charAt(0).toUpperCase() + word.slice(1);
const small = (word: string) => /^\p{Ll}/u.test(word);
/** Spelled with the letters te reo Māori has: "nikau" and "aroha", never "violet" or "will". */
const isMaori = (key: string) => /^(?:ng|wh|[aeiouhkmnprtw])+$/.test(key);
const isPlainName = (key: string) => FIRST_NAMES.has(key) && !WORD_NAMES.has(key);
/** "The nikau" is a tree, "a hunter" is in a book, and "Aria's aria" is a song. */
const AFTER_A_THING_WORD = /(?:(?:^|[^\p{L}\p{M}])(?:the|a|an|some|this|that|these|those|my|your|his|her|our|their|of)|'s)\s+$/iu;
const WORD = /[\p{L}\p{M}]+/gu;

/** Māori names the model writes as two words. Not here: names that are really two for some children (Mei Hui, Mere Ana, Mary Anne). */
const ONE_NAME = new RegExp(
  `(?<![\\p{L}\\p{M}'-])(${[
    "ana hera", "aniwa niwa", "hine kura", "hine mihi", "hine moana", "hine rangi", "hine raukura", "hui rangi", "kahu kura", "kahu rangi", "kai rangi",
    "mahina rangi", "mere tiana", "mihi rangi", "moe rangi", "pare huia", "pare kura", "rangi huia", "rangi maria", "rangi marie", "whetu marama",
  ].join("|")})(?![\\p{L}\\p{M}'-])`,
  "gu",
);

function joinSplitNames(text: string) {
  let out = "";
  let from = 0;
  for (const match of plain(text).matchAll(ONE_NAME)) {
    const [first, second] = text.slice(match.index, match.index + match[0].length).split(" ");
    out += text.slice(from, match.index) + capital(first) + second.charAt(0).toLowerCase() + second.slice(1);
    from = match.index + match[0].length;
  }
  return out + text.slice(from);
}

function capitalTitles(text: string) {
  return text.replace(/(?<![\p{L}\p{M}])(whaea|matua) ([\p{L}\p{M}]+)/giu, (whole, title: string, name: string) => {
    const key = plain(name);
    if (small(name) && !(FIRST_NAMES.has(key) && isMaori(key))) return whole;
    return `${capital(title)} ${capital(name)}`;
  });
}

/**
 * A Māori name with its capital in one place has it in every place, unless the
 * word is being used as a word. Every sentence starts with a capital, so a
 * short word there ("Rua tamariki came") says nothing about being a name.
 */
function sameNameEveryTime(text: string) {
  const people = new Set([...text.matchAll(WORD)]
    .filter(([word], at, all) => !small(word) && (word.length >= 5 || (at > 0 && /[^.!?\n"]\s$/.test(text.slice(0, all[at].index)))))
    .map(([word]) => plain(word)).filter((key) => isPlainName(key) && isMaori(key)));
  if (!people.size) return text;
  return text.replace(WORD, (word, at: number) => (small(word) && people.has(plain(word)) && !AFTER_A_THING_WORD.test(text.slice(0, at)) ? capital(word) : word));
}

const lettersOnly = (text: string) => plain(text).replace(/[^\p{L}]/gu, "");

/** The spelling she typed, wherever the letters are the same and only the gaps, capitals or macrons differ. */
function herSpelling(text: string, names: string[]) {
  let out = text;
  for (const raw of names) {
    const name = raw.trim().normalize("NFC");
    const key = lettersOnly(name);
    if (key.length < 2) continue;
    const pattern = new RegExp(`(?<![\\p{L}\\p{M}'-])${[...key].join("[ '-]?")}(?![\\p{L}\\p{M}'-])`, "gu");
    let done = "";
    let from = 0;
    for (const match of plain(out).matchAll(pattern)) {
      const heard = out.slice(match.index, match.index + match[0].length);
      const pieces = heard.split(/[ -]/);
      // "in a" is not Ina: two pieces have to look like a name, and be long enough to be sure of.
      const sure = pieces.length > 1 && !/[ -]/.test(name) ? key.length >= 6 && pieces.every((piece) => !small(piece)) : pieces.some((piece) => !small(piece)) || (!WORD_NAMES.has(key) && !AFTER_A_THING_WORD.test(out.slice(0, match.index)));
      done += out.slice(from, match.index) + (sure ? name : heard);
      from = match.index + match[0].length;
    }
    out = done + out.slice(from);
  }
  return out;
}

// ------------------------------------------------------------------ speech

/** The model marks speech with a comma and a capital: "She said, It goes faster when I lift it up." */
const SPEECH = /(?<![\p{L}\p{M}'])(?:said|says|goes|asks|yelled|shouted|called out|whispered|replied|answered|announced|(?:was|were|is|'s|'m|'re) like|(?:told|asked) (?:me|us|him|her|them|everyone|\p{Lu}[\p{L}\p{M}'-]*)|asked), (?=\p{Lu})/gu;
/** "As I said,", "that said,", "what she said,", "off he goes,". */
const NOT_SPEECH = /(?:^(?:(?:and|but|so) )?(?:as|like)\b.*|\b(?:that|having|being)|\b(?:what|how|whatever|everything|all)\b.*|\b(?:there|here|off|away|out|up|down|round|around) (?:he|she|it|they)) ?$/i;
const FIRST_A_WHEN = /^(?:(?:and|but|so) )?(?:when|after|once|if|because|before|while|until|as soon as)\b/i;
/** Where the words stop and the telling starts again. */
const STORY_AGAIN = /, (?=(?:and|but|so|then|while|when|as|because|before|after|until|which|who|to (?:the|her|his|him|them|me|us|everyone))\b)/;
/** "When I said, Time to pack up, he ran": the telling starts again with who did what. */
const WHO_DID = /, (?=(?:he|she|they|we|I|it|everyone|everybody|the|all)\b)/;

function quoteSpeech(text: string) {
  let out = "";
  let from = 0;
  for (const match of text.matchAll(SPEECH)) {
    const start = match.index + match[0].length;
    if (match.index < from) continue;
    const clause = text.slice(0, match.index).split(/[.!?;:,"\n]| (?:and|but|so|then) /).pop()?.trimStart() ?? "";
    if (NOT_SPEECH.test(clause)) continue;
    const rest = text.slice(start);
    // "I told Tama, Mia and Zoe to wait" is a list of children.
    if (/^(?:told|asked) /.test(match[0]) && FIRST_NAMES.has(plain(rest.match(WORD)?.[0] ?? ""))) continue;
    const sentence = rest.search(/[.!?](?=\s|$)|\n|$/);
    // "When Mia asked, Tama gave her a turn": nobody has spoken unless it is a question.
    if (/^ask/.test(match[0]) && rest.charAt(sentence) !== "?") continue;
    const when = FIRST_A_WHEN.test(clause);
    const comma = rest.search(when ? WHO_DID : STORY_AGAIN);
    if (when && (comma < 0 || comma > sentence || !/^(?:said|says)\b|like, $/.test(match[0]))) continue;
    const end = comma >= 0 && comma < sentence ? comma + 1 : sentence + (/[.!?]/.test(rest.charAt(sentence)) ? 1 : 0);
    const words = rest.slice(0, end);
    if (!words.trim() || words.length > 160 || words.includes('"')) continue;
    out += `${text.slice(from, start)}"${words}"`;
    from = start + end;
  }
  return out + text.slice(from);
}
