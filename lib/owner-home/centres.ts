import type { CentreFacts, Team } from "./types";
import { ago, day, things } from "./words";

/** Teams: which step each is on, and the road to three using it by 31 March 2027. Pure. */

export const TEAM_GOAL = { teams: 3, by: "2027-03-31T23:59:59+13:00" };

const STEPS = ["started", "invited", "joined", "written", "checked"] as const;
export type TeamStep = (typeof STEPS)[number];
export const TEAM_STEP_WORDS: Record<TeamStep, string> = {
  started: "Started, nobody invited yet", invited: "Invited, nobody has joined yet", joined: "Joined, no story from the team yet", written: "Writing, no story checked yet", checked: "Writing and checking",
};

export function teamStep(team: Team): { step: TeamStep; index: number; of: number } {
  const step: TeamStep = team.checked > 0 && team.written > 0 ? "checked" : team.written > 0 ? "written" : team.joined > 0 ? "joined" : team.invited > 0 ? "invited" : "started";
  return { step, index: STEPS.indexOf(step) + 1, of: STEPS.length };
}

/** Using it: somebody other than the leader has written a story. */
export const isUsing = (team: Team) => team.written > 0;

/** Stuck: three days on the same step before the team writes. */
export function stuckTeams(teams: Team[], now: number) {
  return teams.filter((team) => {
    if (isUsing(team)) return false;
    const last = Math.max(Date.parse(team.created_at), Date.parse(team.last_join ?? "") || 0);
    return now - last > 3 * 86_400_000 && now - last < 60 * 86_400_000;
  });
}

export function centresInWords(facts: CentreFacts, now: number) {
  const using = facts.teams.filter(isUsing).length;
  const left = Math.max(0, TEAM_GOAL.teams - using);
  const weeks = Math.max(0, Math.ceil((Date.parse(TEAM_GOAL.by) - now) / (7 * 86_400_000)));
  if (!left) return `${things(using, "team")} using it: the goal for ${day(TEAM_GOAL.by)} is met.`;
  if (!weeks) return `${things(using, "team")} using it, short of ${TEAM_GOAL.teams}.`;
  return `${using ? things(using, "team") : "No team"} using it yet. ${things(left, "more is", "more are")} needed in ${things(weeks, "week")}.`;
}

export const teamLine = (team: Team, now: number) => `${things(team.invited, "invitation")}, ${team.joined} joined, ${things(team.written, "story", "stories")}. Started ${ago(team.created_at, now)}.`;
