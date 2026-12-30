/**
 * The builds' switches: one constant per new behaviour.
 *
 * EVERY switch of a build is in this file (MERGE2 2g): the behaviour switches
 * below and HELD_PAGE_ON, one per held page (what each page does is in
 * lib/held-pages.ts). The 25 November 2026 build added the first five; the
 * 3 December 2026 build (storyloop-ops/build-2026-12-01, groundwork G0) added
 * the next five and four held pages. THE PROMISE: with every switch here set
 * to false the site behaves as the live commit 776e537 (and with only the
 * 3 December switches false, as the live commit 67760a2). To check it, change
 * every "true" in this file to "false" and nothing else
 * (tests/build-switches.test.ts proves that this one edit reaches every
 * switch, and that each reader has a test for its switch off).
 *
 * Older switches that are already off on the live site keep their live value
 * and are not part of this build: HELD_BUYER_PAGES_ON (lib/buyer-pages.ts),
 * TELL_CENTRE_ON (lib/family-tell-centre.ts), SIGNUP_EMAIL_LINK_ON
 * (lib/auth/signup-link.ts).
 *
 * NOT behind a switch (R1-8, 25 Nov review): turning them all off does not
 * undo these, so they cannot be ruled out that way:
 * - signup with no name box (B4) and the email-link signup's skipped name;
 * - the demo's once-a-day limit per browser and the note carried into signup (B5);
 * - the statement guides' drafter on the first desktop screen (B1);
 * - the search re-aim (titles, first lines, note box, owned sentences) and the
 *   founder section and About copy (C);
 * - the /privacy and /data-sheet wording;
 * - the 20261125_leader_path.sql and 20261126_leader_stop_list.sql migrations,
 *   which must be applied before this code is deployed (GET /api/centres reads
 *   leader_sets; the leader stop list and centre_members.joined_via);
 * - the opaque stop link, joining by the tick only for the verified address the
 *   email went to, the bell note after a tick join, the counts-only sources
 *   record (it fires only where LEADER_SOURCES_ON shows the numbers), and the
 *   /faq, /safety and "bank wants a confirmation" wording (MERGE2, 25 Nov).
 * NOT behind a switch in the 3 December build (public pages and measurement,
 * CODEMAP "Switch: none"): the statement guides' sample draft and bridge line
 * (F1), story guide measurement (F2a), the once-per-story leader offer count
 * (F2b), the near-win search pages (F3), the guide proof chip (F4), the
 * examples hub (F11) and film placements (F14).
 * NOT behind a switch in the 10 December 2026 release (BUILD-PLAN-2): the
 * /te-whariki-learning-outcomes-guide jumps to its note box and its made-up
 * linking example (A2); its link to /professional-growth-cycle-evidence
 * follows that page's held switch. Also the family notice and staff briefing
 * under the AI policy on /ai-policy and /ai-policy-nz-early-childhood, and the
 * one-document printing (B1); the proof and "What happens next" under "Start
 * your centre free" on /for-centres and /sample-centre (B2); the /pricing line
 * to /show-your-leader follows that page's held switch; /resources regrouped with
 * #leaders first (B3), its held links following their own switches.
 * Turning one switch off is a one-line change and a deploy.
 */

/**
 * Statements get a hard wall at the normal price: past the free allowance the
 * free week does not unlock more statements, and the wall takes the first
 * month today. Stories keep the 7-day free week exactly as now.
 * Why: people who come for a statement need it this week; Leo ruled 24 Nov.
 */
export const STATEMENTS_PAY_TODAY = true;

/**
 * StoryLoop emails the leader once in the educator's name, with one reminder
 * after 48 hours if the story has not been opened, then nothing.
 * Why: approved by Leo 24 Nov; the leader is the person who decides for a centre.
 */
export const LEADER_EMAIL_ON = true;

/**
 * The statement page collects a whole room's statements so they can be sent
 * to the leader as one set and saved as one file.
 * Why: statements are written for a whole class at once (24 Nov plan, A1/A5).
 */
export const CLASS_SET_ON = true;

/**
 * A leader starts her centre free until 31 January 2027 with no payment page.
 * Why: the no-card checkout page was a step between a willing leader and her
 * team (24 Nov plan, B6).
 */
export const CENTRE_START_NO_CHECKOUT = true;

/**
 * The leader sees where each line of a story came from in the note, when the
 * educator ticks it after seeing the numbers in her preview.
 * Why: only StoryLoop holds the note beside the draft (A4). On 25 Nov because
 * the held-out fixtures passed the gate (precision 0.962, false flags 0.031;
 * gate 0.90 and 0.10; tests/source-lines-accuracy.test.ts).
 */
export const LEADER_SOURCES_ON = true;

// ---- The 3 December 2026 build (storyloop-ops/build-2026-12-01/plan/BUILD-PLAN.md). ----

/**
 * The welcome email carries the open pixel and signed links that marketing
 * mail already has (it stays transactional: no cap, no quiet hours).
 * Why: welcome opens read 0 of 6 because they were never measured (F2c).
 */
export const WELCOME_OPENS_ON = true;

