"use client";

import type { ReactNode } from "react";
import { trackEvent } from "@/lib/analytics/track-event";

/**
 * The bridge from an official form's links to the drafter on the same page
 * (F1, 3 Dec 2026). Half the readers of these guides came for the official
 * form (20 form clicks in 14 days, 10 of 20 visitors on the consent-form page)
 * and none of them touched the drafter first. One plain line says the two go
 * together: draft here, paste there.
 */
export default function BridgeLink({ place, className, children }: { place: "hero" | "references"; className?: string; children: ReactNode }) {
  return (
    <a
      href="#transition-try"
      onClick={() => trackEvent("guide_bridge_tap", { page: window.location.pathname, place })}
      className={className ?? "font-semibold text-clay-700 underline decoration-clay-300 underline-offset-2 hover:text-clay-900"}
    >
      {children}
    </a>
  );
}
