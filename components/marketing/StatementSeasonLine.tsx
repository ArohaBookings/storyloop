import Link from "next/link";
import { inSummarySeason } from "@/lib/season";

/**
 * 3 Dec 2026: the season hand-off on the Australian outcome lookup pages. In
 * November and December the people looking up EYLF outcomes are mostly
 * educators writing transition statements and end-of-year summaries, and the
 * statement pages are the page type that converts. One calm line, 1 November
 * to 20 December in Sydney time (inSummarySeason is pure: it reads the date,
 * not a build switch). Server-rendered, so there is no layout shift. Taps are
 * counted through data-track, no new event.
 *
 * It sits under the hero's button and date (GuideHero's children), never in
 * the intro above them: there it pushed "Turn a note into a learning story"
 * off the first screen of a phone on every outcome page (found the same day).
 */
export const STATEMENT_SEASON_LINE = "Writing transition statements or end-of-year summaries this month? See a finished one, drafted from notes, with no typing.";

const PLACES = [
  { href: "/tlds-examples", label: "Victoria (TLDS)" },
  { href: "/nsw-transition-to-school-statement", label: "NSW" },
  { href: "/qld-kindergarten-transition-statement", label: "Queensland" },
  { href: "/end-of-year-learning-summary", label: "End-of-year summary" },
];

export function statementSeasonOn(now: Date = new Date()): boolean {
  return inSummarySeason(now, "Australia/Sydney");
}

export default function StatementSeasonLine({ now = new Date() }: { now?: Date }) {
  if (!statementSeasonOn(now)) return null;
  return (
    <p className="mt-4 max-w-3xl rounded-xl border border-sage-200 bg-sage-50/70 p-3 text-[15px] leading-relaxed text-ink-800" data-testid="statement-season-line">
      <Link href="/transition-to-school-statement" className="font-semibold text-clay-800 underline decoration-clay-300 underline-offset-4 hover:text-clay-900" data-track="eylf_statement_season">
        {STATEMENT_SEASON_LINE}
      </Link>
      <span className="mt-1 flex flex-wrap gap-x-3 text-sm">
        {PLACES.map((place) => (
          <Link key={place.href} href={place.href} className="inline-flex min-h-[44px] items-center font-semibold text-clay-700 underline decoration-clay-300 underline-offset-4" data-track="eylf_statement_season">
            {place.label}
          </Link>
        ))}
      </span>
    </p>
  );
}
