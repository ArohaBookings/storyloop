"use client";

import { Printer } from "lucide-react";
import { trackEvent } from "@/lib/analytics/track-event";
import { PGC_PATH } from "@/lib/pgc-evidence";

/**
 * Prints the blank one-page sheet on /professional-growth-cycle-evidence. The
 * page's print stylesheet keeps only #pgc-sheet, so the browser's own Print
 * gives the same single page. Counts the tap (page path only).
 */
export default function PgcPrintButton({ className = "btn-secondary" }: { className?: string }) {
  return (
    <button
      type="button"
      className={`${className} inline-flex min-h-[44px] items-center justify-center gap-2 print:hidden`}
      onClick={() => {
        trackEvent("pgc_record_print", { page: PGC_PATH });
        window.print();
      }}
    >
      <Printer className="h-4 w-4" aria-hidden="true" /> Print or save as PDF
    </button>
  );
}