/**
 * The quiet "send to your leader" card also shows once on a story saved from her
 * third on with the screen free (9 Dec repair; once ever, the same cap and
 * prompt slot as after a copy), and Billing
 * says once that her centre can pay for this.
 * Why: Leo, 2 Dec: push a little more on educators sending to centres, never
 * off-putting (F5).
 */
export const LEADER_PUSH_ON = true;

/**
 * "Your words kept: N of M" beside a story on /generate and in History: the
 * child's quoted words from her note that the story kept. Display only.
 * Why: the child's own words are the trust claim; show it on every story (F6).
 */
export const WORDS_KEPT_ON = true;

/**
 * End-of-year summaries: the dashboard card (1 Nov to 20 Dec), the "next child
 * ready" link after a summary and the progress line on /year. No writer change.
 * Why: 20 summaries before the break is the season's job (F7).
 */
export const SEASON_PUSH_ON = true;

/**
 * The leader's "This month" section on /team (stories by educator, children
 * with no story this month). Not in the 3 December release (BUILD-PLAN).
 */
export const TEAM_MONTH_ON = false;

// ---- Read only by the iPhone app's own routes (lib/app and the routes it calls). No page of the website reads these.
// The website's own versions of them come with the January release (claude/january-2027). ----

/** Free accounts get three statements or summaries a month in the app (the owner's decision, 22 Dec 2026). */
export const ONE_FREE_STATEMENT_ON = true;

/** What a child was doing last time (app/api/child-thread), said on the app's own screens. */
export const CHILD_THREAD_ON = true;

/** Real milestones from their own stories, once each, under a finished story in the app (app/api/after-story). */
export const EDUCATOR_THANKS_ON = true;

/** A name beside each invitation, and taking one back, on the app's team page. */
export const TEAM_KIT_ON = true;

/** The writing-day email and the leader's Monday email come with the January website. Off: the app shows no switch for them. */
export const WRITING_DAY_ON = false;
export const LEADER_MONDAY_ON = false;

/**
 * One switch per held page (25 Nov 2026). The conductor's ruling for the
 * release (25 Nov, after Leo approved the release and its wording at 17:50):
 * ON the three pages that answer searches our buyers make, the educational
 * leader page and the re-aimed /eylf-planning-cycle and
 * /assessment-and-rating-evidence; OFF /qip-childcare (the search map says not
 * to build it) and /exceeding-nqs-documentation (two of our pages must not
 * split one search), and the workload and family pages held since 19 Nov.
 * The conductor's ruling of 2 Dec 2026, after Leo said guides count as much
 * as product pages and asked for a little more push from educator to centre:
 * the workload page and the family page are ON (lane A re-read both on 2 Dec
 * against today's rules: no other product named, the centre offer right).
 */
export const HELD_PAGE_ON = {
  "educational-leader-checklist": true,
  "documentation-workload-early-childhood": true,
  "exceeding-nqs-documentation": false,
  "ask-your-centre": true,
  "eylf-planning-cycle": true,
  "assessment-and-rating-evidence": true,
  "qip-childcare": false,
  // The 3 December 2026 build: /trust waits for Leo to read the documents (F8);
  // the sample centre (F9), the ERO internal evaluation page (F12) and the
  // buyer guide (F13) are on. A page that is not built yet is simply absent.
  "trust": false,
  "sample-centre": true,
  "ero-internal-evaluation": true,
  "choosing-documentation-software": true,
  // The 10 December 2026 release (week-2026-12-08 meeting, section 8): the page an
  // educator sends her leader today (P5). On.
  "show-your-leader": true,
  // 9 Dec 2026 (BUILD-PLAN-2 A1): Professional Growth Cycle evidence for NZ kaiako, in the
  // Teaching Council's own words (PGC-FACTS.md). On.
  "professional-growth-cycle-evidence": true,
} as const satisfies Record<string, boolean>;

/** The behaviour switches (five from 25 Nov, five from 3 Dec), for tests and the admin view. */
export const BUILD_SWITCHES = {
  STATEMENTS_PAY_TODAY,
  LEADER_EMAIL_ON,
  CLASS_SET_ON,
  CENTRE_START_NO_CHECKOUT,
  LEADER_SOURCES_ON,
  WELCOME_OPENS_ON,
  LEADER_PUSH_ON,
  WORDS_KEPT_ON,
  SEASON_PUSH_ON,
  TEAM_MONTH_ON,
  // The iPhone app's own (30 Dec 2026).
  ONE_FREE_STATEMENT_ON,
  CHILD_THREAD_ON,
  EDUCATOR_THANKS_ON,
  TEAM_KIT_ON,
  WRITING_DAY_ON,
  LEADER_MONDAY_ON,
} as const;

/** Every switch of this build by name, the held pages as HELD_PAGE_ON.<slug>: the list the switches-off check turns off. */
export const EVERY_SWITCH: Record<string, boolean> = {
  ...BUILD_SWITCHES,
  ...Object.fromEntries(Object.entries(HELD_PAGE_ON).map(([slug, on]) => [`HELD_PAGE_ON.${slug}`, on])),
};
