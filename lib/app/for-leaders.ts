import { answer } from "@/lib/app/answers";
import { withChild } from "@/lib/app/children";
import type { AppPerson } from "@/lib/app/guard";
import { frameworkOf } from "@/lib/app/over-time";
import { asRecord, asText, howMany, row, rows } from "@/lib/app/reading";
import { readServiceDay } from "@/lib/app/service-day";
import { lockedTool } from "@/lib/app/tools";
import { isBillingBlocked } from "@/lib/billing-access";
import { inTeamWindow, leaderTeamScopes, pickBriefStories, pickTeamViewScope, teamChildOfStory, teamViewScopes, type TeamScope } from "@/lib/centre-team";
import { getTeamContext, loadTeamChildren, loadTeamEvidence, type TeamContext, type TeamEvidence } from "@/lib/centre-team-server";
import { buildEvidencePack, evidenceStoryFromRow, type EvidenceStoryRow } from "@/lib/evidence-pack";
import { buildPlanningBoard } from "@/lib/planning-board";
import { hasFeatureAccess } from "@/lib/plans";
import { sampleCountryFor, sampleEvidence } from "@/lib/sample-team";
import { createAdminSupabase } from "@/lib/supabase/admin";
import { addDays, termSoFar } from "@/lib/terms";

/**
 * The pages a centre's leader opens (29 December 2026): planning, evidence and
 * value. What of the team they may read is decided where it always was, in
 * lib/centre-team.ts, and only that is asked for.
 */

// ---- Reading a team. The website's functions answer "nothing" when a read fails, so that nobody is ever shown too much. ----
// ---- Here "nothing" is checked before it is believed: an empty evidence pack in front of a reviewer is not a safe answer. ----

export async function readTeam({ user }: AppPerson): Promise<TeamContext> {
  const [team, member] = await Promise.all([
    getTeamContext(user.id),
    row(createAdminSupabase().from("centre_members").select("centre_id").eq("user_id", user.id).eq("status", "active").maybeSingle()),
  ]);
  if (member && !team.viewer) throw new Error("the team could not be read");
  if (team.access.kind === "team" && team.centre) {
    const others = await howMany(createAdminSupabase().from("centre_members").select("user_id", { count: "exact", head: true }).eq("centre_id", team.centre.id).eq("status", "active").neq("user_id", user.id));
    if (others !== team.otherMembers) throw new Error("the team's members could not be read");
  }
  return team;
}

export async function checkNoChildren(scope: TeamScope, children: unknown[]) {
  if (!children.length && (await howMany(createAdminSupabase().from("child_profiles").select("id", { count: "exact", head: true }).eq("user_id", scope.viewerId ?? scope.authorIds[0]))) > 0) throw new Error("the team's children could not be read");
}

async function readTeamEvidence(team: TeamContext, scope: TeamScope, since: string, dayOf: (instant: string) => string): Promise<TeamEvidence> {
  const evidence = await loadTeamEvidence(team, since, dayOf);
  await checkNoChildren(scope, evidence.children);
  if (!evidence.stories.length) {
    const saved = await rows<{ user_id: string; created_at: string }>(createAdminSupabase().from("stories").select("user_id, created_at").in("user_id", scope.authorIds).gte("created_at", since).limit(1000));
    if (saved.some((story) => inTeamWindow(scope, story.user_id, story.created_at))) throw new Error("the team's stories could not be read");
  }
  return evidence;
}

// ---- The planning board: counted, so it can show before any brief is asked for. ----

type BoardStory = { id: string; user_id: string; child_id: string | null; child_name: string | null; next_steps: string[] | null; metadata: unknown; location: string | null; created_at: string };
const BOARD_COLUMNS = "id, user_id, child_id, child_name, next_steps, metadata, location, created_at";
/** How many stories a brief reads (app/api/team-planning). */
const BRIEF_STORIES = 12;

