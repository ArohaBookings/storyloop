import { MRR_GOAL_NZD } from "@/lib/mrr";
import { getPlanByKey } from "@/lib/plans";
import type { Release } from "./releases";
import type { MoneyFacts } from "./types";

/** Money on the owner's page: what it is now, where it is heading, and what would close the gap. Pure. */

const DAY = 86_400_000;
const WEEK = 7 * DAY;

/** The nearer goal: NZ$5,000 a month by 30 June 2027 (Leo, 24 Nov 2026). The far one is MRR_GOAL_NZD, with no date. */
export const NEAR_GOAL = { nzd: 5_000, by: "2027-06-30T23:59:59+12:00" };
export const FAR_GOAL = { nzd: MRR_GOAL_NZD, by: null };

export type MoneyPoint = { at: number; nzd: number; payers: number };

export type MoneySummary = {
  now: number; payers: number; writing: number; teams: number;
  /** A month and a week ago; null while the payment log is too young to say. */
  monthAgo: MoneyPoint | null; weekAgo: MoneyPoint | null;
  points: MoneyPoint[];
  releases: Array<Release & { nzd: number | null; payers: number | null }>;
  /** Came in, less what was handed back. */
  collected: { nzd: number; charges: number; refunded: number };
};

const toNzd = (nzdCents: number, audCents: number, rate: number) => (nzdCents + audCents * rate) / 100;

export function moneySummary(facts: MoneyFacts, options: { now: number; audToNzd: number; releases: Release[] }): MoneySummary {
  const { now, audToNzd } = options;
  const current = toNzd(facts.nzd, facts.aud, audToNzd);
  const past = facts.history.map((h) => ({ at: Date.parse(h.d), nzd: toNzd(h.nzd, h.aud, audToNzd), payers: h.payers })).filter((p) => p.at < now - DAY);
  // The last point is what is being paid now, not the log's version of it.
  const points = [...past, { at: now, nzd: current, payers: facts.payers }];
  const nearest = (at: number, within: number) => {
    const best = [...past].sort((a, b) => Math.abs(a.at - at) - Math.abs(b.at - at))[0];
    return best && Math.abs(best.at - at) <= within ? best : null;
  };
  const first = points[0]?.at ?? now;
  return {
    now: current, payers: facts.payers, writing: facts.writing_30, teams: facts.teams, points,
    monthAgo: nearest(now - 30.4 * DAY, 4 * DAY), weekAgo: nearest(now - WEEK, 4 * DAY),
    releases: options.releases.filter((r) => Date.parse(r.at) >= first && Date.parse(r.at) <= now).map((r) => {
      const at = nearest(Date.parse(r.at), 4 * DAY);
      return { ...r, nzd: at?.nzd ?? null, payers: at?.payers ?? null };
    }),
    collected: {
      nzd: facts.collected.reduce((sum, c) => sum + (c.currency === "aud" ? c.total * audToNzd : c.total), 0) / 100,
      charges: facts.collected.reduce((sum, c) => sum + c.charges, 0),
      refunded: facts.collected.reduce((sum, c) => sum + (c.refunded ?? 0) * (c.currency === "aud" ? audToNzd : 1), 0) / 100,
    },
  };
}

export type Road = {
  goal: number; by: number | null; gap: number;
  /** New payers less lost ones, a week, over the last eight weeks. */
  pacePerWeek: number; new56: number; lost56: number;
  /** Monthly revenue on the goal's date if the last eight weeks simply carry on. */
  landsAt: number | null;
  /** Payers a week needed from today, at the Educator price. */
  needPerWeek: number | null;
  /** Three ways to close the gap, each enough by itself. */
  ways: { educators: number; teams: number; mix: { teams: number; educators: number } };
};

export function roadTo(goal: { nzd: number; by: string | null }, facts: MoneyFacts, currentNzd: number, now: number): Road {
  const educator = getPlanByKey("educator").price.NZD;
  const team = getPlanByKey("centre_starter").price.NZD;
  const gap = Math.max(0, goal.nzd - currentNzd);
  const by = goal.by ? Date.parse(goal.by) : null;
  const weeks = by ? Math.max(0, (by - now) / WEEK) : null;
  const pacePerWeek = (facts.first_payments.d56 - facts.lost_counts.d56) / 8;
  const each = facts.payers ? currentNzd / facts.payers : educator;
  // The mix: teams carry about two thirds of the gap, single educators the rest.
  const mixTeams = Math.floor((gap * 2) / 3 / team);
  return {
    goal: goal.nzd, by, gap, pacePerWeek, new56: facts.first_payments.d56, lost56: facts.lost_counts.d56,
    landsAt: weeks == null ? null : Math.max(0, currentNzd + pacePerWeek * weeks * each),
    needPerWeek: weeks ? gap / educator / weeks : null,
    ways: { educators: Math.ceil(gap / educator), teams: Math.ceil(gap / team), mix: { teams: mixTeams, educators: Math.ceil((gap - mixTeams * team) / educator) } },
  };
}

/** Stripe's refusal codes in plain words (the build that stores them: stripe_webhook_events.decline_reason). */
const REFUSALS: Record<string, string> = {
  insufficient_funds: "not enough money in the account that day",
  expired_card: "the card has expired",
  card_declined: "the bank said no without a reason",
  generic_decline: "the bank said no without a reason",
  do_not_honor: "the bank said no without a reason",
  authentication_required: "the bank wants them to confirm it is them",
  incorrect_cvc: "the security number was wrong",
  lost_card: "the card was reported lost",
  stolen_card: "the card was reported stolen",
  processing_error: "a fault at the bank, worth another try",
  transaction_not_allowed: "the card does not allow this kind of payment",
};
export const refusalWords = (code: string | null) => (code ? REFUSALS[code] ?? code.replace(/_/g, " ") : "reason not recorded");
