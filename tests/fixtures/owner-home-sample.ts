import type { OwnerHome } from "../../lib/owner-home/load";
import type { NumbersFacts, NumbersWeek } from "../../lib/owner-home/numbers";
import { mergeReleases } from "../../lib/owner-home/releases";
import type { SearchRow } from "../../lib/owner-home/search";
import type { Payer } from "../../lib/owner-home/types";

/**
 * What the owner's page is made from, with everybody made up (29 Dec 2026): for
 * the tests of the owner's page in the app, and for its sample answer. The sums
 * are of the size StoryLoop really is, so the app is drawn for true numbers.
 */
export const NOW = Date.parse("2026-12-29T20:00:00+13:00");
const DAY = 86_400_000;
export const daysAgo = (days: number, hours = 0) => new Date(NOW - days * DAY - hours * 3_600_000).toISOString();
export const personId = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const read = <T,>(data: T) => ({ ok: true as const, data, at: daysAgo(0, 0) });

const week = (monday: string | null, n: Partial<NumbersWeek>): NumbersWeek => ({ week: monday, visits: 0, tried: 0, accounts: 0, stories: 0, statements: 0, writers: 0, first_payments: 0, nzd: 0, aud: 0, ...n });
const payer = (n: number, name: string, over: Partial<Payer>): Payer => ({
  id: personId(n), name, plan: "educator", status: "active", joined: daysAgo(120), first_paid: daysAgo(80), renews: new Date(NOW + 12 * DAY).toISOString(), last_seen: daysAgo(2),
  stories: 40, stories_30: 4, last_story: daysAgo(3), last_wrote: daysAgo(3), last_here: daysAgo(2), uses: { by_typed: 30, by_voice: 6, statement_created: 3 }, ...over,
});
const blank = (over: Partial<SearchRow>): SearchRow => ({
  day: "2026-12-27", engine: "google", country: "ALL", window_days: 7, clicks: null, impressions: null, ctr: null, position: null, ai_clicks: null, right_clicks: null, asked: null, named: null, indexed: null, not_indexed: null,
  top_pages: [], top_queries: [], target_positions: [], waiting_pages: [], ...over,
});

