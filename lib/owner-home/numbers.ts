import { compareShares, count, people as persons, percent, things } from "./words";
import type { MoneyFacts } from "./types";
import type { SearchWeek } from "./search";

/**
 * The numbers page and the week at the top of Today (23 Dec 2026). Leo wanted
 * the dashboard far richer in data. The counting is in
 * supabase/migrations/20261225_owner_numbers.sql (owner_numbers, owner_feed);
 * what they mean, in words, is here. Pure and tested (tests/owner-numbers.test.ts).
 */

export type NumbersWeek = {
  /** Monday, New Zealand time. Null: last week, up to this same hour. */
  week: string | null;
  visits: number; tried: number; accounts: number; stories: number; statements: number; writers: number; first_payments: number; nzd: number; aud: number;
};
export type SourceFacts = { host: string; utm: string; medium: string; visits: number; tried: number; accounts: number; wrote: number; paid: number; weeks: Record<string, number> };
export type PageFacts = { lp: string; visits: number; tried: number; accounts: number; wrote: number; paid: number; d28: number; p28: number };
export type PlaceFacts = { country: "NZ" | "AU"; tz: string | null; visits: number; tried: number; accounts: number; wrote: number; paid: number };
export type CohortFacts = { month: string; ages: number; accounts: number; wrote: number; paid: number; paying: number; stay: Record<string, number> };
export type NumbersFacts = {
  since: string; counted_from: string | null; app_counted_from: string | null;
  weeks: NumbersWeek[]; sources: SourceFacts[]; pages: PageFacts[]; places: PlaceFacts[];
  countries: Array<{ place: "NZ" | "AU" | "other"; writers: number; stories: number; statements: number; payers: number }>;
  clock: Array<{ d: number; h: number; c: number; payers: number }>;
  days: Array<{ d: number; c: number; people: number }>;
  ways: {
    input: Record<string, number>; framework: Record<string, number>; ages: Record<string, number>; device: Record<string, number>;
    shape: { stories: number; note_words: number | null; story_words: number | null; quoted: number; edited: number; by_payers: number };
  };
  cohorts: CohortFacts[];
  uses: Array<{ e: string; people: number; payers: number; times: number; last?: string }>;
};
export type FeedFacts = {
  at: string; k: "story" | "statement" | "account" | "paid" | "refused" | "checkout" | "leader" | "tried_story" | "tried_statement";
  id: string | null; name: string | null; paying: boolean | null; how: string | null; place: string | null; host: string | null; utm: string | null; amount: number | null; currency: string | null;
};

export const PERIODS = [4, 12, 26] as const;
export type Period = (typeof PERIODS)[number];
export const periodOf = (raw: unknown): Period => PERIODS.find((p) => String(p) === raw) ?? 12;

// ------------------------------------------------------------------ this week, and the weeks before it
const soFar = (facts: NumbersFacts) => facts.weeks.filter((w): w is NumbersWeek & { week: string } => w.week !== null);
export type Tile = { key: string; name: string; value: number; /** Last week up to this same hour. */ before: number | null; bars: Array<{ week: string; value: number }>; money?: boolean; note?: string };

/** Eight things, each this week so far against last week at the same hour, and twelve weeks of bars. */
export function weekTiles(facts: NumbersFacts, audToNzd: number, search: SearchWeek[] | null): Tile[] {
  const weeks = soFar(facts), now = weeks[weeks.length - 1], same = facts.weeks.find((w) => w.week === null) ?? null;
  if (!now) return [];
  const money = (w: NumbersWeek) => Math.round((w.nzd + w.aud * audToNzd) / 100);
  const tile = (key: string, name: string, pick: (w: NumbersWeek) => number, extra: Partial<Tile> = {}): Tile =>
    ({ key, name, value: pick(now), before: same && pick(same), bars: weeks.map((w) => ({ week: w.week, value: pick(w) })), ...extra });
  const clicks = (search ?? []).slice(-12), last = clicks[clicks.length - 1];
  return [
    tile("visits", "New visitors", (w) => w.visits),
    tile("tried", "Tried it", (w) => w.tried),
    tile("accounts", "New accounts", (w) => w.accounts),
    tile("writers", "People writing", (w) => w.writers),
    tile("stories", "Stories", (w) => w.stories),
    tile("statements", "Statements", (w) => w.statements),
    ...(last ? [{ key: "clicks", name: "Google clicks", value: last.clicks, before: null, bars: clicks.map((w) => ({ week: w.week, value: w.clicks })), note: "the last full week read" }] : []),
    tile("money", "Money in", money, { money: true }),
  ];
}

