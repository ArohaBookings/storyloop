import { Smartphone } from "lucide-react";
import { appStoreNote } from "@/lib/plan-source";

/**
 * Where a card, a checkout or a Cancel button would stand for somebody who pays
 * through the App Store (29 Dec 2026). Only Apple can change what Apple charges,
 * so it says where to go and has nothing to press.
 */
export default function AppStorePlanNote({ status, className = "" }: { status: string | null | undefined; className?: string }) {
  const { title, body } = appStoreNote(status);
  return (
    <div className={`flex items-start gap-3 rounded-3xl border border-clay-200 bg-cream-50 p-5 ${className}`} data-testid="app-store-plan">
      <Smartphone className="mt-1 h-5 w-5 flex-shrink-0 text-clay-700" aria-hidden="true" />
      <div className="min-w-0">
        <h2 className="font-display text-xl font-bold text-ink-900">{title}</h2>
        <p className="mt-1 text-base leading-relaxed text-ink-700">{body}</p>
      </div>
    </div>
  );
}
