import Link from "next/link";
import { heldPageOn } from "@/lib/held-pages";

/**
 * One plain line to the sample centre (8 Dec 2026): on every public page a
 * leader lands on (the ERO and NQS guides, the buyer guide, the AI policy
 * pages, the data sheet and the centre part of /pricing), so a leader can look
 * at a whole centre before she signs up. Nobody had opened /sample-centre in
 * the week to 8 Dec; five leaders landed on pages that did not link to it.
 *
 * Follows the held switch for the sample centre, as every other link to it
 * does: off, it renders nothing. Server or client, no state.
 */
export const SAMPLE_CENTRE_LINE_WORDS = "See a sample centre, no account";

export default function SampleCentreLine({ surface, className = "" }: { surface: string; className?: string }) {
  if (!heldPageOn("sample-centre")) return null;
  return (
    <p className={`text-sm leading-relaxed text-ink-600 print:hidden ${className}`} data-testid="sample-centre-line">
      <Link
        href="/sample-centre"
        className="inline-flex min-h-[44px] items-center font-semibold text-clay-700 underline decoration-clay-300 underline-offset-4 hover:text-clay-900"
        data-track={`sample_centre_line_${surface}`}
      >
        {SAMPLE_CENTRE_LINE_WORDS}
      </Link>
    </p>
  );
}
