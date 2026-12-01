"use client";

import Link from "next/link";
import { ArrowRight, ChevronRight } from "lucide-react";
import { trackEvent } from "@/lib/analytics/track-event";
import { EXAMPLES_HUB, EXAMPLES_HUB_CHILDREN, type ExamplesHubChild } from "@/lib/examples-hub";

const tap = (to: string) => trackEvent("examples_hub_tap", { page: window.location.pathname, to });

/** On /examples: a card for each examples page, by age and curriculum (F11). */
export function ExamplesHubCards() {
  return (
    <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4" data-testid="examples-hub">
      {EXAMPLES_HUB_CHILDREN.map((child) => (
        <li key={child.href} className="min-w-0">
          <Link
            href={child.href}
            onClick={() => tap(child.href)}
            className="flex h-full min-h-[44px] flex-col rounded-2xl border border-clay-200 bg-white p-4 shadow-soft transition-colors hover:border-clay-400"
          >
            <span className="flex items-center justify-between gap-2 font-semibold text-ink-900">
              {child.label} <ArrowRight className="h-4 w-4 flex-none text-clay-600" aria-hidden="true" />
            </span>
            <span className="mt-1 text-sm leading-snug text-ink-600">{child.line}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

/** On a child page: "Learning story examples > NZ", the way back up to the hub (F11). */
export function ExamplesHubCrumb({ child, className = "" }: { child: ExamplesHubChild; className?: string }) {
  return (
    <nav aria-label="Breadcrumb" className={`text-sm text-ink-600 ${className}`} data-testid="examples-crumb">
      <ol className="flex flex-wrap items-center gap-1">
        <li>
          <Link href={EXAMPLES_HUB.href} onClick={() => tap(EXAMPLES_HUB.href)} className="font-semibold text-clay-700 underline decoration-clay-300 underline-offset-2 hover:text-clay-900">
            All {EXAMPLES_HUB.label.toLowerCase()}
          </Link>
        </li>
        <li aria-hidden="true"><ChevronRight className="h-3.5 w-3.5" /></li>
        <li aria-current="page">{child.label}</li>
      </ol>
    </nav>
  );
}
