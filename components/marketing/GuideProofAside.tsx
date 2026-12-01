"use client";

import { useRef, type ReactNode } from "react";
import { trackEvent } from "@/lib/analytics/track-event";
import { useSeen } from "@/lib/use-seen";

/**
 * F4 (3 Dec 2026): the proof chip beside a story guide's intro, on a computer
 * only. On a 1280x720 screen a story guide showed words and, at best, an empty
 * note box; the real note and its draft were more than a screen down. The chip
 * (a real example note and the line StoryLoop wrote, about 170px) sits in the
 * empty right side beside the intro, so value is on the first screen at no
 * height. guide_proof_seen fires once per view when half of it is on screen.
 */
export default function GuideProofAside({ children }: { children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  useSeen(box, { onSeen: () => trackEvent("guide_proof_seen", { page: window.location.pathname }) });
  return (
    <aside ref={box} className="hidden lg:block lg:min-w-0" aria-label="An example note and what StoryLoop wrote from it" data-testid="guide-proof-aside">
      {children}
    </aside>
  );
}
