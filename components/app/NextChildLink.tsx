"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowRight } from "lucide-react";
import { trackEvent } from "@/lib/analytics/track-event";

/** This tab's children opened for a summary (ids only, sessionStorage), for the count on the tap event. */
const OPENED_KEY = "sl_year_opened";

function opened(): string[] {
  try {
    const value = JSON.parse(window.sessionStorage.getItem(OPENED_KEY) ?? "[]");
    return Array.isArray(value) ? value.filter((id): id is string => typeof id === "string").slice(0, 500) : [];
  } catch {
    return [];
  }
}

/**
 * "Next child ready for a summary" under the drafter on a child's summary page
 * (F7, 3 Dec 2026, SEASON_PUSH_ON), so she goes child to child without going
 * back to the year board each time. The next child is worked out on the
 * server from her saved stories (lib/season.ts nextReadyChild). drafted on
 * year_next_child_tap counts the children whose summary page she opened in
 * this tab, this one included. The page renders it only while SEASON_PUSH_ON.
 */
export default function NextChildLink({ currentId, next }: { currentId: string; next: { id: string; name: string; readyLeft: number } }) {
  const [count, setCount] = useState(1);
  useEffect(() => {
    const ids = opened();
    if (!ids.includes(currentId)) ids.push(currentId);
    try { window.sessionStorage.setItem(OPENED_KEY, JSON.stringify(ids.slice(-500))); } catch { /* private window: count stays this page */ }
    setCount(Math.max(1, ids.length));
  }, [currentId]);
  return (
    <div className="mt-4 flex flex-col gap-2 rounded-2xl border border-sage-200 bg-sage-50/70 p-4 sm:flex-row sm:items-center sm:justify-between print:hidden" data-testid="next-child">
      <p className="text-sm text-ink-800">
        <span className="font-bold">Next child ready for a summary: {next.name}.</span>{" "}
        {next.readyLeft === 1 ? "The last one ready." : `${next.readyLeft} more ready after this one.`}
      </p>
      <Link
        href={`/children/${next.id}/transition`}
        onClick={() => trackEvent("year_next_child_tap", { drafted: Math.min(500, count), ready_left: next.readyLeft })}
        className="btn-primary min-h-[44px] flex-none px-4 text-sm"
        data-testid="next-child-go"
      >
        Go to {next.name} <ArrowRight className="h-4 w-4" />
      </Link>
    </div>
  );
}
