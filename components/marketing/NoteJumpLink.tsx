"use client";

import { trackEvent } from "@/lib/analytics/track-event";

/**
 * An in-page jump to the page's one note box (#try), counted as
 * guide_note_jump with the page path and where on the page it was tapped.
 * Never a second note box: it only scrolls to the existing one.
 */
export default function NoteJumpLink({
  page,
  from,
  className,
  children,
}: {
  page: string;
  from: "strand" | "linking";
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <a href="#try" className={className} onClick={() => trackEvent("guide_note_jump", { page, from })}>
      {children}
    </a>
  );
}
