"use client";

import Link from "next/link";
import { useEffect, useRef, type ReactNode } from "react";
import { ArrowRight } from "lucide-react";
import { trackEvent } from "@/lib/analytics/track-event";
import { oncePerTab, useSeen } from "@/lib/use-seen";
import type { SAMPLE_CENTRE_VALUES } from "@/lib/analytics/events";
import { sourcesLegend } from "@/components/app/SourceLines";
import GuideFilm from "@/components/marketing/GuideFilm";

/**
 * The sample centre's moving parts (F9). Counts only, never a name: opened,
 * each step reached, time to the first value, and the start button. No
 * request but /api/track; nothing here reads or writes data.
 */

/** Seconds since the page opened, kept in one place for every event on the page. */
let openedAt = 0;
/** The first value card counts once per view; reset when the page opens again in the same tab. */
let valueCounted = false;
const seconds = () => Math.min(3600, Math.max(0, Math.round((Date.now() - (openedAt || Date.now())) / 1000)));

/** A same-site path that linked here, or nothing. Pure. */
export function referrerPath(referrer: string, origin: string): string | undefined {
  try {
    const url = new URL(referrer);
    if (url.origin !== origin) return undefined;
    return url.pathname.slice(0, 200);
  } catch {
    return undefined;
  }
}

export function SampleCentreOpened({ country }: { country: "nz" | "au" }) {
  useEffect(() => {
    openedAt = Date.now();
    valueCounted = false;
    if (!oncePerTab(`sl_sample_centre_opened:${country}`)) return;
    const from = referrerPath(document.referrer, window.location.origin);
    trackEvent("sample_centre_opened", from ? { country, from } : { country });
  }, [country]);
  return null;
}


/** One step of three: sample_centre_step when half on screen, and the page's first value once. */
export function SampleStep({ step, value, id, children }: { step: 1 | 2 | 3; value: (typeof SAMPLE_CENTRE_VALUES)[number]; id: string; children: ReactNode }) {
  const ref = useRef<HTMLElement>(null);
  useSeen(ref, {
    threshold: 0.4,
    onSeen: () => {
      trackEvent("sample_centre_step", { step, seconds: seconds() });
      if (!valueCounted) {
        valueCounted = true;
        trackEvent("sample_centre_value", { what: value, seconds: seconds() });
      }
    },
  });
  return (
    <section ref={ref} id={id} className="scroll-mt-24" data-testid={`sample-step-${step}`} aria-labelledby={`${id}-title`}>
      {children}
    </section>
  );
}

export function SampleStartButton({ step, className = "" }: { step: 1 | 2 | 3; className?: string }) {
  return (
    <Link
      href="/signup?plan=centre_starter"
      onClick={() => trackEvent("sample_centre_start_tap", { step, seconds: seconds() })}
      className={`btn-primary min-h-[48px] justify-center px-5 ${className}`}
      data-testid="sample-centre-start"
    >
      Start your centre free <ArrowRight className="h-4 w-4" />
    </Link>
  );
}

/**
 * The walkthrough film's slot. Renders nothing until lib/sample-centre.ts
 * WALKTHROUGH_FILM names a file in public/film. Then it is the shared film
 * frame (components/marketing/GuideFilm): the still first, nothing fetched
 * until play, the small file on a phone, the country's own rooms.
 */
export function WalkthroughFilm({ file, country }: { file: string | null; country: "nz" | "au" }) {
  if (!file) return null;
  return <GuideFilm film="walkthrough" surface="centre" variant={country} />;
}

/** The legend for "where each line came from", read from the client module that owns the words. */
export function SourcesLegendLine({ className = "" }: { className?: string }) {
  return <p className={className}>{sourcesLegend("leader")}</p>;
}