export function sampleHome(over: Partial<OwnerHome> = {}): OwnerHome {
  return {
    now: NOW,
    audToNzd: 1.1,
    releases: mergeReleases([]),
    visits: read({ path: [], weeks: [], since_release: [] }),
    accounts: read({
      steps: [], ever: { accounts: 137, paid: 11, writers: 73, writers_paid: 8, three: 25, three_paid: 8, price: 12, price_paid: 3 },
      used_in_a_day: { accounts: 9, used: 6 }, first_sitting: { writers: 6, two: 3, three: 1 }, wall: { met: 2, pressed: 1, opened: 1 },
    }),
    money: read({
      log_start: "2026-09-25T00:00:00Z", payers: 9, writing_30: 4, never_charged: 0, nzd: 12_600, aud: 5_700, teams: 0,
      history: [
        { d: daysAgo(154), payers: 1, nzd: 2_100, aud: 0 }, { d: daysAgo(120), payers: 3, nzd: 4_200, aud: 1_900 }, { d: daysAgo(90), payers: 5, nzd: 8_400, aud: 1_900 }, { d: daysAgo(60), payers: 7, nzd: 10_500, aud: 3_800 },
        { d: daysAgo(30), payers: 8, nzd: 12_600, aud: 3_800 }, { d: daysAgo(14), payers: 9, nzd: 12_600, aud: 5_700 }, { d: daysAgo(7), payers: 9, nzd: 12_600, aud: 5_700 },
      ],
      collected: [{ currency: "nzd", charges: 6, total: 12_600 }, { currency: "aud", charges: 2, total: 3_800, refunded: 0 }],
      first_payments: { d28: 1, d30: 1, d56: 3, d60: 3 }, new: [{ id: personId(3), name: "Lani", at: daysAgo(16) }], lost: [], lost_counts: { d28: 0, d56: 1 },
      renewals: [{ id: personId(4), name: "Bree", plan: "educator", at: new Date(NOW + 2 * DAY).toISOString(), amount: 1_900, currency: "aud", last_story: daysAgo(41), last_wrote: daysAgo(41), last_here: daysAgo(38), quiet: true }],
      renewals_7: { due: 2, quiet: 1 },
      refused: {
        people: 1, tries: 2, unpaid: 1,
        list: [{ id: personId(5), name: "Sione", tries: 2, at: daysAgo(1), reason: "insufficient_funds", unpaid: true, collected: false }],
        unpaid_list: [{ id: personId(5), name: "Sione", plan: "educator", status: "past_due", amount: 2_100, currency: "nzd" }],
      },
    }),
    people: read({
      payers: [
        payer(1, "Ngaire", { last_wrote: daysAgo(1), last_here: daysAgo(1), stories: 87, uses: { by_typed: 61, statement_created: 9, copy_pack_copied: 4 } }),
        payer(2, "Marama", { plan: "educator_pro", last_wrote: daysAgo(4), stories: 52, uses: { by_voice: 20, by_typed: 12 } }),
        payer(3, "Lani", { first_paid: daysAgo(16), last_wrote: daysAgo(6), stories: 14 }),
        payer(4, "Bree", { last_wrote: daysAgo(41), last_here: daysAgo(38), stories: 11, uses: {} }),
        payer(5, "Sione", { status: "past_due", last_wrote: daysAgo(9), stories: 23 }),
      ],
      payers_total: 9, payers_wrote_14: 4, signups: { d7: 5, prev7: 4, d7_wrote: 2 },
      likely: [
        { id: personId(11), name: "Ruby", stories: 6, last_story: daysAgo(2), joined: daysAgo(70), price_seen: daysAgo(1), pressed: daysAgo(1), full_months: 2 },
        { id: personId(12), name: "Hamish", stories: 9, last_story: daysAgo(12), joined: daysAgo(90), price_seen: null, pressed: null, full_months: 3 },
        { id: personId(13), name: "Priya", stories: 3, last_story: daysAgo(5), joined: daysAgo(6), price_seen: daysAgo(5), pressed: null, full_months: 1 },
      ],
      regular_free: 3,
      price_today: [{ id: personId(11), name: "Ruby", at: daysAgo(0, 3), pressed: true, stories: 6 }],
      stopped_at_two: [{ id: personId(14), name: "Owen", at: daysAgo(3) }],
    }),
    features: read({ release: null, events: [], writers: [], room_two: 0, thread_twice: 0, limits: [], printables: 0, writing_days: [], monday: { sent: 0, opened: 0 }, visit: { times: 0, people: 0 }, team_three: 0 }),
    centres: read({
      teams_total: 1, members: 3,
      teams: [{ id: personId(21), name: "Kererū Kindergarten", owner_id: personId(22), created_at: daysAgo(6), start_code: null, plan: "centre_starter", status: "trialing", invited: 4, joined: 2, last_join: daysAgo(4), written: 0, checked: 0 }],
      links: [], sent: { all: 3, d28: 2, opened: 2, opened_28: 1, answered: 1, answered_28: 1 }, opened_now: [{ id: personId(1), name: "Ngaire", at: daysAgo(1), answered_at: null }],
    }),
    health: read({
      errors: [{ kind: "app_story_error", what: "timeout", people: 1, last: daysAgo(2) }],
      writer: { written: 14, failed: 1, failed_24h: [], last_failed: daysAgo(2) },
      jobs: [], emails: { sent: 61, failed: 0, no_key: 0, delivered: 58, opened: 21, bounced: 1 },
      speed: [{ dev: "phone", loads: 180, p75: 2_100, slow: 4 }, { dev: "computer", loads: 120, p75: 1_400, slow: 1 }], payments: { failed: 0, stuck: 0 },
    }),
    search: read([
      blank({ clicks: 55, right_clicks: 44, impressions: 8_600, position: 8.4, ai_clicks: 17 }), blank({ day: "2026-12-20", clicks: 71, right_clicks: 52, impressions: 9_900, position: 8.6, ai_clicks: 21 }),
      blank({ day: "2026-12-13", clicks: 96, right_clicks: 70, impressions: 12_100, position: 8.9, ai_clicks: 26 }),
      blank({ window_days: 28, clicks: 340, impressions: 44_000, position: 8.7, top_queries: [{ query: "learning story examples", clicks: 21, impressions: 900, position: 6.1 }, { query: "transition statement examples", clicks: 14, impressions: 610, position: 4.8 }], top_pages: [{ path: "/tlds-examples", clicks: 61, impressions: 3_000, position: 5.2 }, { path: "/", clicks: 40, impressions: 800, position: 3.1 }] }),
      blank({ day: "2026-12-22", engine: "ai_answers", window_days: 7, asked: 40, named: 6 }),
    ]),
    numbers: read<NumbersFacts>({
      since: "2026-10-05", counted_from: "2026-07-28", app_counted_from: "2026-11-10",
      weeks: [
        week("2026-12-07", { visits: 201, tried: 22, accounts: 6, stories: 24, statements: 5, writers: 11, nzd: 4_200 }), week("2026-12-14", { visits: 160, tried: 17, accounts: 4, stories: 19, statements: 4, writers: 9, nzd: 6_300, aud: 1_900 }),
        week("2026-12-21", { visits: 97, tried: 9, accounts: 4, stories: 11, statements: 1, writers: 6, nzd: 2_100 }), week("2026-12-28", { visits: 31, tried: 5, accounts: 2, stories: 5, statements: 0, writers: 3, nzd: 2_100, aud: 1_900 }),
        week(null, { visits: 34, tried: 3, accounts: 1, stories: 4, statements: 1, writers: 3, nzd: 0 }),
      ],
      sources: [
        { host: "google.com", utm: "", medium: "", visits: 612, tried: 58, accounts: 15, wrote: 9, paid: 1, weeks: { "2026-12-21": 60, "2026-12-28": 18 } }, { host: "facebook.com", utm: "", medium: "", visits: 141, tried: 20, accounts: 8, wrote: 6, paid: 1, weeks: { "2026-12-21": 12, "2026-12-28": 4 } },
        { host: "", utm: "", medium: "", visits: 203, tried: 22, accounts: 9, wrote: 5, paid: 1, weeks: { "2026-12-21": 20, "2026-12-28": 7 } },
      ],
      pages: [], places: [], countries: [],
      clock: [{ d: 1, h: 13, c: 9, payers: 3 }, { d: 2, h: 13, c: 14, payers: 8 }, { d: 3, h: 20, c: 11, payers: 4 }, { d: 6, h: 10, c: 5, payers: 1 }], days: [{ d: 1, c: 9, people: 5 }, { d: 2, c: 14, people: 7 }, { d: 3, c: 11, people: 6 }, { d: 6, c: 5, people: 3 }],
      ways: { input: { typed: 140, voice: 31, photo: 6 }, framework: { NZ: 104, AU: 71, UK: 2 }, ages: { "3-4 years": 80, "2 years": 41, "0-12 months": 9 }, device: { desktop: 101, mobile: 70, tablet: 6 }, shape: { stories: 177, note_words: 74, story_words: 372, quoted: 94, edited: 21, by_payers: 99 } },
      cohorts: [{ month: "2026-10", ages: 2, accounts: 31, wrote: 17, paid: 2, paying: 2, stay: { "0": 17, "1": 8, "2": 5 } }, { month: "2026-11", ages: 1, accounts: 38, wrote: 21, paid: 3, paying: 3, stay: { "0": 21, "1": 9 } }, { month: "2026-12", ages: 0, accounts: 22, wrote: 11, paid: 1, paying: 1, stay: { "0": 11 } }],
      uses: [{ e: "story_created", people: 24, payers: 8, times: 177 }, { e: "statement_created", people: 8, payers: 3, times: 37 }, { e: "app_story_copied", people: 7, payers: 5, times: 30 }, { e: "rage_click", people: 9, payers: 2, times: 15 }, { e: "wall_shown", people: 4, payers: 0, times: 6 }],
    }),
    feed: read([
      { at: daysAgo(0, 1), k: "story", id: personId(1), name: "Ngaire", paying: true, how: "typed", place: "NZ", host: null, utm: null, amount: null, currency: null },
      { at: daysAgo(0, 3), k: "checkout", id: personId(11), name: "Ruby", paying: false, how: null, place: "AU", host: null, utm: null, amount: null, currency: null },
      { at: daysAgo(0, 9), k: "account", id: personId(15), name: "Tess", paying: false, how: "mobile", place: "AU", host: "google.com.au", utm: null, amount: null, currency: null },
      { at: daysAgo(1, 2), k: "refused", id: personId(5), name: "Sione", paying: true, how: null, place: null, host: null, utm: null, amount: 2_100, currency: "nzd" },
      { at: daysAgo(1, 6), k: "tried_story", id: null, name: null, paying: null, how: "mobile", place: "NZ", host: "facebook.com", utm: null, amount: null, currency: null },
      { at: daysAgo(2), k: "paid", id: personId(2), name: "Marama", paying: true, how: null, place: null, host: null, utm: null, amount: 3_300, currency: "nzd" },
    ]),
    ...over,
  };
}