// ------------------------------------------------------------------ where they come from
/** The name a person would give the place, from the address and the tag it arrived with. */
export function sourceName(host: string | null, utm: string | null, medium: string | null = ""): string {
  const h = (host ?? "").toLowerCase(), u = (utm ?? "").toLowerCase(), m = (medium ?? "").toLowerCase(), both = `${u} ${h}`;
  if (/^(paid|cpc|ppc|ads?|paid_social)$/.test(m)) return "Our adverts";
  if (u.startsWith("storyloop_email") || m === "email" || m === "lifecycle") return "Our emails";
  if (u === "printable") return "Our printed sheets";
  if (/chatgpt|openai|perplexity|gemini|claude|copilot/.test(both)) return "AI assistants";
  if (/facebook|instagram|messenger/.test(both)) return "Facebook and Instagram";
  if (/pinterest/.test(both)) return "Pinterest";
  if (/(^|\.)bing\./.test(h) || u === "bing") return "Bing";
  if (/google/.test(both)) return "Google";
  if (/yahoo|duckduckgo|ecosia|brave|startpage|qwant|baidu|yandex/.test(h)) return "Other search engines";
  if (!h || h.endsWith("storyloop.space")) return u ? "Our other links" : "No source given";
  return "Other sites";
}
export type SourceRow = { name: string; visits: number; tried: number; accounts: number; wrote: number; paid: number; bars: Array<{ week: string; value: number }> };
export function sourceRows(facts: NumbersFacts): SourceRow[] {
  const weeks = soFar(facts).map((w) => w.week), rows = new Map<string, SourceRow>();
  for (const s of facts.sources) {
    const name = sourceName(s.host, s.utm, s.medium);
    const row = rows.get(name) ?? { name, visits: 0, tried: 0, accounts: 0, wrote: 0, paid: 0, bars: weeks.map((week) => ({ week, value: 0 })) };
    for (const key of ["visits", "tried", "accounts", "wrote", "paid"] as const) row[key] += s[key];
    row.bars = row.bars.map((bar) => ({ week: bar.week, value: bar.value + (s.weeks[bar.week] ?? 0) }));
    rows.set(name, row);
  }
  return [...rows.values()].sort((a, b) => b.visits - a.visits || a.name.localeCompare(b.name));
}
/** The biggest source, and the one that makes the most of its people. Says so when the gap could be luck. */
export function sourcesInWords(rows: SourceRow[]): string {
  const all = rows.reduce((n, r) => n + r.visits, 0), [top] = rows;
  if (!top || all < 10) return "Too few visits yet to say anything.";
  const first = `${top.name} brings the most people, ${count(top.visits)} of ${count(all)}.`;
  const best = rows.filter((r) => r.visits >= 30 && r.accounts >= 3 && r !== top).sort((a, b) => b.accounts / b.visits - a.accounts / a.visits)[0];
  if (!best || best.accounts / best.visits <= top.accounts / top.visits) return first;
  const sure = compareShares(best.accounts, best.visits, top.accounts, top.visits).kind === "up";
  return `${first} ${best.name} turns more of its people into accounts: ${count(best.accounts)} of ${count(best.visits)}, against ${count(top.accounts)} of ${count(top.visits)}${sure ? "" : ", though that gap could still be luck"}.`;
}

// ------------------------------------------------------------------ the first page they see
export const pageName = (path: string) => (path === "/" ? "Homepage" : path);
export function pagesInWords(pages: PageFacts[]): string {
  const seen = pages.filter((p) => p.visits > 0), all = seen.reduce((n, p) => n + p.accounts, 0);
  if (!all) return "No visit has turned into an account in this time.";
  const top = [...seen].sort((a, b) => b.accounts - a.accounts || b.visits - a.visits)[0];
  const idle = seen.filter((p) => p.visits >= 50 && p.accounts === 0);
  return `${pageName(top.lp)} makes the most accounts, ${count(top.accounts)} of ${count(all)}.${idle.length ? ` ${things(idle.length, "page")} with 50 visits or more made none.` : ""}`;
}

