import { USED, type Used } from "@/lib/app/used";
import { centresInWords, isUsing, TEAM_GOAL, TEAM_STEP_WORDS, teamLine, teamStep } from "@/lib/owner-home/centres";
import { healthLines } from "@/lib/owner-home/health";
import { readAt, type OwnerHome } from "@/lib/owner-home/load";
import { FAR_GOAL, moneySummary, NEAR_GOAL, roadTo } from "@/lib/owner-home/money";
import {
  ageBars, clockGrid, clockInWords, cohortRows, cohortsInWords, deviceBars, feedLines, frameworkBars, inputBars, pageName, payersByMoney, sourceRows, sourcesInWords, weekTiles, whatTheyDo,
} from "@/lib/owner-home/numbers";
import { payerState, rankLikely, sortPayers, usesInWords } from "@/lib/owner-home/people";
import { searchView } from "@/lib/owner-home/search";
import { businessSentence, todayItems, type TodayItem } from "@/lib/owner-home/today";
import { compareCounts, count, day, moment, nzd, people, plainDay, seasonLine, things, until } from "@/lib/owner-home/words";
import { getPlanByKey, normalizePlanKey } from "@/lib/plans";

/**
 * The owner's page in the iPhone app (29 December 2026): the website's own
 * numbers and its own rules for reading them (lib/owner-home), put into one
 * answer the phone can draw. Counts, first names and ids only. Pure.
 */

type Spans = { d7: number; d28: number; ever: number };
/** What public.owner_app() counts: phones with no account yet, people who write, joined or bought in the app, and what they use. */
export type AppFacts = { phones: Spans; stories: Spans; people: Spans; joined: Spans; plans: Array<{ plan: string; status: string; n: number }>; uses?: Array<{ e: string; people: number; times: number }> };

const capital = (words: string) => words.charAt(0).toUpperCase() + words.slice(1);
const planName = (plan: string) => getPlanByKey(normalizePlanKey(plan)).name;
const FIVE = 5;

/** Where a line of today's list opens in the app: the person it is about, or the part of the page that says more. */
function goTo(item: TodayItem): { to: "person"; id: string } | { to: "health" | "search" } {
  const id = item.href.match(/^\/admin\/users\/([\w-]+)$/)?.[1];
  return id ? { to: "person", id } : { to: item.key.startsWith("search") ? "search" : "health" };
}

const moved = (now: number, before: number | undefined, over: string) =>
  before === undefined ? null : Math.abs(now - before) < 1 ? `No change ${over}` : `${now > before ? "Up" : "Down"} ${nzd(Math.abs(now - before))} ${over}`;

function moneyPart(home: OwnerHome) {
  if (!home.money.ok) return { summary: null, money: null };
  const facts = home.money.data;
  const summary = moneySummary(facts, home);
  const goal = (one: { nzd: number; by: string | null }) => {
    const road = roadTo(one, facts, summary.now, home.now);
    const ways = `${things(road.ways.educators, "more educator")}, or ${things(road.ways.teams, "centre")}`;
    const words = !road.gap ? "Reached."
      : road.needPerWeek === null ? `${nzd(road.gap)} to go: ${ways}.`
        : `${nzd(road.gap)} to go by ${day(one.by)}: ${ways}. That is about ${road.needPerWeek.toFixed(1)} new payers a week. The last eight weeks brought ${road.pacePerWeek.toFixed(1)}.`;
    return { name: `${nzd(one.nzd)} a month`, nzd: one.nzd, by: one.by?.slice(0, 10) ?? null, share: Math.round(Math.min(summary.now / one.nzd, 1) * 1000) / 1000, words };
  };
  const { collected } = summary;
  return {
    summary,
    money: {
      nzd: Math.round(summary.now), payers: summary.payers, writing: summary.writing, teams: summary.teams,
      week: moved(summary.now, summary.weekAgo?.nzd, "this week"),
      month: moved(summary.now, summary.monthAgo?.nzd, "in a month"),
      points: summary.points.map((point) => ({ at: new Date(point.at).toISOString(), nzd: Math.round(point.nzd), payers: point.payers })),
      goals: [goal(NEAR_GOAL), goal(FAR_GOAL)],
      collected: `${nzd(collected.nzd)} came in over the last 30 days, from ${things(collected.charges, "payment")}.${collected.refunded ? ` ${nzd(collected.refunded)} of it was handed back.` : ""}`,
      places: payersByMoney(facts, home.audToNzd)!,
    },
  };
}

const APP_PLAN_WORDS: Record<string, string> = { trialing: "in their free week", active: "paying", grace: "payment late", retry: "payment late" };
function appPart(app: AppFacts | null) {
  if (!app) return null;
  const bought = app.plans.reduce((n, one) => n + one.n, 0);
  const quiet = !app.phones.ever && !app.people.ever && !app.joined.ever && !bought;
  return {
    words: quiet ? "Nobody has used the app yet."
      : `${things(app.phones.d28, "phone")} wrote a first story in 28 days. ${people(app.joined.d28)} joined in the app, and ${count(bought)} ${bought === 1 ? "has" : "have"} a plan from the App Store.`,
    phones: app.phones, stories: app.stories, people: app.people, joined: app.joined,
    plans: app.plans.map((one) => ({ name: planName(one.plan), words: APP_PLAN_WORDS[one.status] ?? one.status, n: one.n })),
    uses: (app.uses ?? []).flatMap(({ e, people: n, times }) => (Object.hasOwn(USED, e) ? [{ name: USED[e as Used], people: n, times }] : [])),
  };
}

