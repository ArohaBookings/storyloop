"use client";

import { useRef } from "react";
import Link from "next/link";
import { ACCURACY_REPORT } from "@/lib/accuracy-report";
import { trackEvent } from "@/lib/analytics/track-event";
import { useSeen } from "@/lib/use-seen";
import CentreTrialWords from "@/components/centre/CentreTrialWords";

/**
 * B2 (9 Dec 2026): proof and "what happens next" directly under "Start your
 * centre free" on /for-centres and /sample-centre. Leaders reached those
 * buttons and none pressed them (0 centre starts); the research found nothing
 * beside the button to trust (gap 1) and nothing saying what happens after it
 * (gap 9).
 *
 * The proof claims exactly what /accuracy claims, in its words ("drafts kept
 * every child's quote word for word"), and every number and the date are read
 * from ACCURACY_REPORT, never typed. The three next steps are each true in the
 * app today (the code that makes each one true is named beside it below), and
 * the free period comes only from the shared date-aware wording.
 *
 * centre_proof_seen fires once per page view when half the block is on screen.
 */

export function accuracyDate(iso: string) {
  return new Intl.DateTimeFormat("en-NZ", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${iso}T12:00:00Z`));
}

/** The proof sentence, from the report's own numbers. Pure, so it is tested. */
export function centreProofSentence(report: { date: string; notes: number; drafts: number; wordsInChildMouth: number } = ACCURACY_REPORT) {
  const kept = report.drafts - report.wordsInChildMouth;
  return `In our latest accuracy test (${accuracyDate(report.date)}), ${kept} of ${report.drafts} drafts from ${report.notes} notes kept every child's quote word for word.`;
}

/**
 * `trialWords` is the free period worked out on the server (centreTrialWords), so the first paint and
 * hydration agree on a page built ahead of time; CentreTrialWords updates it in the browser after load.
 */
export default function CentreProofLine({ trialWords, className = "" }: { trialWords: string; className?: string }) {
  const box = useRef<HTMLDivElement>(null);
  useSeen(box, { onSeen: () => trackEvent("centre_proof_seen", { page: window.location.pathname }) });
  const link = "font-semibold text-clay-700 underline decoration-clay-300 underline-offset-4 hover:text-clay-900";
  return (
    <div ref={box} className={`rounded-2xl border border-clay-100 bg-paper/80 p-4 text-left text-sm leading-relaxed text-ink-700 ${className}`} data-testid="centre-proof-line">
      <p data-testid="centre-proof-sentence">
        {centreProofSentence()}{" "}
        <Link href="/accuracy" className={link} data-track="centre_proof_accuracy">Read the accuracy report</Link>.
        {" "}Where children&apos;s information is kept: <Link href="/data-sheet" className={link} data-track="centre_proof_data_sheet">the data sheet</Link>.
      </p>
      <p className="mt-3 font-semibold text-ink-900">What happens next</p>
      <ol className="mt-1 list-decimal space-y-1 pl-5" data-testid="centre-next-steps">
        {/* lib/centre-start-client.ts paidPlanDestination -> app/api/centres/start-free (trial_end from
            startFreeTrialEnd, missing_payment_method: "cancel"); app/(app)/centre/page.tsx "Set up your centre" asks
            for the name when none came with her. */}
        <li>Make your login and name your centre. It is <CentreTrialWords initial={trialWords} />, no card.</li>
        {/* app/(app)/centre/page.tsx "Invite your team": paste email addresses, Send invites; lib/centre-invites.ts emails each. */}
        <li>Invite your educators by email from My centre. Each one gets their own login.</li>
        {/* app/(app)/centre/page.tsx: each invited member's row shows "{n} stories in 30 days · last wrote ..." and "You see
            the writing itself only for educators marked as sharing"; components/app/TeamReviewQueue.tsx shows "{author}'s
            note" with each shared story. A member with a ticked "add me" on a check claimed in this centre (added by the
            tick, or invited after it) shows no counts until she shares (lib/centre-roster-privacy.ts tickJoinedIds), so
            the line says the most a leader sees, never that she always sees counts. */}
        <li>You read the stories each educator chooses to share, with the note each came from. Beyond those, the most you see is how many stories she writes and when.</li>
      </ol>
    </div>
  );
}