/** The same stories and children the brief itself would read, from the leader's own or from their team's. */
async function readBoard({ supabase, user }: AppPerson, team: TeamContext, scope: TeamScope | null) {
  if (!scope) {
    const [stories, children] = await Promise.all([
      rows<BoardStory>(supabase.from("stories").select(BOARD_COLUMNS).eq("user_id", user.id).order("created_at", { ascending: false }).limit(20)),
      rows<{ id: string; name: string; age_group: string | null; interests: string[] | null }>(supabase.from("child_profiles").select("id, name, age_group, interests").eq("user_id", user.id).order("created_at", { ascending: false }).limit(200)),
    ]);
    return { newest: stories[0], read: Math.min(stories.length, BRIEF_STORIES), board: buildPlanningBoard(withChild(stories, children), children) };
  }
  const [saved, list] = await Promise.all([
    rows<BoardStory>(createAdminSupabase().from("stories").select(BOARD_COLUMNS).in("user_id", scope.authorIds).order("created_at", { ascending: false }).limit(60)),
    loadTeamChildren(team),
  ]);
  await checkNoChildren(scope, list.children);
  // Another educator's stories only from the day they joined, or switched sharing on.
  const stories = saved.filter((story) => inTeamWindow(scope, story.user_id, story.created_at));
  const picked = pickBriefStories(stories.map((story) => ({ id: story.id, userId: story.user_id, createdAt: story.created_at, story })), scope.authorIds);
  const children = list.children.map((child) => ({ id: child.key, name: child.name, age_group: list.details[child.profileIds[0]]?.ageGroup ?? null, interests: list.details[child.profileIds[0]]?.interests ?? [] }));
  return {
    newest: picked[0]?.story, read: picked.length,
    board: buildPlanningBoard(stories.slice(0, 20).map((story) => ({ ...story, child_id: teamChildOfStory(story, list.keyOfProfile, list.byAuthorName) })), children),
  };
}

export async function readPlanning(person: AppPerson, asked: string | null): Promise<Response> {
  const team = await readTeam(person);
  const scopes = leaderTeamScopes(team);
  const scope = scopes.length ? pickTeamViewScope(asked, scopes) : "mine";
  const { newest, read, board } = await readBoard(person, team, scope === "team" ? team.scope : null);
  return answer({
    scope, scopes, sharing: team.scope?.reviewAuthorIds.length ?? 0, storyCount: read, framework: frameworkOf(newest, person),
    board: { ...board, openResponses: board.openResponses.map((one) => ({ ...one, status: one.status === "continue" ? "continue" : "planned" })) },
    canWriteBrief: read > 0 && !isBillingBlocked(person.profile),
  });
}

// ---- The evidence pack. ----

const PERIODS = ["term", "90", "year"] as const;