// ------------------------------------------------------------------ when they write
export const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"] as const;
export type Clock = { cells: number[][]; most: number; total: number; atWork: number; weekEvenings: number; weekend: number };
/** Seven days of 24 hours, by each writer's own clock. */
export function clockGrid(facts: Pick<NumbersFacts, "clock">): Clock {
  const cells = DAYS.map(() => Array.from({ length: 24 }, () => 0));
  for (const c of facts.clock) if (cells[c.d - 1]?.[c.h] !== undefined) cells[c.d - 1][c.h] += c.c;
  const sum = (days: number[][], from = 0, to = 24) => days.reduce((n, d) => n + d.slice(from, to).reduce((a, b) => a + b, 0), 0);
  const week = cells.slice(0, 5), atWork = sum(week, 8, 17);
  return { cells, most: Math.max(0, ...cells.flat()), total: sum(cells), atWork, weekEvenings: sum(week) - atWork, weekend: sum(cells.slice(5)) };
}
export function clockInWords(clock: Clock, days: NumbersFacts["days"]): string {
  if (clock.total < 10) return "Too few to see a pattern yet.";
  const parts = `${count(clock.atWork)} of ${count(clock.total)} were written on a weekday between 8am and 5pm, ${count(clock.weekEvenings)} on a weekday outside those hours, and ${count(clock.weekend)} at the weekend.`;
  const busiest = [...days].sort((a, b) => b.people - a.people || b.c - a.c)[0];
  return busiest ? `${parts} ${DAYS[busiest.d - 1]} has the most people writing, ${count(busiest.people)}.` : parts;
}
export const hourName = (h: number) => (h === 0 ? "midnight" : h === 12 ? "midday" : `${h % 12}${h < 12 ? "am" : "pm"}`);

// ------------------------------------------------------------------ how they write
export type Bar = { name: string; n: number };
const named = (from: Record<string, number>, names: Record<string, string>, other: string): Bar[] => {
  const bars = new Map<string, number>();
  for (const [key, n] of Object.entries(from)) { const name = names[key] ?? other; bars.set(name, (bars.get(name) ?? 0) + n); }
  return [...bars].map(([name, n]) => ({ name, n })).sort((a, b) => (a.name === other ? 1 : b.name === other ? -1 : b.n - a.n));
};
export const inputBars = (ways: NumbersFacts["ways"]) => named(ways.input, { typed: "Typed", voice: "Spoken", photo: "A photo of their notes", backlog: "Several children in one go", room: "Several children in one go", sample: "Our sample note", demo: "Started on the public page" }, "Not recorded");
export const frameworkBars = (ways: NumbersFacts["ways"]) => named(ways.framework, { NZ: "Te Whāriki", AU: "EYLF", UK: "EYFS", IE: "Aistear" }, "Not recorded");
export const deviceBars = (ways: NumbersFacts["ways"]) => named(ways.device, { desktop: "Computer", mobile: "Phone", tablet: "Tablet" }, "Not recorded");
const AGE_ORDER = ["Under 1", "1 to 2", "2 to 3", "3 to 4", "4 to 5", "5 and over", "Not given"];
/** People type ages in many ways ("3-4 years", "4 years", "0-12 months"): the band is the first number in it. */
export function ageBars(ways: NumbersFacts["ways"]): Bar[] {
  const bars = new Map<string, number>();
  for (const [key, n] of Object.entries(ways.ages)) {
    const first = key.match(/\d+/)?.[0], years = first === undefined ? null : /month/.test(key) ? Number(first) / 12 : Number(first);
    const name = years === null ? "Not given" : years < 1 ? "Under 1" : years < 2 ? "1 to 2" : years < 3 ? "2 to 3" : years < 4 ? "3 to 4" : years < 5 ? "4 to 5" : "5 and over";
    bars.set(name, (bars.get(name) ?? 0) + n);
  }
  return AGE_ORDER.flatMap((name) => (bars.has(name) ? [{ name, n: bars.get(name) as number }] : []));
}

