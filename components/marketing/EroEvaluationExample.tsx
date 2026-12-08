import Link from "next/link";
import { heldPageOn } from "@/lib/held-pages";
import { eroInternalEvaluationExample } from "@/lib/ero-example";

/**
 * The first screen of /ero-internal-evaluation (8 Dec 2026): one finished,
 * made-up internal evaluation a leader reads in ten seconds, built from the
 * sample centre's numbers (lib/ero-example.ts). Labelled as made up. The link
 * to the sample centre follows its held switch.
 */
export default function EroEvaluationExample() {
  const example = eroInternalEvaluationExample(new Date());
  const rows: Array<[string, string]> = [
    ["Our question", example.question],
    ["The evidence", example.evidence],
    ["What we noticed", example.noticed],
    ["Next step", example.nextStep],
  ];
  return (
    <figure className="mt-3 max-w-3xl rounded-3xl border border-sage-200 bg-white px-4 py-3.5 shadow-soft sm:mt-6 sm:p-5" data-testid="ero-example">
      <figcaption className="flex flex-wrap items-center gap-2">
        <span className="text-xs font-bold uppercase tracking-wider text-sage-700">A finished internal evaluation</span>
        <span className="rounded-full bg-clay-100 px-2 py-0.5 text-[11px] font-bold uppercase tracking-wider text-clay-800">Made-up example</span>
      </figcaption>
      <dl className="mt-2 grid gap-x-4 gap-y-1.5 sm:grid-cols-[9rem_minmax(0,1fr)]">
        {rows.map(([label, text]) => (
          <div key={label} className="contents">
            <dt className="text-xs font-bold uppercase tracking-wider text-ink-500 sm:pt-0.5">{label}</dt>
            <dd className="text-[15px] leading-snug text-ink-800">{text}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-2 border-t border-sage-100 pt-2 text-xs leading-relaxed text-ink-500">
        From our made-up sample centre: no real centre, child or kaiako.{" "}
        {heldPageOn("sample-centre") && (
          <Link href="/sample-centre" className="flex min-h-[44px] items-center font-semibold sm:inline-flex text-clay-700 underline decoration-clay-300 underline-offset-2 sm:min-h-0" data-track="ero_example_sample_centre">
            Open the sample centre
          </Link>
        )}
      </p>
    </figure>
  );
}
