"use client";

import { useEffect, useState } from "react";
import { Check, Copy } from "lucide-react";
import { trackEvent } from "@/lib/analytics/track-event";
import { oncePerTab } from "@/lib/use-seen";
import type { TrustDoc } from "@/lib/trust-pack";

/** trust_doc_open, once per document per tab (F8). */
export function TrustDocOpened({ doc }: { doc: TrustDoc }) {
  useEffect(() => {
    if (oncePerTab(`sl_trust_doc:${doc}`)) trackEvent("trust_doc_open", { doc });
  }, [doc]);
  return null;
}

/** Copy the parent letter (or any template) with the centre's name filled in. */
export function TrustCopy({ doc, template }: { doc: TrustDoc; template: string }) {
  const [centre, setCentre] = useState("");
  const [copied, setCopied] = useState(false);
  const text = centre.trim() ? template.replaceAll("[Centre name]", () => centre.trim().slice(0, 80)) : template;
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      trackEvent("trust_doc_copy", { doc });
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      setCopied(false);
    }
  };
  return (
    <div className="mt-4 print:hidden" data-testid="trust-copy">
      <label htmlFor="trust-centre" className="block text-sm font-semibold text-ink-900">Your centre&apos;s name</label>
      <input id="trust-centre" value={centre} onChange={(event) => setCentre(event.target.value)} maxLength={80} className="input mt-1 max-w-sm" autoComplete="organization" />
      <pre className="mt-3 whitespace-pre-wrap rounded-2xl border border-clay-100 bg-cream-50 p-4 font-sans text-sm leading-relaxed text-ink-800" data-testid="trust-template">{text}</pre>
      <button type="button" onClick={copy} className="btn-primary mt-3 min-h-[44px] px-4 text-sm">
        {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />} {copied ? "Copied" : "Copy the letter"}
      </button>
    </div>
  );
}
