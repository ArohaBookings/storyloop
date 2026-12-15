/**
 * Words educators wrote to StoryLoop themselves, shown on the site without a
 * name (Leo, 16 Dec 2026: "don't add their name... don't dox them, but just say
 * ... educator ... and then their words").
 *
 * Rules for every entry:
 * - Only words a real educator sent us, copied exactly. The product's name may
 *   be written as "StoryLoop"; nothing else is changed. Never a made-up line.
 * - No name, no centre, no child, no town: the role says who, nothing more.
 * - No star rating. Nobody gave one with these words, and showing stars a person
 *   never gave reads as a rating they did not make (NZ Fair Trading Act and the
 *   Australian Consumer Law treat that as a misleading review). Ratings people do
 *   give in the app are published through admin and shown, with their stars, by
 *   components/landing/ReviewProof.tsx.
 * - `received` and `source` are for our own audit; they are never shown.
 */
export type EducatorQuote = {
  id: string;
  words: string;
  role: string;
  received: string;
  source: string;
};

export const EDUCATOR_QUOTES: readonly EducatorQuote[] = [
  {
    id: "2026-11-10-email",
    words: "I love StoryLoop.",
    role: "Early childhood educator",
    received: "2026-11-10",
    source: "a paying educator's email reply to StoryLoop (she wrote the name as \"story loop\")",
  },
];

/** What a quote shows under it: the role only, never a name. */
export const QUOTE_ROLE_DEFAULT = "Early childhood educator";
