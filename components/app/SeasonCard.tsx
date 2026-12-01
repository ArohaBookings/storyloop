"use client";

import Link from "next/link";
import { useRef } from "react";
import { CalendarCheck, ArrowRight } from "lucide-react";
import { trackEvent } from "@/lib/analytics/track-event";
import { oncePerTab, useSeen } from "@/lib/use-seen";
import { SEASON_PUSH_ON } from "@/lib/build-switches";
import { seasonCardLine, type SeasonCardFacts } from "@/lib/season";

/**
 * The end-of-year summaries card on the dashboard (F7, 3 Dec 2026, switch
 * SEASON_PUSH_ON), 1 November to 20 December. One line and one button to the
 * year board, where each ready child's summary is a tap away. Quiet, in the
 * page, never over it. Counted once per tab when seen.
 */
export default function SeasonCard({ facts }: { facts: SeasonCardFacts }) {
  const card = useRef<HTMLElement>(null);
  useSeen(card, {
    enabled: SEASON_PUSH_ON,
    onSeen: () => { if (oncePerTab("sl_season_card")) trackEvent("season_card_shown", { ready: facts.ready, children: facts.children }); },
  });
  if (!SEASON_PUSH_ON) return null;
  return (
    <section ref={card} className="mb-6 rounded-2xl border border-sage-200 bg-sage-50/70 p-4 sm:p-5" aria-label="End-of-year summaries" data-testid="season-card">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 items-start gap-3">
          <CalendarCheck className="mt-0.5 h-5 w-5 flex-none text-sage-700" aria-hidden="true" />
          <div className="min-w-0">
            <p className="text-sm font-bold text-ink-900">{seasonCardLine(facts)}</p>
            <p className="mt-0.5 text-sm leading-relaxed text-ink-600">
              Each summary is drafted from the stories you already saved. Done before the break, one child at a time.
            </p>
          </div>
        </div>
        <Link
          href="/year"
          onClick={() => trackEvent("season_card_tap", { ready: facts.ready })}
          className="btn-primary min-h-[44px] flex-none px-4 text-sm"
          data-testid="season-card-go"
        >
          {facts.ready > 0 ? "Draft the summaries" : "See who is ready"} <ArrowRight className="h-4 w-4" />
        </Link>
      </div>
    </section>
  );
}
