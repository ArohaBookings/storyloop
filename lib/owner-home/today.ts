import { getPlanByKey, normalizePlanKey } from "@/lib/plans";
import { stuckTeams, teamStep, TEAM_STEP_WORDS } from "./centres";
import type { HealthLine } from "./health";
import type { MoneySummary } from "./money";
import type { SearchView } from "./search";
import type { CentreFacts, MoneyFacts, PeopleFacts } from "./types";
import { ago, charged, count, day, nzd, people as peopleWords, things, until } from "./words";

/**
 * The one sentence about the business, and the one thing to do today. Pure.
 *
 * The order is most money first, and it is fixed on purpose so the owner can
 * learn it: money already owed, money about to be lost, somebody deciding right
 * now, a team, a warm new writer, search, then a job. The one exception goes
 * above everything: if stories cannot be written, nothing else matters.
 */

export type TodayItem = {
  key: string;
  rank: number;
  /** Tie-break inside a rank: the monthly NZ$ at stake. */
  worth: number;
  title: string;
  why: string;
  action: string;
  href: string;
};

export type TodayInput = {
  now: number; audToNzd: number;
  money: MoneyFacts | null; people: PeopleFacts | null; centres: CentreFacts | null; search: SearchView | null; health: HealthLine[] | null;
};

const user = (id: string) => `/admin/users/${id}`;

export function todayItems(input: TodayInput): TodayItem[] {
  const { now } = input;
  const items: TodayItem[] = [];
  const add = (item: TodayItem) => items.push(item);
  const worthOf = (amount: number | null, currency: string | null, plan: string) =>
    amount == null ? getPlanByKey(normalizePlanKey(plan)).price.NZD : (amount / 100) * (currency === "aud" ? input.audToNzd : 1);

  // 0. The product itself is down for somebody.
  for (const line of input.health ?? []) if (!line.ok && line.urgent && (line.key === "writer" || line.key === "payments")) {
    add({ key: line.key, rank: 0, worth: 0, title: line.key === "writer" ? "Stories are failing" : "Stripe's news is not getting through", why: line.words, action: "See what is wrong", href: line.href });
  }

  // 1. A payment failed and is still unpaid.
  for (const p of input.money?.refused.unpaid_list ?? []) {
    const last = input.money!.refused.list.find((r) => r.id === p.id);
    add({ key: `unpaid:${p.id}`, rank: 1, worth: worthOf(p.amount, p.currency, p.plan), title: `${p.name}'s card was refused`,
      why: `${charged(p.amount, p.currency)} a month is unpaid${last ? `, last tried ${ago(last.at, now)}` : ""}. ${p.status === "past_due" ? "Stripe tries again by itself." : "Stripe has stopped trying, so nothing more happens unless they add a card."}`, action: "Open their page", href: user(p.id) });
  }

  // 2. A payer renews within three days and has gone quiet.
  for (const r of input.money?.renewals ?? []) {
    if (!r.quiet || Date.parse(r.at) - now > 3 * 86_400_000) continue;
    add({ key: `renews:${r.id}`, rank: 2, worth: worthOf(r.amount, r.currency, r.plan), title: `${r.name} renews ${until(r.at, now)} and has gone quiet`,
      why: `${charged(r.amount, r.currency)} on ${day(r.at)}. Last wrote: ${ago(r.last_wrote, now)}. Last here: ${ago(r.last_here, now)}.`, action: "Open their page", href: user(r.id) });
  }

  // 3. Somebody saw the price in the last day and left.
  for (const p of input.people?.price_today ?? []) {
    add({ key: `price:${p.id}`, rank: 3, worth: (p.pressed ? 2 : 1) * getPlanByKey("educator").price.NZD, title: p.pressed ? `${p.name} opened checkout and left` : `${p.name} met the price and left`,
      why: `${ago(p.at, now) === "today" ? "Today" : "Yesterday"}, after ${things(p.stories, "story", "stories")}.`, action: "See what they did", href: user(p.id) });
  }

  // 4. A leader opened or answered a story, or a team has got stuck.
  const team = getPlanByKey("centre_starter").price.NZD;
  for (const o of input.centres?.opened_now ?? []) {
    add({ key: `leader:${o.id}:${o.at}`, rank: 4, worth: team * (o.answered_at ? 2 : 1), title: o.answered_at ? `A leader answered ${o.name}'s story` : `A leader opened ${o.name}'s story`,
      why: `${ago(o.answered_at ?? o.at, now)}. A leader who reads one is the start of a team.`, action: "Open the educator's page", href: user(o.id) });
  }
  for (const t of stuckTeams(input.centres?.teams ?? [], now)) {
    add({ key: `team:${t.id}`, rank: 4, worth: team * 1.5, title: `${t.name}'s team is stuck`, why: `${TEAM_STEP_WORDS[teamStep(t).step]}. Started ${ago(t.created_at, now)}.`, action: "Open the leader's page", href: user(t.owner_id) });
  }

  // 5. A new account wrote two stories and stopped.
  for (const p of input.people?.stopped_at_two ?? []) {
    add({ key: `two:${p.id}`, rank: 5, worth: 0, title: `${p.name} wrote two stories and stopped`, why: `The last was ${ago(p.at, now)}. People who write three are the ones who pay.`, action: "See what they did", href: user(p.id) });
  }

  // 6. A search page fell more than the rest of the site did.
  const fell = input.search?.fell[0];
  if (fell) add({ key: `search:${fell.path}`, rank: 6, worth: fell.expected - fell.now, title: `${fell.path} lost its Google clicks`, why: `${count(fell.now)} in 28 days. Moving with the rest of the site it would have had about ${Math.round(fell.expected)}.`, action: "Open the page", href: fell.path });

  // 7. A job did not run, or the search numbers are old.
  for (const line of input.health ?? []) if (!line.ok && (line.key.startsWith("job-") || line.key === "emails")) {
    add({ key: line.key, rank: 7, worth: line.key === "emails" ? 2 : 1, title: line.key === "emails" ? "Emails are not going out" : `${line.label}: the job did not run`, why: line.words, action: "See the job", href: line.href });
  }
  if (input.search?.lastDay && input.search.old) {
    add({ key: "search-old", rank: 7, worth: 0, title: "The search numbers are old", why: `The last reading is for ${day(`${input.search.lastDay}T12:00:00Z`)}. The daily run saves a new one.`, action: "See search", href: "/admin#search" });
  }

  return items.sort((a, b) => a.rank - b.rank || b.worth - a.worth || a.key.localeCompare(b.key));
}

/** One sentence: who pays and writes, what a month is worth, and who signed up this week. */
export function businessSentence(money: MoneySummary | null, people: PeopleFacts | null): string {
  const parts: string[] = [];
  if (money) {
    const moved = money.weekAgo ? money.now - money.weekAgo.nzd : null;
    const change = moved == null ? "" : Math.abs(moved) < 1 ? ", no change this week" : `, ${moved > 0 ? "up" : "down"} ${nzd(Math.abs(moved))} this week`;
    parts.push(money.payers ? `${count(money.payers)} paying, ${money.writing ? count(money.writing) : "none"} of them writing, ${nzd(money.now)} a month${change}.` : `Nobody is paying yet${change}.`);
  }
  if (people) {
    const s = people.signups;
    parts.push(s.d7 ? `${peopleWords(s.d7)} signed up in 7 days, ${s.d7_wrote ? count(s.d7_wrote) : "none"} wrote a story.` : "Nobody signed up in 7 days.");
  }
  return parts.join(" ") || "The numbers could not be read just now.";
}