function searchPart(home: OwnerHome) {
  const view = home.search.ok ? searchView(home.search.data, home.now) : null;
  if (!view) return { view, search: null };
  const last = view.weeks[view.weeks.length - 1];
  const { answers } = view;
  const google = last ? `Google brought ${people(last.clicks)} in the week to ${plainDay(last.day)}${last.right === null ? "" : `, ${count(last.right)} of them to pages for people who pay`}.` : "";
  const asked = answers?.asked && answers.named !== null ? `${count(answers.named)} of the ${count(answers.asked)} questions put to AI assistants on ${plainDay(answers.day)} named StoryLoop.` : "";
  return {
    view,
    search: {
      words: [google, asked].filter(Boolean).join(" ") || "No reading yet.",
      // A line without its number cannot be drawn, and one of them would keep the whole page from opening.
      weeks: view.weeks.slice(-26).filter((one) => one.right !== null).map((one) => ({ week: one.week, clicks: one.clicks, right: one.right })),
      queries: (view.month?.top_queries ?? []).filter((one) => one.position !== null).slice(0, 8).map((one) => ({ query: one.query, clicks: one.clicks, position: one.position })),
      pages: (view.month?.top_pages ?? []).filter((one) => one.position !== null).slice(0, 8).map((one) => ({ name: pageName(one.path), clicks: one.clicks, position: one.position })),
    },
  };
}

export function ownerPage(home: OwnerHome, app: AppFacts | null) {
  const { now, audToNzd } = home;
  const { summary, money } = moneyPart(home);
  const { view, search } = searchPart(home);
  const who = home.people.ok ? home.people.data : null;
  const centres = home.centres.ok ? home.centres.data : null;
  const lines = home.health.ok ? healthLines(home.health.data, now) : null;
  const numbers = home.numbers.ok ? home.numbers.data : null;
  const items = todayItems({ now, audToNzd, money: home.money.ok ? home.money.data : null, people: who, centres, search: view, health: lines });
  const wrong = lines?.filter((line) => !line.ok).length ?? 0;
  const clock = numbers && clockGrid(numbers);
  const stay = numbers && cohortRows(numbers);
  const sources = numbers && sourceRows(numbers);
  const uses = numbers && whatTheyDo(numbers);

  return {
    readAt: readAt(home),
    missing: ([["money", home.money.ok], ["people", home.people.ok], ["centres", home.centres.ok], ["health", home.health.ok], ["search", home.search.ok], ["this week", home.numbers.ok], ["what just happened", home.feed.ok], ["the app", app !== null]] as const)
      .filter(([, ok]) => !ok).map(([name]) => name),
    sentence: businessSentence(summary, who),
    season: seasonLine(now),
    today: items.slice(0, FIVE).map((item) => ({ key: item.key, title: item.title, why: capital(item.why), action: item.action, go: goTo(item) })),
    todayMore: Math.max(items.length - FIVE, 0),
    money,
    week: (numbers ? weekTiles(numbers, audToNzd, view?.weeks ?? null) : []).map(({ key, name, value, before, bars, money: isMoney, note }) => ({
      key, name, value, before, bars, money: Boolean(isMoney),
      words: before === null ? (note ? `in ${note}` : "") : isMoney ? `${nzd(before)} by this time last week` : compareCounts(value, before).words,
    })),
    payers: sortPayers(who?.payers ?? [], now).map((payer) => ({
      id: payer.id, name: payer.name, plan: planName(payer.plan), ...payerState(payer, now), uses: usesInWords(payer.uses), stories: payer.stories,
      renews: payer.renews ? `Renews ${until(payer.renews, now)}` : null,
    })),
    payersTotal: who?.payers_total ?? 0,
    likely: rankLikely(who?.likely ?? [], now).map((one) => ({ id: one.id, name: one.name, words: capital(one.why.words), stories: one.stories })),
    centres: centres && {
      words: centresInWords(centres, now), goal: TEAM_GOAL.teams, using: centres.teams.filter(isUsing).length, by: TEAM_GOAL.by.slice(0, 10),
      teams: centres.teams.map((team) => { const { step, index, of } = teamStep(team); return { id: team.id, ownerId: team.owner_id, name: team.name, words: TEAM_STEP_WORDS[step], line: teamLine(team, now), step: index, of }; }),
    },
    app: appPart(app),
    feed: feedLines(home.feed.ok ? home.feed.data : [], 20).map((line) => ({ key: line.key, at: line.at, when: moment(line.at, now), words: line.text, tone: line.tone, personId: line.href?.split("/").pop() ?? null })),
    health: lines && {
      ok: wrong === 0,
      words: wrong ? `${things(wrong, "thing")} ${wrong === 1 ? "needs" : "need"} a look.` : "Everything is working.",
      lines: [...lines].sort((a, b) => Number(a.ok) - Number(b.ok)).map((line) => ({ key: line.key, name: line.label, ok: line.ok, urgent: line.urgent, words: capital(line.words) })),
    },
    search,
    sources: sources && { words: sourcesInWords(sources), rows: sources.map(({ name, visits, tried, accounts, paid }) => ({ name, visits, tried, accounts, paid })) },
    writing: numbers && clock && { words: clockInWords(clock, numbers.days), cells: clock.cells, most: clock.most, how: inputBars(numbers.ways), curriculum: frameworkBars(numbers.ways), ages: ageBars(numbers.ways), device: deviceBars(numbers.ways) },
    stay: stay && { words: cohortsInWords(stay), rows: stay },
    uses: uses && { does: uses.does.slice(0, 10).map(({ name, people: n, times }) => ({ name, people: n, times })), trouble: uses.trouble.slice(0, 6).map(({ name, people: n, times }) => ({ name, people: n, times })) },
  };
}
