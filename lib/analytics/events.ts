/**
 * The release's event vocabulary (18 Nov 2026): every event the December
 * release fires, where it fires, and exactly what its metadata may carry.
 *
 * One list, read by three things:
 * - the browser helper (lib/analytics/track-event.ts), which drops any key
 *   that is not listed here and any value that is not an id, a number, a
 *   yes/no or one of the listed values, before anything is sent;
 * - the tracking endpoint (app/api/track/route.ts), which accepts these names
 *   and runs the same clean-up again on the new ones, so a stale tab or a
 *   hand-made request cannot store anything else;
 * - storyloop-ops/build-2026-11-18/events.json, generated from this file.
 *
 * Privacy, by construction: no value here can hold text a person typed, a
 * child's name or an email address. Strings are only ever a UUID, a listed
 * value, a short lowercase code (a film or a button name chosen in code) or
 * a public page path. A new button that needs measuring uses ui_action with
 * its own short name, so nobody has to edit this list to add one.
 *
 * Consent: "any" events are funnel steps, recorded like page views whatever
 * the cookie choice (lib/analytics/consent.ts). "all" events describe how
 * someone used a form or a control and are only sent after "Allow", like
 * EngagementTracker's clicks.
 */

import { PLAN_ORDER } from "@/lib/plans";
import { EXIT_REASONS } from "@/lib/exit-feedback";
import { WALL_LANGUAGE_CODES } from "@/lib/wall-languages";
import { JANUARY_EVENTS } from "./events-2027-01";

export type ValueSpec =
  | { readonly kind: "id" }
  | { readonly kind: "code" }
  | { readonly kind: "path" }
  | { readonly kind: "number"; readonly min: number; readonly max: number }
  | { readonly kind: "boolean" }
  | { readonly kind: "enum"; readonly values: readonly string[] };

export type EventDefinition = {
  /** Where it fires: the page or component, for people reading the data. */
  readonly where: string;
  /** "any": a funnel step, recorded whatever the cookie choice. "all": only after "Allow". */
  readonly consent: "any" | "all";
  /** true: added by this release, so the endpoint cleans its metadata too. false: an existing event, keys extended. */
  readonly isNew: boolean;
  readonly keys: { readonly [key: string]: ValueSpec };
};

/** A UUID: a story, a child, an account. */
const ID = { kind: "id" } as const;
/** A short lowercase code chosen in code (a film, a button): never typed by a person. */
const CODE = { kind: "code" } as const;
/** A public page path, such as /tlds-examples. No query, no hash, no long ids. */
const PATH = { kind: "path" } as const;
const BOOL = { kind: "boolean" } as const;
function num(max = 1_000_000, min = 0) {
  return { kind: "number", min, max } as const;
}
function oneOf<const T extends readonly string[]>(...values: T) {
  return { kind: "enum", values } as const;
}

/** Which wall. "story" and "statement" in the app; "demo" and "guide_drafter" on public pages; "regular_free" and "second_account" block nothing: they are the line for regular free educators (lib/regular-free.ts). */
export const WALLS = ["story", "statement", "demo", "guide_drafter", "quill", "feature", "family_translation", "regular_free", "second_account"] as const;
export const CURRENCIES = ["NZD", "AUD"] as const;
export const DEVICES = ["mobile", "tablet", "desktop"] as const;
/**
 * The one-tap "what is stopping you?" answers: the public exit question's own
 * reasons (lib/exit-feedback.ts), plus two that only make sense at a wall and
 * one for the signup page's "Not now?" (no_new_login, 18 Nov 2026).
 */
