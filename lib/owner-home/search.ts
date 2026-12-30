import { publicPath, sitePath } from "@/lib/marketing-mcp";
import { daysBetween } from "./words";

/**
 * Search numbers: cleaned on the way in (record_search_numbers on the marketing
 * MCP) and read on the way out (the owner's page and search_scoreboard). Pure.
 *
 * The site cannot read Search Console or Bing itself, so a reading is only as
 * fresh as the last run that saved one. Every place that shows a number also
 * shows its date.
 */

export const ENGINES = ["google", "bing", "ai_answers"] as const;
export type Engine = (typeof ENGINES)[number];
export const SEARCH_COUNTRIES = ["ALL", "NZ", "AU"] as const;
export type SearchCountry = (typeof SEARCH_COUNTRIES)[number];

export type PageLine = { path: string; clicks: number; impressions: number; position: number | null };
export type QueryLine = { query: string; clicks: number; impressions: number; position: number | null };
export type TargetLine = { query: string; country: "NZ" | "AU"; position: number | null; page: string | null; cited: boolean | null };

export type SearchRow = {
  day: string; engine: Engine; country: SearchCountry; window_days: 7 | 28;
  clicks: number | null; impressions: number | null; ctr: number | null; position: number | null; ai_clicks: number | null; right_clicks: number | null;
  asked: number | null; named: number | null; indexed: number | null; not_indexed: number | null;
  top_pages: PageLine[]; top_queries: QueryLine[]; target_positions: TargetLine[]; waiting_pages: string[];
};

/** A weekly run can miss a week; after this the page says the numbers are old. */
export const OLD_AFTER_DAYS = 8;
const MAX = { top_pages: 60, top_queries: 60, target_positions: 40, waiting_pages: 60 };

const whole = (v: unknown, max = 50_000_000) => (typeof v === "number" && Number.isInteger(v) && v >= 0 && v <= max ? v : null);
const place = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && v >= 1 && v <= 1000 ? Math.round(v * 100) / 100 : null);

/** What somebody typed into a search box, with nothing in it that could point to a person. */
export function cleanQuery(value: unknown): string | null {
  const text = typeof value === "string" ? value.replace(/\s+/g, " ").trim().slice(0, 120) : "";
  if (!text || /@|https?:|\d[\d\s-]{6,}/.test(text)) return null;
  return text;
}

function lines<T>(value: unknown, max: number, clean: (row: Record<string, unknown>) => T | null, problems: string[], name: string): T[] {
  if (value === undefined) return [];
  if (!Array.isArray(value)) { problems.push(`${name}: a list`); return []; }
  if (value.length > max) problems.push(`${name}: at most ${max}`);
  const out: T[] = [];
  let dropped = 0;
  for (const row of value.slice(0, max)) {
    const cleaned = row && typeof row === "object" && !Array.isArray(row) ? clean(row as Record<string, unknown>) : null;
    if (cleaned) out.push(cleaned); else dropped += 1;
  }
  if (dropped) problems.push(`${name}: ${dropped} not understood (each needs its own fields; paths on storyloop.space only; no addresses or phone numbers in a search)`);
  return out;
}

const pagePath = (v: unknown) => { const p = sitePath(v); return p ? publicPath(p) : null; };

/**
 * One reading, checked. Anything wrong refuses the whole reading, so a bad
 * copy never half-lands; ctr is worked out here, never taken on trust.
 */