export async function readEvidence(person: AppPerson, asked: URLSearchParams): Promise<Response> {
  const { supabase, user, profile } = person;
  const team = await readTeam(person);
  const scopes = teamViewScopes({
    ownAccess: hasFeatureAccess(profile.plan, "evidencePack"), teamAccess: team.access.kind === "team",
    teamShares: (team.scope?.reviewAuthorIds.length ?? 0) > 0, sample: team.sample.show,
  });
  const scope = pickTeamViewScope(asked.get("scope"), scopes);
  if (!scope) return lockedTool("evidencePack");
  const period = PERIODS.find((one) => one === asked.get("period")) ?? "term";
  const { settings, today, dayOf } = await readServiceDay(person);
  // "This term" only means something where the calendar knows the term: with none, the last 90 days, and it says so.
  const term = period === "term" ? termSoFar(today, settings.jurisdiction) : null;
  const window = term
    ? { periodStart: term.start, periodEnd: term.end, periodLabel: term.label }
    : { periodStart: addDays(today, period === "year" ? -365 : -90), periodEnd: today, periodLabel: period === "year" ? "Last 12 months" : "Last 90 days" };
  const since = `${window.periodStart}T00:00:00.000Z`;

  if (scope === "team" && team.scope) {
    const found = await readTeamEvidence(team, team.scope, since, dayOf);
    return answer({
      scope, scopes, period, pack: buildEvidencePack({ children: found.children, stories: found.stories, ...window }),
      team: {
        sharing: team.scope.reviewAuthorIds.length, privateMembers: team.scope.privateMemberIds.length, privateStories: found.privateStories,
        suggestions: found.suggestions.map(({ name, profileIds, authors }) => ({ name, profileIds, lists: authors })), joined: found.joined,
      },
    });
  }
  if (scope === "sample") {
    const made = sampleEvidence(new Date(), (day) => dayOf(day.toISOString()), sampleCountryFor(profile.story_preferences.defaultFramework ?? null));
    return answer({ scope, scopes, period, pack: buildEvidencePack({ ...made, ...window }), team: null });
  }
  const [children, stories] = await Promise.all([
    rows<{ id: string; name: string }>(supabase.from("child_profiles").select("id, name").eq("user_id", user.id).order("name")),
    rows<EvidenceStoryRow & { child_id: string | null; child_name: string | null }>(supabase.from("stories").select("id, child_id, child_name, created_at, outcomes, next_steps, metadata").eq("user_id", user.id).gte("created_at", since).order("created_at", { ascending: false }).limit(2000)),
  ]);
  return answer({ scope, scopes, period, pack: buildEvidencePack({ children, stories: withChild(stories, children).map((story) => evidenceStoryFromRow(story, dayOf)), ...window }), team: null });
}

// ---- The value dashboard: the leader's own stories, and it says so. ----

/** The two estimates the website's page makes, a story and a translation. */
const MINUTES_PER_STORY = 18;
const MINUTES_PER_TRANSLATION = 6;

export async function readValue(person: AppPerson): Promise<Response> {
  const { supabase, user } = person;
  const [{ today, dayOf }, stories, children] = await Promise.all([
    readServiceDay(person),
    rows<BoardStory>(supabase.from("stories").select(BOARD_COLUMNS).eq("user_id", user.id).order("created_at", { ascending: false }).limit(500)),
    rows<{ id: string; name: string; age_group: string | null; interests: string[] | null }>(supabase.from("child_profiles").select("id, name, age_group, interests").eq("user_id", user.id).limit(500)),
  ]);
  const details = stories.map((story) => asRecord(story.metadata));
  const count = (has: (more: Record<string, unknown>) => unknown) => details.filter((more) => Boolean(has(more))).length;
  const reviewed = count((more) => more.reviewedAt);
  const questions = count((more) => asText(more.familyQuestion));
  const replies = count((more) => asText(more.whanauVoice));
  const translated = count((more) => more.familyTranslationPack);
  const share = (key: string, some: number, of: number) => ({ key, percent: of > 0 ? Math.round((some / of) * 100) : 0, count: some, of });
  const board = buildPlanningBoard(withChild(stories.slice(0, 80), children), children);
  return answer({
    ownStoriesOnly: true, storiesCreated: stories.length,
    // The month where the service is, not the server's: that one turns over at 1 pm on the first in New Zealand.
    storiesThisMonth: stories.filter((story) => dayOf(story.created_at).slice(0, 7) === today.slice(0, 7)).length,
    minutesSaved: stories.length * MINUTES_PER_STORY + translated * MINUTES_PER_TRANSLATION, minutesPerStory: MINUTES_PER_STORY, minutesPerTranslation: MINUTES_PER_TRANSLATION,
    familyReplies: replies, familyQuestions: questions,
    health: [share("reviewed", reviewed, stories.length), share("family_question", questions, stories.length), share("family_reply", replies, questions), share("translated", translated, stories.length)],
    attention: {
      needsFreshObservation: board.documentationRadar.filter((one) => one.signal !== "Current").length, openResponses: board.openResponses.length,
      familyReplyGaps: board.familyReplyGaps.length, unreviewedStories: board.unreviewedStories.length,
    },
  });
}