export const STOP_REASONS = [...EXIT_REASONS.map((reason) => reason.key), "centre_should_pay", "need_more_free", "only_needed_few", "not_sure_yet", "no_new_login"] as const;
/** Neutral names for the copy-pack layouts (the in-app labels are decided separately). */
export const EXPORT_PACKS = ["pack_1", "pack_2", "pack_3", "pack_4"] as const;
export const EXPORT_FORMATS = ["copy", "pack_copy", "txt", "csv", "docx", "pdf", "print", "download_all"] as const;
export const SIGNUP_FIELDS = ["name", "email", "password", "access_code", "centre_name", "role", "plan", "currency"] as const;
/** Server refusals (app/api/auth/signup, SignupForm) and the browser's own checks. */
export const SIGNUP_ERROR_CODES = [
  "rate_limited",
  "bot_check",
  "missing_name",
  "missing_email",
  "invalid_email",
  "email_typo",
  "missing_password",
  "short_password",
  "disposable_email",
  "human_check_failed",
  "human_check_reused",
  "pwned_password",
  "bad_access_code",
  "email_exists",
  "session_failed",
  "server_error",
  "network",
  "unknown",
] as const;
export const SIGNUP_LEFT_STATES = ["untouched", "focused", "typing", "error_shown", "submitting", "google_started", "link_requested"] as const;
export const OAUTH_CANCEL_STAGES = ["chooser_closed", "access_denied", "in_app_blocked", "no_session", "unknown"] as const;
export const BOT_CHECK_CODES = ["no_pass", "human_check_failed", "human_check_reused", "bot_check", "timeout"] as const;
export const DRAFT_KINDS = ["story", "statement", "summary"] as const;
export const NOTE_METHODS = ["typed", "voice", "photo", "example", "room"] as const;
export const CARD_STATUSES = ["past_due", "unpaid", "incomplete"] as const;
const PLANS = PLAN_ORDER;
/** The leader path (25 Nov 2026): one story, or a whole room's statements sent as one set. */
export const LEADER_KINDS = ["story", "set"] as const;
export const LEADER_SEND_PLACES = ["story", "generate", "history", "statement", "wall"] as const;
export const LEADER_EMAIL_HELD_REASONS = ["cap", "suppressed", "paused", "no_name", "invalid"] as const;
export const CENTRE_START_SOURCES = ["leader_check", "leader_set", "direct", "own_plan"] as const;
/** The statement drafter's frameworks (lib/ai/transition-draft.ts TransitionFramework), for the 3 Dec sample draft. */
export const SAMPLE_FRAMEWORKS = ["VEYLDF", "EYLF", "QKLG", "TW"] as const;
/** Where a statement guide's bridge line sits: the first block's official card, or the Official references box lower down. */
export const BRIDGE_PLACES = ["hero", "references"] as const;
/** Why the quiet leader card showed: after a copy (19 Nov), when her third story was saved (3 Dec, LEADER_PUSH_ON), or a later saved story where the screen was free (9 Dec repair). */
export const LEADER_PROMPT_TRIGGERS = ["copy", "third_story", "later_story"] as const;
/** Where "Your words kept" shows (3 Dec, WORDS_KEPT_ON). */
export const WORDS_KEPT_PLACES = ["generate", "history"] as const;
/** Where a film plays (3 Dec): the home page keeps "home" so its numbers stay comparable. */
export const FILM_SURFACES = ["home", "guide", "statement", "centre"] as const;
/** The trust pack's four documents (3 Dec, held page). */
export const TRUST_DOCS = ["dpa", "privacy", "parent_letter", "security"] as const;
/** The sample centre's first value a leader sees (3 Dec): rooms, children with no story, where each line came from. */
export const SAMPLE_CENTRE_VALUES = ["rooms", "no_story", "sources"] as const;
export const COUNTRIES = ["nz", "au"] as const;