export function cleanReading(args: Record<string, unknown>, today: string): { ok: true; row: SearchRow } | { ok: false; problems: string[] } {
  const problems: string[] = [];
  const day = typeof args.day === "string" && /^\d{4}-\d{2}-\d{2}$/.test(args.day) && !Number.isNaN(Date.parse(args.day)) ? args.day : "";
  const age = day ? (Date.parse(today) - Date.parse(day)) / 86_400_000 : NaN;
  if (!day) problems.push("day: the last day the numbers cover, like 2026-12-19");
  else if (age < 0) problems.push("day: is in the future");
  else if (age > 400) problems.push("day: is more than 400 days ago");
  const engine = ENGINES.find((e) => e === args.engine);
  if (!engine) problems.push(`engine: one of ${ENGINES.join(", ")}`);
  const country = SEARCH_COUNTRIES.find((c) => c === (args.country ?? "ALL"));
  if (!country) problems.push(`country: one of ${SEARCH_COUNTRIES.join(", ")}`);
  const window = args.window_days ?? 7;
  if (window !== 7 && window !== 28) problems.push("window_days: 7 or 28");

  const number = (key: string, max?: number) => {
    if (args[key] === undefined || args[key] === null) return null;
    const value = whole(args[key], max);
    if (value === null) problems.push(`${key}: a whole number, 0 or more`);
    return value;
  };
  const clicks = number("clicks"), impressions = number("impressions"), ai_clicks = number("ai_clicks"), right_clicks = number("right_clicks");
  const asked = number("asked", 200), named = number("named", 200), indexed = number("indexed"), not_indexed = number("not_indexed");
  const position = args.position == null ? null : place(args.position);
  if (args.position != null && position === null) problems.push("position: from 1 to 1000");
  if (clicks !== null && impressions !== null && clicks > impressions) problems.push("clicks: more than impressions");
  if (engine === "google" && clicks !== null && ai_clicks !== null && ai_clicks > clicks) problems.push("ai_clicks: more than clicks");
  if (clicks !== null && right_clicks !== null && right_clicks > clicks) problems.push("right_clicks: more than clicks");
  if (asked !== null && named !== null && named > asked) problems.push("named: more than asked");
  if (engine === "ai_answers" && (asked === null || named === null)) problems.push("ai_answers: needs asked and named");
  if ((engine === "google" || engine === "bing") && [clicks, impressions, ai_clicks].every((v) => v === null)) problems.push(`${engine}: needs clicks and impressions`);

  const top_pages = lines<PageLine>(args.top_pages, MAX.top_pages, (r) => {
    const path = pagePath(r.path), c = whole(r.clicks), i = whole(r.impressions);
    return path && c !== null && i !== null && c <= i ? { path, clicks: c, impressions: i, position: place(r.position) } : null;
  }, problems, "top_pages");
  const top_queries = lines<QueryLine>(args.top_queries, MAX.top_queries, (r) => {
    const query = cleanQuery(r.query), c = whole(r.clicks), i = whole(r.impressions);
    return query && c !== null && i !== null && c <= i ? { query, clicks: c, impressions: i, position: place(r.position) } : null;
  }, problems, "top_queries");
  const target_positions = lines<TargetLine>(args.target_positions, MAX.target_positions, (r) => {
    const query = cleanQuery(r.query);
    const where = r.country === "NZ" || r.country === "AU" ? r.country : null;
    return query && where ? { query, country: where, position: place(r.position), page: pagePath(r.page), cited: typeof r.cited === "boolean" ? r.cited : null } : null;
  }, problems, "target_positions");
  const waiting_pages = lines<string>(Array.isArray(args.waiting_pages) ? args.waiting_pages.map((path) => ({ path })) : args.waiting_pages, MAX.waiting_pages, (r) => pagePath(r.path), problems, "waiting_pages");

  if (problems.length || !engine || !country) return { ok: false, problems };
  return {
    ok: true,
    row: {
      day, engine, country, window_days: window as 7 | 28, clicks, impressions, ctr: clicks !== null && impressions ? Math.round((clicks / impressions) * 100_000) / 100_000 : null,
      position, ai_clicks, right_clicks, asked, named, indexed, not_indexed, top_pages, top_queries, target_positions, waiting_pages: [...new Set(waiting_pages)],
    },
  };
}

/** A number ten times the last one, or a tenth of it, is more often a copying slip than news. Asks to be looked at again. */
export function looksWrong(row: SearchRow, previous: Pick<SearchRow, "clicks" | "impressions"> | null): string[] {
  const out: string[] = [];
  for (const key of ["clicks", "impressions"] as const) {
    const now = row[key], was = previous?.[key];
    if (now == null || was == null || Math.max(now, was) < 50) continue;
    if (now >= was * 10 || now * 10 <= was) out.push(`${key} ${now} against ${was} last time`);
  }
  return out;
}

export type SearchWeek = { week: string; day: string; clicks: number; right: number | null; impressions: number | null; position: number | null; ai: number | null };

const weekOf = (date: string) => {
  const at = new Date(`${date}T00:00:00Z`);
  at.setUTCDate(at.getUTCDate() - ((at.getUTCDay() + 6) % 7));
  return at.toISOString().slice(0, 10);
};

/** One point a week: the week's last seven-day Google reading. */
export function weeklySearch(rows: SearchRow[]): SearchWeek[] {
  const byWeek = new Map<string, SearchRow>();
  for (const row of rows) {
    if (row.engine !== "google" || row.country !== "ALL" || row.window_days !== 7 || row.clicks == null) continue;
    const kept = byWeek.get(weekOf(row.day));
    if (!kept || kept.day < row.day) byWeek.set(weekOf(row.day), row);
  }
  return [...byWeek.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([week, r]) => ({ week, day: r.day, clicks: r.clicks!, right: r.right_clicks, impressions: r.impressions, position: r.position, ai: r.ai_clicks }));
}

export function latest(rows: SearchRow[], match: Partial<Pick<SearchRow, "engine" | "country" | "window_days">>, before?: string): SearchRow | null {
  return rows.filter((r) => (Object.keys(match) as Array<keyof typeof match>).every((k) => r[k] === match[k]) && (!before || r.day < before)).sort((a, b) => b.day.localeCompare(a.day))[0] ?? null;
}

const minusDays = (date: string, days: number) => new Date(Date.parse(date) - days * 86_400_000).toISOString().slice(0, 10);

