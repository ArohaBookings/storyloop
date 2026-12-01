/**
 * The one-tap sample on the statement guides (3 Dec 2026, F1): a finished
 * draft she can read before typing anything, with no AI call and no request
 * except the JS chunk this file is in. TransitionDemo imports it only on tap,
 * so the example JSON stays out of the first load.
 *
 * Every draft here is the unedited production draft in
 * lib/transition-examples.ts, written once from the sample notes for a child
 * we made up (Arlo). There is no pre-written summary-mode draft, and none is
 * written by hand: on the summary pages the same transition draft is shown,
 * labelled for what it is (the conductor's ruling, 2 Dec 2026, no AI spend).
 */
import type { TransitionDraft, TransitionFramework, TransitionMode } from "@/lib/ai/transition-draft";
import { TRANSITION_EXAMPLES } from "@/lib/transition-examples";
import { SAMPLE_BANNER } from "@/lib/transition-sample-words";

export const SAMPLE_CHILD = "Arlo";

/** The finished draft for this curriculum, as the drafter wrote it from the sample notes. */
export function sampleDraft(framework: TransitionFramework, _mode: TransitionMode): TransitionDraft | null {
  void _mode; // Every mode shows the one draft that was written (see the header); kept for the callers' shape.
  const example = TRANSITION_EXAMPLES[framework];
  if (!example) return null;
  return {
    framework,
    // Always the transition draft: that is the one that was written (see the header).
    mode: "transition",
    childName: SAMPLE_CHILD,
    outcomes: example.outcomes.map((o) => ({ ...o })),
    checks: [...example.checks],
    privacyGuardian: {
      status: "clear",
      issues: [],
      checks: { noDiagnosisLanguage: true, noSensitiveFamilyDetail: true, noUnsupportedClaims: true, noExcessIdentifiers: true, noPhysicalSafetyIncident: true },
    },
  };
}

/** The line above the sample: what it is, and on a summary page, why it reads as a transition statement. */
export function sampleBanner(mode: TransitionMode): string {
  return SAMPLE_BANNER[mode];
}
