import { SEASON_PUSH_ON } from "@/lib/build-switches";
import type { YearBoard } from "@/lib/year-board";

/**
 * End-of-year summaries (F7, 3 Dec 2026, switch SEASON_PUSH_ON): the push to
 * get every child's summary drafted before the break. Nothing here writes
 * anything: it decides when the dashboard shows the season card and which
 * child is next. The drafter itself (lib/child-statement.ts) is unchanged.
 *
 * The season runs 1 November to 20 December inclusive, in the educator's own
 * zone (New Zealand by default; Australian zones from her framework).
 */
export const SEASON_START = { month: 11, day: 1 };
export const SEASON_END = { month: 12, day: 20 };
/** The card shows once she has at least this many children on her list. */
export const SEASON_MIN_CHILDREN = 3;

/** The month and day it is now in a zone. Pure. */
function monthDay(now: Date, timeZone: string) {
  const parts = new Intl.DateTimeFormat("en-NZ", { timeZone, month: "numeric", day: "numeric" }).formatToParts(now);
  const get = (type: string) => Number(parts.find((part) => part.type === type)?.value ?? 0);
  return { month: get("month"), day: get("day") };
}

/** True from 1 November to 20 December in her zone. Pure. */
export function inSummarySeason(now: Date = new Date(), timeZone = "Pacific/Auckland"): boolean {
  let zone = timeZone;
  try {
    new Intl.DateTimeFormat("en-NZ", { timeZone: zone });
  } catch {
    zone = "Pacific/Auckland";
  }
  const { month, day } = monthDay(now, zone);
  const value = month * 100 + day;
  return value >= SEASON_START.month * 100 + SEASON_START.day && value <= SEASON_END.month * 100 + SEASON_END.day;
}

/** Her zone from her default framework: Australian frameworks use Sydney, the rest Auckland. Pure. */
export function seasonZoneFor(framework: string | null | undefined): string {
  return framework && /^(EYLF|VEYLDF|QKLG|AU)/i.test(framework) ? "Australia/Sydney" : "Pacific/Auckland";
}

export type SeasonCardFacts = { ready: number; children: number };

/** What the dashboard's season card shows, or null for no card. Pure. */
export function seasonCard(
  board: Pick<YearBoard, "ready" | "children">,
  now: Date = new Date(),
  timeZone = "Pacific/Auckland",
  on: boolean = SEASON_PUSH_ON,
): SeasonCardFacts | null {
  if (!on || board.children < SEASON_MIN_CHILDREN || !inSummarySeason(now, timeZone)) return null;
  return { ready: Math.min(500, board.ready), children: Math.min(500, board.children) };
}

/** The card's words. Pure. */
export function seasonCardLine(facts: SeasonCardFacts): string {
  if (facts.ready === 0) return `End-of-year summaries: none of your ${facts.children} children has 3 stories yet. Start with whoever needs one.`;
  return `End-of-year summaries: ${facts.ready} of your ${facts.children} children ${facts.ready === 1 ? "is" : "are"} ready.`;
}

/**
 * The next child ready for a summary after this one, in the board's order
 * (profiled children only, not thin), wrapping to the start; null when this
 * is the only one. Pure.
 */
export function nextReadyChild(board: Pick<YearBoard, "rows">, currentId: string): { id: string; name: string; readyLeft: number } | null {
  const ready = board.rows.filter((row): row is typeof row & { id: string } => Boolean(row.id) && !row.thin);
  const others = ready.filter((row) => row.id !== currentId);
  if (others.length === 0) return null;
  const at = ready.findIndex((row) => row.id === currentId);
  const next = at < 0 ? others[0] : ready[(at + 1) % ready.length];
  return { id: next.id, name: (next.name ?? "").trim().split(/\s+/)[0] ?? "", readyLeft: Math.min(500, others.length) };
}
