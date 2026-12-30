/**
 * The January 2027 build's events (storyloop-ops/build-2026-12-22): one list
 * for the whole build, so every feature is measured the day it goes live and
 * nobody edits the big file. Same rules as lib/analytics/events.ts: ids,
 * numbers, yes or no, listed values, short codes and public paths only. Never a
 * child's name, never a word from a note, never an address.
 *
 * What each feature must show, and when to stop, is in
 * storyloop-ops/reports/week-2026-12-22/FEATURES.md.
 */
import type { EventDefinition } from "./events";

const CODE = { kind: "code" } as const;
const PATH = { kind: "path" } as const;
const BOOL = { kind: "boolean" } as const;
const num = (max = 1_000_000, min = 0) => ({ kind: "number", min, max }) as const;
const oneOf = <const T extends readonly string[]>(...values: T) => ({ kind: "enum", values }) as const;

/** Where the whole-room offer was made: the writing box noticed the names, the Whole room tab, or the old /group page. */
export const ROOM_PLACES = ["box", "tab", "group", "visit"] as const;
/** Who was picked under "Who's next?". */
export const NEXT_KINDS = ["same", "in_note", "waiting", "room", "another"] as const;
/** Where "One like yours" plays. */
export const LIKE_PLACES = ["home", "statement", "guide", "examples", "buyer"] as const;
export const LIKE_AGES = ["under_2", "2_to_3", "3_to_4", "4_to_5"] as const;
/** Where somebody who already pays starts a team. */
export const OWN_PLAN_PLACES = ["start", "billing", "centre", "dashboard"] as const;
export const WEEKDAYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"] as const;

