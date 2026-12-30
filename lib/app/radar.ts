import { answer } from "@/lib/app/answers";
import { childOfMoment, NEWEST, readChildren, storiesByChild } from "@/lib/app/children";
import { checkNoChildren, readTeam } from "@/lib/app/for-leaders";
import type { AppPerson } from "@/lib/app/guard";
import { rows } from "@/lib/app/reading";
import { readServiceDay } from "@/lib/app/service-day";
import { happenedAt } from "@/lib/app/story-view";
import { lockedTool } from "@/lib/app/tools";
import { inTeamWindow, leaderTeamScopes, teamChildOfStory, type TeamScope } from "@/lib/centre-team";
import { loadTeamChildren, type TeamContext } from "@/lib/centre-team-server";
import { hasFeatureAccess } from "@/lib/plans";
import { buildQuietChildRadar, quietSentence, type RadarMoment } from "@/lib/quiet-radar";
import { createAdminSupabase } from "@/lib/supabase/admin";
import { JURISDICTION_LABEL } from "@/lib/terms";

/**
 * GET /api/app/radar (29 December 2026): the children nobody has written about
 * for eight working days, by the website's own rule (lib/quiet-radar.ts), which
 * knows the school holidays. Never a score, and never one child beside another.
 *
 * It is about the same children as the class list, and by the day a story
 * happened, so the two can never say different things. Most educators never
 * save a child, so a child who is only a name is in it as well.
 */
type Caught = { child_id: string | null; child_name: string | null; observed_at: string };
type Written = { user_id: string; child_id: string | null; child_name: string | null; created_at: string; observed_at: string | null };
type Room = {
  /** `opens`: their own saved child, whose page can be opened. Null for a child who is only a name, and for somebody else's. */
  children: Array<{ id: string; name: string; opens: string | null }>;
  moments: RadarMoment[];
  /** Whether everything about them was read. When it was not, a child with nothing is not one with nothing ever. */
  whole: boolean;
};

/** How far back a team is read, and after how long a child who is only a name has most likely left: there is no page to take them off. */
const FIVE_MONTHS_MS = 150 * 86_400_000;
const NONE_IN_FIVE_MONTHS = "No captured moments in the last five months.";
/** More than any team writes in five months. */
const MOST = 10 * NEWEST;

async function readMine(person: AppPerson): Promise<Room> {
  const { supabase, user } = person;
  const [{ known, stories, partial }, caught] = await Promise.all([
    readChildren(person),
    rows<Caught>(supabase.from("daily_captures").select("child_id, child_name, observed_at").eq("user_id", user.id).order("observed_at", { ascending: false }).limit(NEWEST)),
  ]);
  const written = storiesByChild(known, stories);
  const keys = new Map(known.map((child) => [child, child.childId ?? `n:${child.name}`]));
  return {
    children: known.filter((child) => child.childId || Date.parse(child.lastAt ?? "") > Date.now() - FIVE_MONTHS_MS).map((child) => ({ id: keys.get(child)!, name: child.name, opens: child.childId })),
    moments: [
      ...known.flatMap((child) => (written.get(child) ?? []).map((story) => ({ childId: keys.get(child)!, createdAt: happenedAt(story.observed_at, story.created_at) }))),
      ...caught.map((one) => { const child = childOfMoment(known, one); return { childId: child ? keys.get(child)! : null, createdAt: one.observed_at }; }),
    ],
    whole: !partial,
  };
}

/** Everything a question finds, a page at a time: the database hands back a thousand rows at most. */
async function every<T>(page: (from: number, to: number) => Parameters<typeof rows>[0]): Promise<T[]> {
  const found: T[] = [];
  for (let from = 0; from < MOST; from += NEWEST) {
    const more = await rows<T>(page(from, from + NEWEST - 1));
    found.push(...more);
    if (more.length < NEWEST) break;
  }
  return found;
}

/** The team's children, each counted once, from what is shared and only since it was (lib/centre-team.ts). */
async function readTheirs(userId: string, team: TeamContext, scope: TeamScope): Promise<Room> {
  const admin = createAdminSupabase();
  const since = new Date(Date.now() - FIVE_MONTHS_MS).toISOString();
  const [list, stories, caught] = await Promise.all([
    loadTeamChildren(team),
    every<Written>((from, to) => admin.from("stories").select("user_id, child_id, child_name, created_at, observed_at:metadata->>observedAt").in("user_id", scope.authorIds).gte("created_at", since).order("created_at", { ascending: false }).order("id", { ascending: false }).range(from, to)),
    every<Caught & { user_id: string }>((from, to) => admin.from("daily_captures").select("user_id, child_id, child_name, observed_at").in("user_id", scope.authorIds).gte("observed_at", since).order("observed_at", { ascending: false }).order("id", { ascending: false }).range(from, to)),
  ]);
  await checkNoChildren(scope, list.children);
  const childOf = (one: { user_id: string; child_id: string | null; child_name: string | null }) => teamChildOfStory(one, list.keyOfProfile, list.byAuthorName);
  const moments = [
    ...stories.filter((one) => inTeamWindow(scope, one.user_id, one.created_at)).map((one) => ({ childId: childOf(one), createdAt: happenedAt(one.observed_at, one.created_at) })),
    ...caught.filter((one) => inTeamWindow(scope, one.user_id, one.observed_at)).map((one) => ({ childId: childOf(one), createdAt: one.observed_at })),
  ];
  const noticed = new Set(moments.map((moment) => moment.childId));
  // `details` are the saved ones.
  const children = list.children.filter((child) => noticed.has(child.key) || child.profileIds.some((id) => list.details[id]));
  const own = new Set(list.profiles.filter((profile) => profile.authorId === userId && list.details[profile.id]).map((profile) => profile.id));
  return { children: children.map((child) => ({ id: child.key, name: child.name, opens: child.profileIds.find((id) => own.has(id)) ?? null })), moments, whole: false };
}

export async function readRadar(person: AppPerson, asked: URLSearchParams): Promise<Response> {
  const team = await readTeam(person);
  const scopes = leaderTeamScopes(team);
  const scope = scopes.includes("team") && (asked.get("team") === "1" || asked.get("scope") === "team") ? "team" : "mine";
  if (scope === "mine" && !hasFeatureAccess(person.profile.plan, "quietChildRadar")) return lockedTool("quietChildRadar");

  const [{ settings }, { children, moments, whole }] = await Promise.all([readServiceDay(person), scope === "team" ? readTheirs(person.user.id, team, team.scope!) : readMine(person)]);
  const { jurisdiction, followsSchoolTerms, configured } = settings;
  const { today, onHoliday, threshold, termLabel, worthNoticing, noticedRecently } = buildQuietChildRadar(children, moments, { today: new Date(), jurisdiction, followsSchoolTerms });
  const opens = new Map(children.map((child) => [child.id, child.opens]));
  const who = ({ childId, childName }: { childId: string; childName: string }) => ({ childId: opens.get(childId) ?? null, childName });
  return answer({
    scope, scopes,
    settings: { jurisdiction, place: JURISDICTION_LABEL[jurisdiction], followsSchoolTerms, configured },
    today, onHoliday, threshold, termLabel,
    worthNoticing: worthNoticing.map((one) => ({
      ...who(one), lastMomentDate: one.lastMomentDate, workingDaysQuiet: one.workingDaysQuiet,
      sentence: one.lastMomentDate === null && !whole ? NONE_IN_FIVE_MONTHS : quietSentence(one, termLabel),
    })),
    // No numbers for anybody else, on purpose.
    noticedRecently: noticedRecently.map(who),
  });
}
