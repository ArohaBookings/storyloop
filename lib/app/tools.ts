import { locked } from "@/lib/app/answers";
import type { AppPerson } from "@/lib/app/guard";
import { run } from "@/lib/app/run";
import { hasFeatureAccess, type FeatureKey } from "@/lib/plans";

/**
 * The tools with a page of their own in the app, and what the app says when one
 * is not on the plan: the fact, what it does, and no price (29 December 2026).
 * Whether it may be offered at all is decided in lib/app/answers.ts.
 */
const TOOLS = {
  learningThreads: { error: "Learning threads are on the Educator plan.", title: "See what keeps showing up", body: "Every story, reflection and next step for a child in one thread, so you can see what they come back to. No scores, and no child is compared with another." },
  pickupBrief: { error: "The pickup brief is on the Educator plan.", title: "Something better than \"he had a good day\"", body: "The one true thing to say about each child before the door opens, from what you wrote down. Where there is nothing, it says so." },
  practiceSignals: { error: "What you came back to is on the Educator plan.", title: "What you came back to", body: "The next steps you returned to, and the ones you kept. It fills in as you mark a step as tried or worth continuing." },
  learningPassport: { error: "The learning passport is on the Educator plan.", title: "What they take with them", body: "One file a family keeps, in the child's own words and yours. It opens on any computer, with no account." },
  transitionPack: { error: "The transition pack is on the Educator plan.", title: "Please don't start from zero", body: "Up to six moments on one page for a child's next teacher, with the family's own words." },
  termWeather: { error: "The term report is on the Educator Pro plan.", title: "A term report for each child", body: "One page on how their learning showed up across the term, only from the stories you saved. No scores." },
  quietChildRadar: { error: "Quiet children is on the Educator Pro plan.", title: "Who hasn't been noticed lately?", body: "Anyone with nothing written down for eight working days. It skips weekends and, if you close, school holidays." },
  planningBoard: { error: "The planning brief is part of a centre plan.", title: "Next week, from this week's stories", body: "What is coming up in the room, what is still open, and ideas for what to set out next." },
  relieverBrief: { error: "The reliever brief is part of a centre plan.", title: "The room on one page, for a reliever", body: "Who to notice today, what each child is into, languages at home, and the next steps already planned. Taken from what the team already wrote." },
  evidencePack: { error: "The evidence pack is part of a centre plan.", title: "The evidence, from stories you already wrote", body: "How every child is covered and where the planning cycle closes, with the gaps first so you find them before anyone else does." },
  directorRoiDashboard: { error: "The value dashboard is part of a centre plan.", title: "What the time went on", body: "Stories written, time given back, and what still needs a look. No educator is ranked." },
} satisfies Partial<Record<FeatureKey, { error: string; title: string; body: string }>>;
export type Tool = keyof typeof TOOLS;

export function lockedTool(tool: Tool): Response {
  const { error, title, body } = TOOLS[tool];
  return locked(tool, error, { title, body });
}

/** A route for one tool. By the plan they can use, which may be their centre's, not only the one they pay for. */
export const runTool = (what: string, tool: Tool, work: (person: AppPerson) => Promise<Response>): Promise<Response> =>
  run(what, async (person) => (hasFeatureAccess(person.profile.plan, tool) ? work(person) : lockedTool(tool)));