// ------------------------------------------------------------------ who stays
export type CohortRow = { month: string; joined: number; wrote: number; paid: number; paying: number; stay: Array<number | null> };
/** Of the people who joined in a month, how many wrote in that month, the next, and so on. Null: that month has not come yet. */
export function cohortRows(facts: NumbersFacts): CohortRow[] {
  const widest = Math.max(0, ...facts.cohorts.map((c) => c.ages));
  return facts.cohorts.map((c) => ({
    month: c.month, joined: c.accounts, wrote: c.wrote, paid: c.paid, paying: c.paying,
    stay: Array.from({ length: widest + 1 }, (_, i) => (i > c.ages ? null : c.stay[String(i)] ?? 0)),
  }));
}
export function cohortsInWords(rows: CohortRow[]): string {
  // Only months whose next month is over or under way.
  const old = rows.filter((r) => r.stay[1] !== null && r.stay[1] !== undefined), joined = old.reduce((n, r) => n + r.joined, 0);
  if (joined < 10) return "Too few people yet to tell.";
  const back = old.reduce((n, r) => n + (r.stay[1] ?? 0), 0), wrote = old.reduce((n, r) => n + r.wrote, 0);
  return `Of ${persons(joined)} who joined before this month, ${count(wrote)} wrote something and ${count(back)} wrote again the month after (${percent(back / joined)}).`;
}

// ------------------------------------------------------------------ places
export type PlaceRow = { name: string; inside: boolean; visits: number; tried: number; accounts: number; wrote: number; paid: number };
/** Windows gives Victoria the Sydney clock, so those two cannot be told apart. */
const CLOCK_PLACE: Record<string, string> = {
  "Australia/Sydney": "NSW, Victoria or ACT", "Australia/Melbourne": "NSW, Victoria or ACT", "Australia/Brisbane": "Queensland", "Australia/Lindeman": "Queensland", "Etc/GMT-10": "Queensland",
  "Australia/Perth": "Western Australia", "Australia/Adelaide": "South Australia", "Australia/Darwin": "Northern Territory", "Australia/Hobart": "Tasmania",
};
export function placeRows(facts: NumbersFacts): PlaceRow[] {
  const blank = (name: string, inside: boolean): PlaceRow => ({ name, inside, visits: 0, tried: 0, accounts: 0, wrote: 0, paid: 0 });
  const add = (row: PlaceRow, p: PlaceFacts) => { for (const key of ["visits", "tried", "accounts", "wrote", "paid"] as const) row[key] += p[key]; };
  const nz = blank("New Zealand", false), au = blank("Australia", false), states = new Map<string, PlaceRow>();
  for (const p of facts.places) {
    if (p.country === "NZ") { add(nz, p); continue; }
    add(au, p);
    const name = CLOCK_PLACE[p.tz ?? ""] ?? "State not shared", row = states.get(name) ?? blank(name, true);
    add(row, p); states.set(name, row);
  }
  const last = (r: PlaceRow) => (r.name === "State not shared" ? 1 : 0);
  return [nz, au, ...[...states.values()].sort((a, b) => last(a) - last(b) || b.visits - a.visits)].filter((r) => r.visits > 0);
}