export type PageMove = { path: string; now: number; before: number; expected: number };

/**
 * Pages that rose or fell more than the whole site did. In late December every
 * page falls because services are closed, so each page is held against what it
 * would have had if it had simply moved with the rest; only a gap luck cannot
 * explain (1.96 square roots) counts.
 */
export function pageMoves(now: SearchRow | null, before: SearchRow | null): { rose: PageMove[]; fell: PageMove[] } {
  if (!now?.top_pages.length || !before?.top_pages.length) return { rose: [], fell: [] };
  const total = (r: SearchRow) => r.clicks ?? r.top_pages.reduce((n, p) => n + p.clicks, 0);
  const tide = total(before) ? total(now) / total(before) : 1;
  const was = new Map(before.top_pages.map((p) => [p.path, p.clicks]));
  const is = new Map(now.top_pages.map((p) => [p.path, p.clicks]));
  const moves = [...new Set([...was.keys(), ...is.keys()])].map((path) => ({ path, now: is.get(path) ?? 0, before: was.get(path) ?? 0, expected: (was.get(path) ?? 0) * tide }))
    .filter((m) => Math.max(m.now, m.expected) >= 5 && Math.abs(m.now - m.expected) >= 1.96 * Math.sqrt(m.now + m.expected));
  const size = (m: PageMove) => Math.abs(m.now - m.expected);
  return { rose: moves.filter((m) => m.now > m.expected).sort((a, b) => size(b) - size(a)), fell: moves.filter((m) => m.now < m.expected).sort((a, b) => size(b) - size(a)) };
}

export type TargetMove = TargetLine & { was: number | null | undefined; move: "up" | "down" | "same" | "new" };

/** Today's place for each search we want to win, and where it was a reading ago. One place either way is ordinary wobble. */
export function targetMoves(now: TargetLine[], before: TargetLine[]): TargetMove[] {
  const key = (t: TargetLine) => `${t.country}|${t.query.toLowerCase()}`;
  const was = new Map(before.map((t) => [key(t), t.position]));
  return now.map((t) => {
    const prev = was.has(key(t)) ? was.get(key(t)) ?? null : undefined;
    const a = t.position ?? 101, b = prev ?? 101;
    return { ...t, was: prev, move: prev === undefined ? "new" as const : a <= b - 2 ? "up" as const : a >= b + 2 ? "down" as const : "same" as const };
  }).sort((a, b) => (a.position ?? 999) - (b.position ?? 999) || a.query.localeCompare(b.query));
}

export type SearchView = {
  weeks: SearchWeek[]; month: SearchRow | null; monthBefore: SearchRow | null; nz: SearchRow | null; au: SearchRow | null;
  bing: SearchRow | null; answers: SearchRow | null; answersBefore: SearchRow | null;
  targets: TargetMove[]; targetsDay: string | null; rose: PageMove[]; fell: PageMove[];
  waiting: string[]; index: { day: string; indexed: number | null; notIndexed: number | null } | null;
  lastDay: string | null; ageDays: number | null; old: boolean;
};

export function searchView(rows: SearchRow[], now: number): SearchView {
  const google = rows.filter((r) => r.engine === "google");
  const month = latest(google, { country: "ALL", window_days: 28 });
  const monthBefore = month ? latest(google, { country: "ALL", window_days: 28 }, minusDays(month.day, 20)) : null;
  const withTargets = rows.filter((r) => r.target_positions.length).sort((a, b) => b.day.localeCompare(a.day));
  const targetsNow = withTargets[0] ?? null;
  const targetsBefore = targetsNow ? withTargets.find((r) => r.day < minusDays(targetsNow.day, 4)) ?? null : null;
  const answers = latest(rows, { engine: "ai_answers" });
  const withIndex = google.filter((r) => r.indexed != null || r.waiting_pages.length).sort((a, b) => b.day.localeCompare(a.day))[0] ?? null;
  const last = [...google].sort((a, b) => b.day.localeCompare(a.day))[0] ?? null;
  const ageDays = last ? daysBetween(Date.parse(`${last.day}T00:00:00+12:00`), now) : null;
  return {
    weeks: weeklySearch(rows), month, monthBefore, nz: latest(google, { country: "NZ", window_days: 28 }), au: latest(google, { country: "AU", window_days: 28 }),
    bing: latest(rows, { engine: "bing" }), answers, answersBefore: answers ? latest(rows, { engine: "ai_answers" }, answers.day) : null,
    targets: targetMoves(targetsNow?.target_positions ?? [], targetsBefore?.target_positions ?? []), targetsDay: targetsNow?.day ?? null,
    ...pageMoves(month, monthBefore), waiting: withIndex?.waiting_pages ?? [],
    index: withIndex ? { day: withIndex.day, indexed: withIndex.indexed, notIndexed: withIndex.not_indexed } : null,
    lastDay: last?.day ?? null, ageDays, old: ageDays == null || ageDays > OLD_AFTER_DAYS,
  };
}
