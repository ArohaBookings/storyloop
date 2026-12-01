import { HERO_FILMS, type FilmVariant } from "@/lib/home-film";
import { CENTRE_LONG_TRIAL_CUTOFF } from "@/lib/centre-offer";

/**
 * Films below the first screen (3 Dec 2026, F14; Leo: "really smart where
 * they are placed", "value within 10 seconds before asking for effort").
 *
 * The first screen of every page already carries a static proof, so a film
 * never sits there: it waits one step down, where the reader has shown
 * interest, as a still with a play button (components/marketing/GuideFilm).
 * Nothing is fetched until it is tapped, or until it is half on screen on a
 * computer; a phone gets the small file; a reader who asked for less motion
 * gets the still.
 *
 * Every film is drawn by scripts/film from the same constants the product
 * shows, so a film cannot claim what the product did not write. One film per
 * page at most: pageFilm() names the one film a page may show, and each slot
 * renders only when its film is that one.
 */
export type GuideFilmCode = "note" | "sample" | "walkthrough";
/**
 * A film's country or curriculum file: nz (Te Whāriki), au (EYLF), and for the
 * statement film also vic (VEYLDF) and qld (QKLG), so a reader sees the headings
 * her own drafter shows. Events record vic and qld as "au" (FILM events take nz or au).
 */
export type GuideFilmVariant = FilmVariant | "vic" | "qld";
/** lib/analytics/events.ts FILM_SURFACES, less "home" (the home page has its own films). */
export type GuideFilmSurface = "guide" | "statement" | "centre";

export type GuideFilm = {
  code: GuideFilmCode;
  /** public/film/<prefix>-<variant>[-small].mp4 and -poster.jpg, as scripts/film/render.mjs writes them. */
  prefix: string;
  seconds: number;
  /** Short loops play round by themselves once started; the walkthrough plays once, with controls. */
  loop: boolean;
  /** The files rendered for it (scripts/film/render.mjs writes one set per variant). */
  variants: readonly GuideFilmVariant[];
  /**
   * The film says something that stops being true on this date: hidden from then on
   * until it is rendered again. The walkthrough's end card says "Free until 31 January",
   * the centre offer for a centre that starts in 2026 (lib/centre-offer.ts).
   */
  until?: Date;
  /** The line under the frame. */
  caption: string;
  /** Read out by screen readers: the whole film in a sentence or two. */
  description: string;
};

const NOTE = HERO_FILMS[0];

export const GUIDE_FILMS: Record<GuideFilmCode, GuideFilm> = {
  note: {
    code: "note",
    prefix: NOTE.prefix,
    seconds: NOTE.seconds,
    loop: true,
    variants: ["nz", "au"],
    caption: "20 seconds, no sound: a quick note becomes a learning story.",
    description: NOTE.description,
  },
  sample: {
    code: "sample",
    prefix: "storyloop-sample",
    seconds: 12,
    loop: true,
    variants: ["nz", "au", "vic", "qld"],
    caption: "12 seconds, no sound: the sample notes, then the finished draft.",
    description:
      "A 12 second film with no sound. Under the sample notes for a child we made up, an educator taps See a finished draft, no typing. The draft StoryLoop wrote from those notes appears outcome by outcome, all five, before she types anything.",
  },
  walkthrough: {
    code: "walkthrough",
    prefix: "storyloop-walkthrough",
    seconds: 50,
    loop: false,
    variants: ["nz", "au"],
    // Rendered on 2 Dec 2026 with "Free until 31 January". Render again on or after 1 January 2027 and drop this.
    until: CENTRE_LONG_TRIAL_CUTOFF,
    caption: "50 seconds, no sound: a made-up centre, as its leader sees it.",
    description:
      "A 50 second film with no sound, of a made-up centre. This month's stories by room; the one child with no story this month, by name; and one educator's story checked line by line, each sentence numbered with the line of her note it came from, and a sentence not in the note marked. It ends on starting your centre free, with no card.",
  },
};

export function guideFilmFile(code: GuideFilmCode, variant: GuideFilmVariant, small: boolean) {
  return `/film/${GUIDE_FILMS[code].prefix}-${variant}${small ? "-small" : ""}.mp4`;
}

export function guideFilmPoster(code: GuideFilmCode, variant: GuideFilmVariant) {
  return `/film/${GUIDE_FILMS[code].prefix}-${variant}-poster.jpg`;
}

/** The statement film's file for a drafter's curriculum (TRANSITION_DEMOS framework). Pure. */
export function sampleFilmVariant(framework: string): GuideFilmVariant {
  return framework === "TW" ? "nz" : framework === "VEYLDF" ? "vic" : framework === "QKLG" ? "qld" : "au";
}

/** The variant an event records: nz or au (lib/analytics/events.ts film_play). Pure. */
export function eventVariant(variant: GuideFilmVariant): FilmVariant {
  return variant === "nz" ? "nz" : "au";
}

/** False once the film says something no longer true (GuideFilm.until). Pure. */
export function filmCurrent(code: GuideFilmCode, now: Date = new Date()): boolean {
  const until = GUIDE_FILMS[code].until;
  return !until || now.getTime() < until.getTime();
}

/**
 * The statement guides whose drafter opens a transition statement
 * (TRANSITION_DEMOS in app/[slug]/page.tsx with mode "transition";
 * tests/guide-film.test.ts keeps the two lists equal). The summary guides get
 * no film: the sample film shows the transition banner, which is not what
 * their drafter says.
 */
export const SAMPLE_FILM_SLUGS: ReadonlySet<string> = new Set([
  "tlds-examples",
  "transition-to-school-statement",
  "nsw-transition-to-school-statement",
  "qld-kindergarten-transition-statement",
  "transition-statement-consent-form",
]);
/** The statement guides with a summary drafter: no film. */
export const NO_FILM_SLUGS: ReadonlySet<string> = new Set(["end-of-year-learning-summary", "summative-assessment-examples"]);
/** The centre pages that show the walkthrough. */
export const WALKTHROUGH_PATHS: ReadonlySet<string> = new Set(["/for-centres", "/sample-centre"]);

/** The one film this page may show, or null. Pure. */
export function pageFilm(pathname: string | null | undefined, now: Date = new Date()): GuideFilmCode | null {
  if (!pathname) return null;
  const path = pathname.split(/[?#]/)[0].replace(/\/+$/, "") || "/";
  if (path === "/") return null; // the home page has its own films (components/landing/HomeFilm)
  if (WALKTHROUGH_PATHS.has(path)) return filmCurrent("walkthrough", now) ? "walkthrough" : null;
  const slug = path.slice(1);
  if (SAMPLE_FILM_SLUGS.has(slug)) return "sample";
  if (NO_FILM_SLUGS.has(slug)) return null;
  return "note";
}
