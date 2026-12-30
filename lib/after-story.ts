import type { RegularFacts } from "@/lib/regular-free";

/**
 * What may stand under a finished story besides the cards that were there
 * already (23 December 2026, lane F): the regular free educator's line, the
 * writing-day offer and a milestone. The server says which are due
 * (app/api/after-story); lib/one-prompt.ts says which one, if any, may show.
 */
export type AfterStoryAnswer = {
  regular: (RegularFacts & { again: string }) | null;
  /** This account has used this month's free stories (lib/regular-free.ts rememberLimitHere). */
  atFreeLimit: boolean;
  /** An ordinary free account: the line for a second account on one browser may be asked of it. */
  ordinaryFree: boolean;
  offerWritingDay: boolean;
  thanks: { mark: number; line: string } | null;
};

export const NOTHING_AFTER: AfterStoryAnswer = { regular: null, atFreeLimit: false, ordinaryFree: false, offerWritingDay: false, thanks: null };
/** Closed once, the offer of a writing day does not come back under a story for two months. The dashboard always has it. */
export const WAVED_FOR_DAYS = 60;
