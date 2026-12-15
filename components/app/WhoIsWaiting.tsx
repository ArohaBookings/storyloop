import { Clock3 } from "lucide-react";
import type { WaitingView } from "@/lib/who-is-waiting";
import { WaitingShown, WaitingWriteLink } from "@/components/app/WhoIsWaitingEvents";

const SHOWN = 8;

/**
 * History: the children not written about for three weeks or more (lib/who-is-waiting.ts).
 * Reads names and dates from the educator's own stories only. Server-rendered; the only
 * script counts that the card showed and that its button was tapped (WhoIsWaitingEvents).
 */
export default function WhoIsWaiting({ view }: { view: WaitingView }) {
  const shown = view.waiting.slice(0, SHOWN);
  const more = view.waiting.length - shown.length;
  return (
    <section className="card mb-5 p-5" data-testid="who-is-waiting" aria-labelledby="who-is-waiting-title">
      <WaitingShown n={view.waiting.length} />
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-clay-100 text-clay-700">
            <Clock3 className="h-5 w-5" />
          </div>
          <div>
            <h2 id="who-is-waiting-title" className="font-display text-lg font-bold text-ink-900">Not written about lately</h2>
            <p className="mt-0.5 text-sm text-ink-600">
              No story for three weeks or more. {view.seenLately > 0 ? `${view.seenLately} ${view.seenLately === 1 ? "child has" : "children have"} a story from the last three weeks.` : ""}
            </p>
          </div>
        </div>
        <WaitingWriteLink />
      </div>
      <ul className="mt-4 flex flex-wrap gap-2">
        {shown.map((child) => (
          <li key={`${child.name}-${child.days}`} className="rounded-full border border-clay-200 bg-cream-50 px-3 py-1.5 text-sm text-ink-800">
            <span className="font-semibold">{child.name}</span>
            <span className="text-ink-500"> · {child.weeks} {child.weeks === 1 ? "week" : "weeks"}</span>
          </li>
        ))}
        {more > 0 && <li className="px-2 py-1.5 text-sm text-ink-500">and {more} more</li>}
      </ul>
    </section>
  );
}
