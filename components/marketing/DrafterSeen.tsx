"use client";

import { useRef, type ReactNode } from "react";
import { trackEvent } from "@/lib/analytics/track-event";
import { useSeen } from "@/lib/use-seen";

/**
 * The box around a guide's drafter or note box: guide_drafter_seen fires once
 * per page view, when half of it is on screen (25 Nov 2026, B1). It renders
 * exactly the div it is given.
 *
 * 3 Dec 2026 (F2a): it now also wraps the learning-story box on story guides,
 * product heroes, buyer pages, the England and Ireland guides and /try
 * (kind "story"), which recorded no "seen" at all before. It runs on the
 * shared lib/use-seen.ts, so a box taller than the phone's screen still counts
 * once it fills half the screen.
 */
export default function DrafterSeen({ id, className, kind, children }: { id?: string; className?: string; kind: "story" | "statement" | "summary"; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  useSeen(box, { onSeen: () => trackEvent("guide_drafter_seen", { page: window.location.pathname, kind }) });
  return (
    <div ref={box} id={id} className={className}>
      {children}
    </div>
  );
}
