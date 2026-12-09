"use client";

import { useEffect, useState } from "react";
import { Check, Copy, Send, Users, X } from "lucide-react";
import { trackEvent } from "@/lib/analytics/track-event";

/** Hidden on this device once she taps "Not now". */
export const ROOM_PARTNER_HIDDEN_KEY = "storyloop:room-partner:hidden";

/**
 * "Bring your room partner" (9 December 2026): the existing give-a-month,
 * get-a-month referral, put where an educator who already writes stories sees
 * it (History, from three stories, not for centre accounts, whose team is
 * already covered). The reward is the referral's own: their first month free,
 * a month free for her when they pay, up to five (lib/referrals.ts).
 */
export default function RoomPartnerCard() {
  const [url, setUrl] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [canShare, setCanShare] = useState(false);

  useEffect(() => {
    let cancelled = false;
    try {
      if (window.localStorage.getItem(ROOM_PARTNER_HIDDEN_KEY)) return;
    } catch {
      // No storage: show it; "Not now" then hides it for this visit only.
    }
    setCanShare(typeof navigator !== "undefined" && typeof navigator.share === "function");
    fetch("/api/referrals")
      .then((response) => (response.ok ? response.json() : null))
      .then((data: { shareUrl?: string | null } | null) => {
        if (cancelled || !data?.shareUrl) return;
        setUrl(data.shareUrl);
        trackEvent("ui_action", { action: "room_partner_shown", page: "/history" });
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);

  if (!url) return null;

  const hide = () => {
    try {
      window.localStorage.setItem(ROOM_PARTNER_HIDDEN_KEY, new Date().toISOString());
    } catch {
      // Storage blocked: hidden for this visit.
    }
    trackEvent("ui_action", { action: "room_partner_hidden", page: "/history" });
    setUrl(null);
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      window.prompt("Copy your link", url);
    }
    trackEvent("ui_action", { action: "room_partner_copied", page: "/history" });
  };

  const share = async () => {
    try {
      await navigator.share({ text: "I use StoryLoop to write my learning stories. With my link your first month is free:", url });
      trackEvent("ui_action", { action: "room_partner_sent", page: "/history" });
    } catch {
      // Closed the share sheet: nothing to do.
    }
  };

  return (
    <section className="card mb-5 flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between" data-testid="room-partner">
      <div className="flex items-start gap-3">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl bg-sage-700 text-paper">
          <Users className="h-4 w-4" />
        </div>
        <div>
          <h2 className="font-display text-base font-bold text-ink-900">Bring your room partner</h2>
          <p className="text-sm text-ink-600">Their first month is free. You get a month free when they start paying, up to five.</p>
        </div>
      </div>
      <div className="flex shrink-0 items-center gap-2">
        {canShare ? (
          <button type="button" onClick={share} className="btn-primary px-4 py-2 text-sm">
            <Send className="h-4 w-4" /> Send my link
          </button>
        ) : null}
        <button type="button" onClick={copy} className={canShare ? "btn-secondary px-4 py-2 text-sm" : "btn-primary px-4 py-2 text-sm"}>
          {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />} {copied ? "Copied" : "Copy my link"}
        </button>
        <button type="button" onClick={hide} aria-label="Not now" className="rounded-full p-2 text-ink-400 hover:bg-cream-50 hover:text-ink-700">
          <X className="h-4 w-4" />
        </button>
      </div>
    </section>
  );
}
