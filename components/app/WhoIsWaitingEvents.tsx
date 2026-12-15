"use client";

import { useEffect } from "react";
import Link from "next/link";
import { trackEvent } from "@/lib/analytics/track-event";
import { oncePerTab } from "@/lib/use-seen";

/**
 * Counting for "Not written about lately" on History (15 Dec 2026). The card
 * was server-rendered with no script, so nobody could tell how often it showed
 * or whether its button was used. Two ui_action events, no names and no
 * children's details: only how many children were listed.
 */

/** Once per tab: the card was on the page, listing `n` children. */
export function WaitingShown({ n }: { n: number }) {
  useEffect(() => {
    if (!oncePerTab("storyloop:who-waiting:shown")) return;
    trackEvent("ui_action", { action: "who_waiting_shown", page: "/history", n });
  }, [n]);
  return null;
}

/** The card's one button, unchanged to look at; a tap is counted. */
export function WaitingWriteLink() {
  return (
    <Link
      href="/generate"
      className="btn-secondary shrink-0 self-start text-sm"
      onClick={() => trackEvent("ui_action", { action: "who_waiting_write", page: "/history" })}
    >
      Write a story
    </Link>
  );
}
