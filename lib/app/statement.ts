import { MAX_TRANSITION_NOTES, MIN_TRANSITION_NOTES, TRANSITION_OUTCOMES, type TransitionFramework, type TransitionMode } from "@/lib/ai/transition-draft";
import { answer } from "@/lib/app/answers";
import type { AppPerson } from "@/lib/app/guard";
import { ONE_FREE_STATEMENT_ON } from "@/lib/build-switches";
import { statementFrameworkFor } from "@/lib/child-statement";
import { ACCOUNT_FREE_DRAFTS, freeAgainOn, freeLeftLine, STATEMENT_PAID_DAILY } from "@/lib/free-statements";
import { readFreeStatementsLeft } from "@/lib/free-statements-server";
import { keptStrategyLabel } from "@/lib/keep-story";
import { hasFeatureAccess } from "@/lib/plans";
import { frameworkForZone, STATEMENT_FRAMEWORKS } from "@/lib/statement-from-notes";
import { isGatedFreeWeek } from "@/lib/statement-gate-server";

/**
 * What the statement screen needs before anything is written (29 December
 * 2026). The website has the month's count inside a page and the names of the
 * places inside a component, so both are said again here;
 * tests/app-statement.test.ts draws the component and holds the two together.
 */
const KINDS: Array<{ mode: TransitionMode; label: string; button: string }> = [
  { mode: "transition", label: "Transition statement", button: "Draft the five outcomes" },
  { mode: "summary", label: "End-of-year summary", button: "Draft the summary" },
];
const PLACES: Record<TransitionFramework, Record<TransitionMode, string>> = {
  EYLF: { transition: "NSW or another state (EYLF V2.0 outcomes)", summary: "Australia (EYLF V2.0 outcomes)" },
  VEYLDF: { transition: "Victoria (TLDS, VEYLDF outcomes)", summary: "Victoria (VEYLDF outcomes)" },
  QKLG: { transition: "Queensland (kindergarten transition statement, QKLG areas)", summary: "Queensland (QKLG areas)" },
  TW: { transition: "Aotearoa (Te Whāriki strands)", summary: "Aotearoa (Te Whāriki strands)" },
};

/** Where the phone is, when that is one of ours; else the curriculum they saved. Away on holiday, an educator from Aotearoa still starts with Te Whāriki. */
function firstPlace(zone: string | null, saved: string | null | undefined): TransitionFramework {
  if (zone && /^(?:Pacific\/(?:Auckland|Chatham)|Australia\/)/i.test(zone)) return frameworkForZone(zone);
  return statementFrameworkFor(saved) ?? "EYLF";
}

/** Three a month: on a free account, and in the free week of an account's own. The same test as the website's page. Null: not counted. */
export async function countedByMonth({ user, profile }: AppPerson): Promise<"free account" | "free week" | null> {
  if (!ONE_FREE_STATEMENT_ON) return null;
  if (!hasFeatureAccess(profile.plan, "transitionPack")) return "free account";
  return !profile.plan_via_centre && (await isGatedFreeWeek(user.id, profile).catch(() => false)) ? "free week" : null;
}

export async function readStatementScreen(person: AppPerson, zone: string | null): Promise<Response> {
  const { user, profile } = person;
  const paid = hasFeatureAccess(profile.plan, "transitionPack");
  const counted = await countedByMonth(person);
  const again = freeAgainOn(new Date()).toISOString();
  const left = counted ? await readFreeStatementsLeft(user.id) : null;
  return answer({
    // "The plan is open": the app then counts nothing. Not so in the free week, which has the free three.
    paid: paid && !counted,
    paidDaily: STATEMENT_PAID_DAILY,
    free: counted ? { left, of: ACCOUNT_FREE_DRAFTS, again, line: freeLeftLine(left, again) } : null,
    framework: firstPlace(zone, profile.story_preferences.defaultFramework),
    notes: { min: MIN_TRANSITION_NOTES, max: MAX_TRANSITION_NOTES },
    kinds: KINDS,
    places: STATEMENT_FRAMEWORKS.map((framework) => ({
      framework, ...PLACES[framework], strategyLabel: keptStrategyLabel(framework, "transition"), nextStepLabel: keptStrategyLabel(framework, "summary"), outcomes: TRANSITION_OUTCOMES[framework],
    })),
  });
}