export const EVENTS = {
  // ---- In the app (signed in). Ids and counts only, never story text. ----
  app_story_copied: {
    where: "app/(app)/generate/page.tsx and story pages: the Copy button under a finished story",
    consent: "any",
    isNew: true,
    keys: { story_id: ID, how: oneOf("button", "pack", "family"), first: BOOL },
  },
  app_story_edit_started: {
    where: "story panel: the first change to a finished story in the editor (once per story per page load)",
    consent: "any",
    isNew: true,
    keys: { story_id: ID },
  },
  app_story_regenerated: {
    where: "story panel: Write it again / regenerate",
    consent: "any",
    isNew: true,
    keys: { story_id: ID, n: num(50) },
  },
  app_export: {
    where: "story panel export menu, ExportPackPanel, History's Download everything",
    consent: "any",
    isNew: true,
    keys: { story_id: ID, format: oneOf(...EXPORT_FORMATS), pack: oneOf(...EXPORT_PACKS), stories: num(10_000) },
  },
  family_link_made: {
    where: "components/app family link (existing event, keys extended)",
    consent: "any",
    isNew: false,
    keys: { language: oneOf("en", ...WALL_LANGUAGE_CODES), story_id: ID, child_id: ID },
  },
  leader_check_sent: {
    where: "the row beside Copy: Send this story to your leader (existing event, keys extended)",
    consent: "any",
    isNew: false,
    keys: {
      centre_name: BOOL,
      counts: BOOL,
      story_id: ID,
      // 25 Nov 2026, the leader path: one story or a whole room's statements, emailed or copied.
      kind: oneOf(...LEADER_KINDS),
      where: oneOf(...LEADER_SEND_PLACES),
      pieces: num(30),
      emailed: BOOL,
      join_consent: BOOL,
      sources: BOOL,
    },
  },

  // ---- The leader path (25 Nov 2026). Never a name, an address or a word of a story. ----
  leader_send_offered: {
    where: "the 'Check with my leader' card shown under a story, in History, on the statement page or at the wall (A1)",
    consent: "any",
    isNew: true,
    // story_id (3 Dec, F2b): fired once per story per tab, only when the card is on screen.
    keys: { kind: oneOf(...LEADER_KINDS), where: oneOf(...LEADER_SEND_PLACES), story_id: ID },
  },
  leader_preview_opened: {
    where: "the 'ready for your leader' preview opened before sending (A1)",
    consent: "any",
    isNew: true,
    keys: { kind: oneOf(...LEADER_KINDS) },
  },
  leader_sources_counts: {
    where: "where each line came from was shown: in her preview before sending ('mine') or on the leader's page ('leader'). Counts only, never a word of the note or the draft (MERGE2 2d, 25 Nov 2026)",
    consent: "any",
    isNew: true,
    keys: { audience: oneOf("mine", "leader"), kind: oneOf(...LEADER_KINDS), sentences: num(1000), backed: num(1000), not_backed: num(1000) },
  },
  leader_email_sent: {
    where: "server: StoryLoop emailed the leader for the educator, or sent the one reminder (A2)",
    consent: "any",
    isNew: true,
    keys: { kind: oneOf(...LEADER_KINDS), reminder: BOOL },
  },
  leader_email_held: {
    where: "server: the leader email was not sent, and why (A2)",
    consent: "any",
    isNew: true,
    keys: { reason: oneOf(...LEADER_EMAIL_HELD_REASONS) },
  },
  leader_email_stopped: {
    where: "server: the leader used the 'stop these emails' link (A2); kind is which link it came from",
    consent: "any",
    isNew: true,
    keys: { kind: oneOf(...LEADER_KINDS) },
  },
  leader_check_cover_tap: {
    where: "the leader's page: the cover's button tapped to show the story or the statements (A3)",
    consent: "any",
    isNew: true,
    keys: { kind: oneOf(...LEADER_KINDS) },
  },
  leader_check_answered: {
    where: "the leader's page: Looks good or Suggest a change sent (existing event, keys extended; all = 'All look good' on a set)",
    consent: "any",
    isNew: false,
    keys: { decision: oneOf("approved", "changes"), kind: oneOf(...LEADER_KINDS), all: BOOL },
  },
  leader_set_saved: {
    where: "the leader's page: a whole room's statements saved as one file (A5)",
    consent: "any",
    isNew: true,
    keys: { pieces: num(30) },
  },
  centre_started_free: {
    where: "server: a centre started free with no payment page, from a leader's page or directly (A3, B6), or on the plan somebody already pays for (own_plan)",
    consent: "any",
    isNew: true,
    keys: { from: oneOf(...CENTRE_START_SOURCES), educator_joined: BOOL },
  },
  statement_wall_pay_today: {
    where: "the statement wall in its pay-today form shown (B2, switch STATEMENTS_PAY_TODAY)",
    consent: "any",
    isNew: true,
    keys: { trialing: BOOL, currency: oneOf(...CURRENCIES) },
  },
  statement_plan_started: {
    where: "server: the first month paid today from the statement wall (B2): Start my plan today (from trial), or a free account's statement-wall checkout completing (from free, app/api/stripe/webhook)",
    consent: "any",
    isNew: true,
    keys: { from: oneOf("trial", "free"), currency: oneOf(...CURRENCIES), amount_cents: num(100_000) },
  },
  app_first_session_open: {
    where: "app/(app) layout: the first signed-in page an account opens in its first session",
    consent: "any",
    isNew: true,
    keys: { page: PATH, from_signup: BOOL },
  },
  app_first_note_started: {
    where: "the note box on /generate, first keystroke ever for the account: a flag only, never what was typed",
    consent: "any",
    isNew: true,
    keys: { method: oneOf(...NOTE_METHODS) },
  },
  app_first_story_done: {
    where: "/generate: the account's first finished story",
    consent: "any",
    isNew: true,
    keys: { story_id: ID, seconds_since_signup: num(10_000_000) },
  },
  keep_story_arrived: {
    where: "components/app/KeepStoryImporter.tsx: a demo story kept through signup is on the account",
    consent: "any",
    isNew: true,
    keys: { story_id: ID, kind: oneOf(...DRAFT_KINDS) },
  },

  // ---- Walls: the free limit, in the app and on public pages. ----
  wall_shown: {
    where: "every limit wall (LimitWall): the story and statement walls in the app, the demo and guide drafter walls",
    consent: "any",
    isNew: true,
    keys: { wall: oneOf(...WALLS), plan: oneOf(...PLANS), currency: oneOf(...CURRENCIES), price: num(1000), trial_days: num(400), shown_before: num(1000) },
  },
  wall_checkout_tap: {
    where: "the wall's one-tap button to Stripe Checkout",
    consent: "any",
    isNew: true,
    keys: { wall: oneOf(...WALLS), plan: oneOf(...PLANS), currency: oneOf(...CURRENCIES) },
  },
  wall_dismissed: {
    where: "the wall's Not now / close",
    consent: "any",
    isNew: true,
    keys: { wall: oneOf(...WALLS) },
  },
  wall_reason: {
    where: "the wall's one-tap 'what is stopping you?'",
    consent: "any",
    isNew: true,
    keys: { wall: oneOf(...WALLS), reason: oneOf(...STOP_REASONS) },
  },
  price_reminder_shown: {
    where: "the price shown again on a later visit after a wall",
    consent: "any",
    isNew: true,
    keys: { wall: oneOf(...WALLS), plan: oneOf(...PLANS), currency: oneOf(...CURRENCIES), price: num(1000) },
  },
  price_reminder_tap: {
    where: "the price reminder's button",
    consent: "any",
    isNew: true,
    keys: { wall: oneOf(...WALLS), plan: oneOf(...PLANS), currency: oneOf(...CURRENCIES) },
  },

  // ---- Second story, copy pack, review ask, card banner (app). ----
  second_story_offered: {
    where: "/generate: the next-moment card under a first story",
    consent: "any",
    isNew: true,
    keys: { story_id: ID },
  },
  second_story_started: {
    where: "/generate: the next-moment card tapped (child: the same child, or another child or the first of her own after the example)",
    consent: "any",
    isNew: true,
    keys: { story_id: ID, child: oneOf("same", "another") },
  },
  copy_pack_opened: {
    where: "the copy pack beside Copy",
    consent: "any",
    isNew: true,
    keys: { story_id: ID },
  },
  copy_pack_copied: {
    where: "a copy pack layout copied",
    consent: "any",
    isNew: true,
    keys: { story_id: ID, pack: oneOf(...EXPORT_PACKS) },
  },
  review_ask_shown: {
    where: "the review ask at the moment of copy",
    consent: "any",
    isNew: true,
    keys: { story_id: ID },
  },
  review_ask_sent: {
    where: "the review ask: a rating sent",
    consent: "any",
    isNew: true,
    keys: { story_id: ID, rating: num(5, 1) },
  },
  review_ask_dismissed: {
    where: "the review ask: No thanks (never asked again)",
    consent: "any",
    isNew: true,
    keys: { story_id: ID },
  },
  card_banner_shown: {
    where: "the in-app banner when a payment failed (opens the card update on Billing)",
    consent: "any",
    isNew: true,
    keys: { status: oneOf(...CARD_STATUSES) },
  },
  card_banner_tap: {
    where: "the card-failed banner's button",
    consent: "any",
    isNew: true,
    keys: { status: oneOf(...CARD_STATUSES) },
  },

  // ---- The signup page. ----
  signup_view: {
    where: "app/(auth)/signup/SignupForm.tsx on load (existing event, keys added)",
    consent: "any",
    isNew: false,
    keys: { entry: PATH, device: oneOf(...DEVICES), in_app: BOOL, plan: oneOf(...PLANS), has_draft: BOOL },
  },
  signup_field_focus: {
    where: "SignupForm: the first focus on each field (which field only)",
    consent: "all",
    isNew: true,
    keys: { field: oneOf(...SIGNUP_FIELDS), seconds: num(36_000) },
  },
  signup_error: {
    where: "SignupForm: any error shown, from the browser's own check or the server (existing event, keys extended)",
    consent: "any",
    isNew: false,
    keys: { code: oneOf(...SIGNUP_ERROR_CODES), side: oneOf("client", "server"), field: oneOf(...SIGNUP_FIELDS), status: num(599), plan: oneOf(...PLANS) },
  },
  oauth_started: {
    where: "lib/auth/oauth.ts: Continue with Google pressed (existing event)",
    consent: "any",
    isNew: false,
    keys: { provider: oneOf("google"), intent: oneOf("signup", "login") },
  },
  oauth_returned: {
    where: "app/auth/finish: back from Google with a session",
    consent: "any",
    isNew: true,
    keys: { provider: oneOf("google"), intent: oneOf("signup", "login"), new_account: BOOL },
  },
  oauth_cancelled: {
    where: "back from Google without a session (chooser closed, access denied, blocked in an in-app browser)",
    consent: "any",
    isNew: true,
    keys: { provider: oneOf("google"), stage: oneOf(...OAUTH_CANCEL_STAGES), in_app: BOOL },
  },
  signup_email_link_requested: {
    where: "signup or the keep card: an emailed sign-in link asked for",
    consent: "any",
    isNew: true,
    keys: { plan: oneOf(...PLANS), has_draft: BOOL },
  },
  signup_submitted: {
    where: "SignupForm: Create account pressed (existing event)",
    consent: "any",
    isNew: false,
    keys: { plan: oneOf(...PLANS), seconds: num(36_000) },
  },
  signup_completed: {
    where: "SignupForm and /auth/finish: the account exists (existing event)",
    consent: "any",
    isNew: false,
    keys: { plan: oneOf(...PLANS), method: oneOf("email", "google", "link") },
  },
  signup_left: {
    where: "SignupForm: the page is left without an account (last state and seconds on the page)",
    consent: "all",
    isNew: true,
    keys: { last: oneOf(...SIGNUP_LEFT_STATES), seconds: num(36_000) },
  },
  signup_bot_check_failed: {
    where: "SignupForm: the invisible human check could not be earned before submit",
    consent: "any",
    isNew: true,
    keys: { code: oneOf(...BOT_CHECK_CODES) },
  },
  signup_draft_carried: {
    where: "SignupForm: a draft (story or statement) is waiting to be kept on the new account",
    consent: "any",
    isNew: true,
    keys: { kind: oneOf(...DRAFT_KINDS) },
  },
  signup_name_skipped: {
    where: "SignupForm: the account was made without a name, to be asked later (B4, 25 Nov 2026)",
    consent: "any",
    isNew: true,
    keys: { method: oneOf("email", "google") },
  },
  demo_limit_note_kept: {
    where: "the demo or guide limit: its button carried the typed note into signup (a flag only, never the note; B5, 25 Nov 2026)",
    consent: "any",
    isNew: true,
    keys: { page: PATH },
  },
  app_statement_to_story: {
    where: "/statement, under a finished draft: the button that carries the same note to the story screen (a flag only, never the note; B8, 25 Nov 2026)",
    consent: "any",
    isNew: true,
    keys: { mode: oneOf("transition", "summary"), named: BOOL },
  },

  // ---- Guides (public). ----
  guide_drafter_seen: {
    where: "a guide's drafter or note box scrolled into view",
    consent: "any",
    isNew: true,
    keys: { page: PATH, kind: oneOf(...DRAFT_KINDS) },
  },
  guide_drafter_started: {
    where: "a guide's drafter: Write it pressed",
    consent: "any",
    isNew: true,
    keys: { page: PATH, kind: oneOf(...DRAFT_KINDS) },
  },
  guide_drafter_finished: {
    where: "a guide's drafter: the draft is on screen",
    consent: "any",
    isNew: true,
    keys: { page: PATH, kind: oneOf(...DRAFT_KINDS), seconds: num(600) },
  },
  guide_limit_tap: {
    where: "the button on a guide or demo limit line",
    consent: "any",
    isNew: true,
    keys: { page: PATH, wall: oneOf(...WALLS) },
  },
  exit_question_shown: {
    where: "the exit question on pricing, features, for-centres and the walls",
    consent: "any",
    isNew: true,
    keys: { page: PATH, wall: oneOf(...WALLS) },
  },
  exit_question_answered: {
    where: "the exit question: one reason tapped (the reason only, never a typed note)",
    consent: "any",
    isNew: true,
    keys: { page: PATH, wall: oneOf(...WALLS), reason: oneOf(...STOP_REASONS) },
  },

  // ---- Films. film_play and film_complete exist; film is the film's code. ----
  film_play: {
    where: "the homepage films, and from 3 Dec the guide, statement and centre films (existing event, keys extended; no surface = home)",
    consent: "any",
    isNew: false,
    keys: { variant: oneOf("nz", "au"), film: CODE, surface: oneOf(...FILM_SURFACES) },
  },
  film_switch: {
    where: "the homepage films: moving from one film to another",
    consent: "any",
    isNew: true,
    keys: { variant: oneOf("nz", "au"), from: CODE, to: CODE },
  },
  film_complete: {
    where: "the homepage films, and from 3 Dec the guide, statement and centre films (existing event, keys extended; no surface = home)",
    consent: "any",
    isNew: false,
    keys: { variant: oneOf("nz", "au"), film: CODE, surface: oneOf(...FILM_SURFACES) },
  },

  // ---- The 3 December 2026 build (storyloop-ops/build-2026-12-01). Counts, ids and listed values only. ----
  // Lane A, public pages.
  guide_sample_shown: {
    where: "a statement guide's drafter: 'See a finished draft, no typing' tapped and the made-up child's draft shown with no AI call (F1). Never fires guide_drafter_started",
    consent: "any",
    isNew: true,
    keys: { page: PATH, kind: oneOf(...DRAFT_KINDS), framework: oneOf(...SAMPLE_FRAMEWORKS) },
  },
  guide_sample_own_tap: {
    where: "a statement guide's drafter, under the sample draft: 'Now try your own note' tapped (F1)",
    consent: "any",
    isNew: true,
    keys: { page: PATH, kind: oneOf(...DRAFT_KINDS) },
  },
  guide_bridge_tap: {
    where: "a statement guide: the bridge line under the official links ('Draft each section here, then paste it into the form') tapped (F1)",
    consent: "any",
    isNew: true,
    keys: { page: PATH, place: oneOf(...BRIDGE_PLACES) },
  },
  guide_proof_seen: {
    where: "a story guide: the note-and-draft proof chip beside the intro half on screen, once per page view (F4)",
    consent: "any",
    isNew: true,
    keys: { page: PATH },
  },
  examples_hub_tap: {
    where: "the examples hub: a card on /examples to a child page, or a child page's 'All learning story examples' link back up (F11)",
    consent: "any",
    isNew: true,
    keys: { page: PATH, to: PATH },
  },
  trust_doc_open: {
    where: "/trust (held page): one of the four documents opened (F8)",
    consent: "any",
    isNew: true,
    keys: { doc: oneOf(...TRUST_DOCS) },
  },
  trust_doc_copy: {
    where: "/trust (held page): a document's Copy button, such as the parent letter template (F8)",
    consent: "any",
    isNew: true,
    keys: { doc: oneOf(...TRUST_DOCS) },
  },
  // Lane B, in the app and the sample centre.
  leader_prompt_shown: {
    where: "/generate: the quiet 'send to your leader' card shown, after a copy or when a story from her third on is saved with the screen free (F5, LEADER_PUSH_ON; 9 Dec repair). Once ever per account",
    consent: "any",
    isNew: true,
    keys: { story_id: ID, trigger: oneOf(...LEADER_PROMPT_TRIGGERS) },
  },
  leader_prompt_tap: {
    where: "/generate: the quiet leader card answered, Send it to my leader or No thanks (F5)",
    consent: "any",
    isNew: true,
    keys: { story_id: ID, trigger: oneOf(...LEADER_PROMPT_TRIGGERS), choice: oneOf("send", "no") },
  },
  leader_prompt_withdrawn: {
    where: "/generate: a leader card painted with its saved story (leader_prompt_shown already sent) that the server's rule then took back, for example another tab used the once-ever offer (R5, 9 Dec 2026). Shown minus withdrawn is the cards that really stayed",
    consent: "any",
    isNew: true,
    keys: { story_id: ID, trigger: oneOf(...LEADER_PROMPT_TRIGGERS) },
  },
  billing_centre_line_tap: {
    where: "/billing: 'Your centre can pay for this' line under the Educator plan tapped (F5, LEADER_PUSH_ON)",
    consent: "any",
    isNew: true,
    keys: { plan: oneOf(...PLANS) },
  },
  words_kept_shown: {
    where: "/generate and History: 'Your words kept: N of M' chip shown, once per story per tab (F6, WORDS_KEPT_ON). Counts only, never a quote",
    consent: "any",
    isNew: true,
    keys: { story_id: ID, where: oneOf(...WORDS_KEPT_PLACES), kept: num(50), total: num(50), not_in_note: num(50) },
  },
  season_card_shown: {
    where: "dashboard: the end-of-year summaries card (1 Nov to 20 Dec) shown (F7, SEASON_PUSH_ON)",
    consent: "any",
    isNew: true,
    keys: { ready: num(500), children: num(500) },
  },
  season_card_tap: {
    where: "dashboard: the end-of-year summaries card's button to /year (F7)",
    consent: "any",
    isNew: true,
    keys: { ready: num(500) },
  },
  year_next_child_tap: {
    where: "after a summary on /children/[id]/transition: 'Next child ready for a summary' tapped (F7)",
    consent: "any",
    isNew: true,
    keys: { drafted: num(500), ready_left: num(500) },
  },
  welcome_email_opened: {
    where: "server: app/api/email/o, the welcome email's open pixel loaded (F2c, WELCOME_OPENS_ON); first = the first open of that email",
    consent: "any",
    isNew: true,
    keys: { first: BOOL },
  },
  sample_centre_opened: {
    where: "/sample-centre (held page): the sample centre opened with no account (F9); from = the page path that linked here, if one did",
    consent: "any",
    isNew: true,
    keys: { country: oneOf(...COUNTRIES), from: PATH },
  },
  sample_centre_step: {
    where: "/sample-centre: a step of the three reached; seconds since the page opened (F9)",
    consent: "any",
    isNew: true,
    keys: { step: num(3, 1), seconds: num(3600) },
  },
  sample_centre_value: {
    where: "/sample-centre: time to first value, the first value card half on screen, once per view (F9)",
    consent: "any",
    isNew: true,
    keys: { what: oneOf(...SAMPLE_CENTRE_VALUES), seconds: num(3600) },
  },
  sample_centre_start_tap: {
    where: "/sample-centre: 'Start your centre free' tapped; step it was tapped from, seconds since the page opened (F9)",
    consent: "any",
    isNew: true,
    keys: { step: num(3, 1), seconds: num(3600) },
  },
  team_month_view: {
    where: "/team: the 'This month' section shown to a leader (F10, TEAM_MONTH_ON, not in the 3 Dec release)",
    consent: "any",
    isNew: true,
    keys: { educators: num(50), children_without: num(500) },
  },

  // ---- The 10 December 2026 release (storyloop-ops/reports/week-2026-12-08, BUILD-PLAN-2). Public pages only. ----
  pgc_record_print: {
    where: "/professional-growth-cycle-evidence (held page): Print or save as PDF tapped on the one-page conversation sheet (A1)",
    consent: "any",
    isNew: true,
    keys: { page: PATH },
  },
  guide_note_jump: {
    where: "/te-whariki-learning-outcomes-guide: an in-page jump to the note box (#try) tapped, under a strand or in 'Linking a story to the outcomes honestly' (A2)",
    consent: "any",
    isNew: true,
    keys: { page: PATH, from: oneOf("strand", "linking") },
  },
  ai_policy_kit_copy: {
    where: "/ai-policy and /ai-policy-nz-early-childhood: Copy tapped on the family notice or the staff briefing under the policy (B1). Nothing typed in the form is sent",
    consent: "any",
    isNew: true,
    keys: { doc: oneOf("family", "staff"), country: oneOf(...COUNTRIES) },
  },
  centre_proof_seen: {
    where: "/for-centres and /sample-centre: the proof and 'What happens next' block under 'Start your centre free' half on screen, once per page view (B2)",
    consent: "any",
    isNew: true,
    keys: { page: PATH },
  },
  ai_policy_kit_print: {
    where: "/ai-policy and /ai-policy-nz-early-childhood: Print or save as PDF tapped on the family notice or the staff briefing (B1)",
    consent: "any",
    isNew: true,
    keys: { doc: oneOf("family", "staff"), country: oneOf(...COUNTRIES) },
  },

  // ---- The January 2027 build (its own file, lib/analytics/events-2027-01.ts). ----
  ...JANUARY_EVENTS,

  // ---- Anything else a lane needs to count, without editing this list. ----
  ui_action: {
    where: "anywhere: action is a short lowercase name chosen in code (a-z, 0-9, _; 2 to 40 characters)",
    consent: "all",
    isNew: true,
    keys: { action: CODE, target: CODE, page: PATH, story_id: ID, n: num(1_000_000), on: BOOL },
  },
} as const satisfies Record<string, EventDefinition>;