// ------------------------------------------------------------------ what they do in the app
const DOES: Record<string, string> = {
  story_created: "Wrote a story", statement_created: "Wrote a statement", statement_drafted: "Wrote a statement from saved stories", app_story_copied: "Copied a story out", app_story_edit_started: "Changed the words of a story",
  app_story_regenerated: "Asked for another version", app_clarification: "Answered a question before writing", notes_photo: "Took a photo of their notes", app_export: "Downloaded or printed", leader_check_sent: "Sent a story to a leader",
  leader_email_sent: "Had StoryLoop email the leader", family_link_made: "Made a family link", family_story_shared: "Shared a story with a family", film_play: "Watched a film", app_note_english: "Turned a note into English",
  room_started: "Started a whole room", room_story_done: "Wrote a story from a whole room", whos_next_tap: "Tapped a child in Who’s next", writing_day_saved: "Picked a writing day", checkout_started: "Opened checkout", checkout_completed: "Finished checkout",
};
const TROUBLE: Record<string, string> = {
  rage_click: "Tapped the same spot again and again", app_story_error: "Met an error writing a story", app_statement_error: "Met an error writing a statement", wall_shown: "Reached the free limit", checkout_expired: "Left checkout unfinished", checkout_cancelled: "Backed out of checkout",
};
export type UseRow = { name: string; people: number; payers: number; times: number };
export function whatTheyDo(facts: NumbersFacts): { does: UseRow[]; trouble: UseRow[] } {
  const pick = (names: Record<string, string>) => facts.uses.filter((u) => names[u.e]).map((u) => ({ name: names[u.e], people: u.people, payers: u.payers, times: u.times })).sort((a, b) => b.people - a.people || b.times - a.times);
  return { does: pick(DOES), trouble: pick(TROUBLE) };
}

// ------------------------------------------------------------------ just now
export type FeedLine = { key: string; at: string; href: string | null; text: string; tone: "good" | "bad" | "plain" };
const DEVICE: Record<string, string> = { mobile: "on a phone", tablet: "on a tablet", desktop: "on a computer" };
const COUNTRY: Record<string, string> = { NZ: "in New Zealand", AU: "in Australia" };
const RUN_MS = 3 * 3_600_000;

/** The last things that happened, newest first. A run by one person within three hours is one line: "Aroha wrote 3 stories". */
export function feedLines(rows: FeedFacts[], limit = 12): FeedLine[] {
  const lines: Array<FeedLine & { row: FeedFacts; n: number; from: number }> = [];
  for (const row of rows) {
    const run = row.id && (row.k === "story" || row.k === "statement") ? lines.find((l) => l.row.k === row.k && l.row.id === row.id && l.from - Date.parse(row.at) < RUN_MS) : undefined;
    if (run) { run.n += 1; run.from = Date.parse(row.at); continue; }
    lines.push({ key: `${row.k}-${row.id ?? ""}-${row.at}`, at: row.at, href: row.id ? `/admin/users/${row.id}` : null, text: "", tone: row.k === "refused" ? "bad" : row.k === "paid" || row.k === "account" ? "good" : "plain", row, n: 1, from: Date.parse(row.at) });
  }
  const where = (r: FeedFacts) => {
    const from = r.host === null && r.utm === null ? "" : sourceName(r.host, r.utm);
    return [from && from !== "No source given" ? `from ${from}` : "", COUNTRY[r.place ?? ""] ?? "", DEVICE[r.how ?? ""] ?? ""].filter(Boolean).join(", ");
  };
  return lines.slice(0, limit).map(({ row, n, key, at, href, tone }) => {
    const who = row.name ?? "Somebody", tail = where(row) ? `, ${where(row)}` : "";
    const text = {
      story: n > 1 ? `${who} wrote ${count(n)} stories` : `${who} wrote a story${row.how === "voice" ? " by speaking" : row.how === "photo" ? " from a photo of notes" : ""}`,
      statement: n > 1 ? `${who} wrote ${count(n)} statements` : `${who} wrote a statement`,
      account: `${who} made an account${tail}`, checkout: `${who} opened checkout`, leader: "A leader opened a story sent to them",
      paid: `${who} paid ${row.currency === "aud" ? "A$" : "NZ$"}${((row.amount ?? 0) / 100).toFixed((row.amount ?? 0) % 100 ? 2 : 0)}`, refused: `${who}’s card was refused`,
      tried_story: `Somebody new got a finished story${tail}`, tried_statement: `Somebody new got a finished statement${tail}`,
    }[row.k];
    return { key, at, href, text, tone };
  });
}

/** Payers by where they are, with what they pay a month: the money already on Today, split. */
export function payersByMoney(money: MoneyFacts | null, audToNzd: number) {
  return money ? { nz: Math.round(money.nzd / 100), au: Math.round((money.aud * audToNzd) / 100) } : null;
}