export const JANUARY_EVENTS = {
  // ---- 1. The whole room in one go (WHOLE_ROOM_ON). ----
  room_offer_shown: {
    where: "/generate: the box noticed two or more children and offered a story for each, once per note",
    consent: "any",
    isNew: true,
    keys: { place: oneOf(...ROOM_PLACES), children: num(24), words: num(5000) },
  },
  room_offer_taken: {
    where: "/generate: 'Write a story for each child' tapped",
    consent: "any",
    isNew: true,
    keys: { place: oneOf(...ROOM_PLACES), children: num(24), words: num(5000) },
  },
  room_offer_declined: {
    where: "/generate: one story written from a note while the offer was on screen",
    consent: "any",
    isNew: true,
    keys: { place: oneOf(...ROOM_PLACES), children: num(24) },
  },
  room_sorted: {
    where: "the whole room: the note sorted by child (lines with no child yet, how long it took, model or rules)",
    consent: "any",
    isNew: true,
    keys: { children: num(24), lines: num(400), unplaced: num(400), source: oneOf("ai", "rules", "mixed"), seconds: num(300) },
  },
  room_fixed: {
    where: "the whole room: what the educator changed before writing, and how many lines were asked about and answered with the first button, counted once when they press Write",
    consent: "any",
    isNew: true,
    keys: { moved: num(400), edited: num(24), added: num(24), removed: num(24), asked: num(400), as_guessed: num(400) },
  },
  room_started: {
    where: "the whole room: Write pressed, and how many stories were asked for",
    consent: "any",
    isNew: true,
    keys: { place: oneOf(...ROOM_PLACES), stories: num(24) },
  },
  room_story_done: {
    where: "the whole room: one child's story written",
    consent: "any",
    isNew: true,
    keys: { n: num(24), of: num(24), seconds: num(600) },
  },
  room_story_checked: {
    where: "the whole room: one child's story copied, ticked or edited, and so checked",
    consent: "any",
    isNew: true,
    keys: { n: num(24), of: num(24), how: oneOf("copy", "tick", "edit") },
  },
  room_story_failed: {
    where: "the whole room: a story could not be written (the note is kept, Try again shown)",
    consent: "any",
    isNew: true,
    keys: { status: num(599), n: num(24), of: num(24) },
  },
  room_wall: {
    where: "the whole room: the free stories ran out with children still waiting; their notes are kept",
    consent: "any",
    isNew: true,
    keys: { done: num(24), waiting: num(24) },
  },
  room_resumed: {
    where: "the whole room: a kept room picked up again on a later visit or after paying",
    consent: "any",
    isNew: true,
    keys: { waiting: num(24), after: oneOf("checkout", "visit") },
  },
  room_finished: {
    where: "the whole room: every story asked for was written",
    consent: "any",
    isNew: true,
    keys: { stories: num(24), minutes: num(600) },
  },
  still_to_go_shown: {
    where: "'Still to go' at the end of a whole-room sitting or on the dashboard, once per page (WHOS_NEXT_ON)",
    consent: "any",
    isNew: true,
    keys: { place: oneOf("room", "dashboard"), written: num(200), waiting: num(200) },
  },
  still_to_go_tap: {
    where: "'Still to go': a child tapped, which opens the box on them",
    consent: "any",
    isNew: true,
    keys: { place: oneOf("room", "dashboard"), waiting: num(200) },
  },
  class_list_saved: {
    where: "'Paste your class list' saved: how many first names, never the names",
    consent: "any",
    isNew: true,
    keys: { place: oneOf("room", "dashboard"), saved: num(200), already: num(200), taken_off: num(200) },
  },

  // ---- 2. Who's next? (WHOS_NEXT_ON). ----
  whos_next_shown: {
    where: "/generate: 'Who's next?' under a finished story, once per story",
    consent: "any",
    isNew: true,
    keys: { choices: num(12), story_n: num(1000) },
  },
  whos_next_tap: {
    where: "/generate: a child picked under 'Who's next?'",
    consent: "any",
    isNew: true,
    keys: { kind: oneOf(...NEXT_KINDS), story_n: num(1000) },
  },

  // ---- 3. One like yours (ONE_LIKE_YOURS_ON). ----
  like_yours_seen: {
    where: "'One like yours': half on screen, once per page view",
    consent: "any",
    isNew: true,
    keys: { page: PATH, place: oneOf(...LIKE_PLACES), age: oneOf(...LIKE_AGES), country: oneOf("NZ", "AU") },
  },
  like_yours_played: {
    where: "'One like yours': the note has become the story on screen, once per page view",
    consent: "any",
    isNew: true,
    keys: { page: PATH, place: oneOf(...LIKE_PLACES), age: oneOf(...LIKE_AGES), country: oneOf("NZ", "AU") },
  },
  like_yours_pick: {
    where: "'One like yours': another age or country picked",
    consent: "any",
    isNew: true,
    keys: { page: PATH, place: oneOf(...LIKE_PLACES), age: oneOf(...LIKE_AGES), country: oneOf("NZ", "AU") },
  },
  like_yours_tap: {
    where: "'One like yours': read the whole story, try it with your own note, or start free",
    consent: "any",
    isNew: true,
    keys: { page: PATH, place: oneOf(...LIKE_PLACES), to: oneOf("full", "try", "signup") },
  },

  // ---- 4. One free statement (ONE_FREE_STATEMENT_ON). ----
  free_statement_used: {
    where: "a public statement page: the one free draft was written",
    consent: "any",
    isNew: true,
    keys: { page: PATH, kind: oneOf("statement", "summary") },
  },
  free_statement_limit: {
    where: "a public statement page: a second draft asked for, so the account is offered with the notes kept",
    consent: "any",
    isNew: true,
    keys: { page: PATH, kind: oneOf("statement", "summary"), why: oneOf("browser", "network"), had_draft: BOOL },
  },
  free_statement_signup_tap: {
    where: "a public statement page: 'Make a free account' tapped with the notes carried along",
    consent: "any",
    isNew: true,
    keys: { page: PATH, kind: oneOf("statement", "summary") },
  },
  statement_carried: {
    where: "/statement: the notes from the public page arrived with the new account",
    consent: "any",
    isNew: true,
    keys: { kind: oneOf("statement", "summary"), draft: BOOL },
  },

  // ---- 5. The first-team kit (TEAM_KIT_ON). ----
  team_kit_opened: {
    where: "the start link for a first team opened (from: a short code chosen by us)",
    consent: "any",
    isNew: true,
    keys: { from: CODE },
  },
  team_roster_pasted: {
    where: "/centre: a list of names and emails pasted, and how many lines were understood",
    consent: "any",
    isNew: true,
    keys: { people: num(200), unread: num(200) },
  },
  team_invites_sent: {
    where: "/centre: the pasted list sent as invitations",
    consent: "any",
    isNew: true,
    keys: { sent: num(200), refused: num(200) },
  },
  team_paper_opened: {
    where: "the data sheet opened as a page or as a PDF",
    consent: "any",
    isNew: true,
    keys: { doc: CODE, format: oneOf("page", "pdf") },
  },

  // A payer's first team, on the plan they have (PAYER_TEAM_FREE_ON, 23 Dec 2026). Started is centre_started_free from own_plan.
  own_plan_card_shown: {
    where: "the card that says what starting a team does to the plan they pay for: the start link, Billing, My centre or the dashboard",
    consent: "any",
    isNew: true,
    keys: { place: oneOf(...OWN_PLAN_PLACES), plan: oneOf("centre_starter", "centre_growth") },
  },
  own_plan_card_answered: {
    where: "that card answered: started, not now, asked again because something had changed, or it did not go through",
    consent: "any",
    isNew: true,
    keys: { place: oneOf(...OWN_PLAN_PLACES), answer: oneOf("start", "not_now", "changed", "failed") },
  },
  own_plan_team_back: {
    where: "server: changed back to their own plan while the team was still free, with how many others were in it",
    consent: "any",
    isNew: true,
    keys: { days_left: num(400), team: num(50) },
  },

  // ---- 6. The free PDF that led nowhere. ----
  printable_next_tap: {
    where: "after a free PDF: 'Fill this in from your own note' tapped",
    consent: "any",
    isNew: true,
    keys: { which: CODE, page: PATH },
  },

  // ---- 7 to 9, and the thanks. ----
  writing_day_set: {
    where: "'My writing day' chosen or changed",
    consent: "any",
    isNew: true,
    keys: { day: oneOf(...WEEKDAYS), from: CODE },
  },
  writing_day_off: {
    where: "'My writing day' switched off, in the app or from the email",
    consent: "any",
    isNew: true,
    keys: { from: oneOf("app", "email") },
  },
  child_thread_shown: {
    where: "/generate: what this child was doing last time, beside today's note, once per child per page",
    consent: "any",
    isNew: true,
    keys: { stories: num(500) },
  },
  child_thread_used: {
    where: "/generate: something in the thread tapped",
    consent: "any",
    isNew: true,
    keys: { to: oneOf("story", "next_step", "hide", "print") },
  },
  child_thread_joined: {
    where: "/generate: a follow-up story written, and the loop shown joined up (how many stories long)",
    consent: "any",
    isNew: true,
    keys: { steps: num(12) },
  },
  leader_monday_sent: {
    where: "server: the leader's Monday email sent (counts only)",
    consent: "any",
    isNew: true,
    keys: { without_story: num(500), waiting: num(500), educators: num(50) },
  },
  thanks_shown: {
    where: "a milestone or the year in stories shown to an educator",
    consent: "any",
    isNew: true,
    keys: { kind: CODE, n: num(100_000) },
  },
  thanks_kept: {
    where: "a milestone or the year in stories saved or copied by the educator",
    consent: "any",
    isNew: true,
    keys: { kind: CODE },
  },
  bell_opened: {
    where: "the bell opened, and how many were unread",
    consent: "any",
    isNew: true,
    keys: { unread: num(99) },
  },
  bell_item_tap: {
    where: "one notification tapped",
    consent: "any",
    isNew: true,
    keys: { kind: CODE },
  },

  // ---- 10. Try checking a story, no account (TEAM_KIT_ON, 23 Dec 2026). ----
  sample_check_answered: {
    where: "/check/sample: the made-up story answered (real checks are leader_check_answered)",
    consent: "any",
    isNew: true,
    keys: { decision: oneOf("approved", "changes") },
  },

  // ---- 11. Your note is safe, and the new account's first screen (WHOLE_ROOM_ON, ONE_LIKE_YOURS_ON, 23 Dec 2026). ----
  note_kept_back: {
    where: "/generate: a note kept in this browser was put back in the box, or offered beside a link's own words",
    consent: "any",
    isNew: true,
    keys: { days: num(7), how: oneOf("back", "offered", "taken", "fresh") },
  },
  first_example_shown: {
    where: "/generate: the finished example on a new account's first screen, once per page view",
    consent: "any",
    isNew: true,
    keys: { country: oneOf("NZ", "AU") },
  },
} as const satisfies Record<string, EventDefinition>;