export type EventName = keyof typeof EVENTS;

type SpecValue<S> = S extends { kind: "enum"; values: readonly (infer V)[] }
  ? V
  : S extends { kind: "number" }
    ? number
    : S extends { kind: "boolean" }
      ? boolean
      : string;

/** What an event's metadata may hold: only its listed keys, each optional. */
export type EventMetadata<E extends EventName> = {
  [K in keyof (typeof EVENTS)[E]["keys"]]?: SpecValue<(typeof EVENTS)[E]["keys"][K]> | null;
};

export const EVENT_NAMES = Object.keys(EVENTS) as EventName[];
/** Added by this release: the endpoint accepts and cleans these. */
export const NEW_EVENT_NAMES = EVENT_NAMES.filter((name) => EVENTS[name].isNew);
/** Only sent, and only stored, after the visitor chose "Allow". */
export const CONSENT_REQUIRED_EVENTS = EVENT_NAMES.filter((name) => EVENTS[name].consent === "all");

export function isEventName(value: unknown): value is EventName {
  return typeof value === "string" && Object.prototype.hasOwnProperty.call(EVENTS, value);
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const CODE_PATTERN = /^[a-z][a-z0-9_]{1,39}$/;
const PATH_PATTERN = /^\/[a-z0-9\-/]{0,80}$/;

function cleanPath(value: string): string | null {
  if (!PATH_PATTERN.test(value)) return null;
  // A wall card's address holds the code that opens a child's card (review 1, R1-09): never kept.
  if (/^\/w\/./.test(value)) return "/w";
  const segments = value.split("/").filter(Boolean);
  if (segments.length > 4) return null;
  // A long run of hex or digits is a key or a record, not a place.
  if (segments.some((segment) => segment.length > 60 || /[0-9a-f]{12,}/.test(segment) || /\d{5,}/.test(segment))) return null;
  return value.length > 1 ? value.replace(/\/+$/, "") || "/" : value;
}

/** One value against its spec: the cleaned value, or undefined to drop it. Pure. */
export function cleanEventValue(spec: ValueSpec, value: unknown): string | number | boolean | undefined {
  switch (spec.kind) {
    case "id":
      return typeof value === "string" && UUID.test(value) ? value.toLowerCase() : undefined;
    case "code":
      return typeof value === "string" && CODE_PATTERN.test(value) ? value : undefined;
    case "path":
      return typeof value === "string" ? cleanPath(value) ?? undefined : undefined;
    case "number":
      if (typeof value !== "number" || !Number.isFinite(value)) return undefined;
      if (value < spec.min || value > spec.max) return undefined;
      return Math.round(value * 100) / 100;
    case "boolean":
      return typeof value === "boolean" ? value : undefined;
    case "enum":
      return typeof value === "string" && spec.values.includes(value) ? value : undefined;
  }
}

/**
 * An event's metadata with every key that is not listed, and every value that
 * does not fit its key, removed. Null for an event that is not on the list.
 * Pure: the browser helper and the endpoint both run it.
 */
export function sanitizeEventMetadata(event: string, raw: unknown): Record<string, string | number | boolean> | null {
  if (!isEventName(event)) return null;
  const keys = EVENTS[event].keys as Record<string, ValueSpec>;
  const input = raw && typeof raw === "object" && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  const clean: Record<string, string | number | boolean> = {};
  for (const [key, value] of Object.entries(input)) {
    if (!Object.prototype.hasOwnProperty.call(keys, key)) continue;
    const kept = cleanEventValue(keys[key], value);
    if (kept !== undefined) clean[key] = kept;
  }
  return clean;
}

/** The list as plain data, for storyloop-ops events.json and anyone reading the numbers. */
export function describeEvents() {
  return EVENT_NAMES.map((name) => {
    const definition: EventDefinition = EVENTS[name];
    return {
      name,
      where: definition.where,
      consent: definition.consent,
      status: definition.isNew ? "new" : "existing, keys extended",
      metadata: Object.fromEntries(
        Object.entries(definition.keys).map(([key, spec]) => [
          key,
          spec.kind === "enum"
            ? { kind: "listed", values: [...spec.values] }
            : spec.kind === "number"
              ? { kind: "number", min: spec.min, max: spec.max }
              : spec.kind === "code"
                ? { kind: "code", pattern: CODE_PATTERN.source }
                : spec.kind === "path"
                  ? { kind: "path", pattern: PATH_PATTERN.source, note: "at most 4 segments; no long hex or digit runs" }
                  : spec.kind === "id"
                    ? { kind: "id", pattern: "UUID" }
                    : { kind: "boolean" },
        ]),
      ),
    };
  });
}
