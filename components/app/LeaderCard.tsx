"use client";

import { useEffect, useRef, useState } from "react";
import { UserCheck, X } from "lucide-react";
import { trackEvent } from "@/lib/analytics/track-event";
import { LEADER_CHECK_RETRY_MS, leaderCardHeading, leaderCopyOutcome, leaderServerAnswer, type LeaderCardMode, type LeaderCardTrigger } from "@/lib/leader-card";

/**
 * "Send this to my leader" (lib/leader-card.ts): mounted under a story after
 * she copies it, or (LEADER_PUSH_ON) when it was saved from her third on. It asks the server once whether to show (the server
 * offers it once ever), and shows quietly in the page, never over it. "Send it
 * to my leader" opens the story's own leader check (the caller's onSend); "No
 * thanks" hides it for good.
 *
 * One prompt per story (lib/one-prompt.ts): canShow false means another card
 * already holds this story's slot, so it does not even ask; onShown tells the
 * page it took the slot; onDeclined tells it one of the card's rules said no for
 * this story, so a copy may count toward the review ask (R8, fourth pass: a failed
 * check is not a no; with LEADER_PUSH_ON off it still declines, as before).
 * Events (3 Dec 2026, F5): leader_prompt_shown and leader_prompt_tap (and, R5,
 * leader_prompt_withdrawn when a rule takes a painted card back), funnel
 * steps with the story's id and what brought the card (a copy, her third saved
 * story, or a later one); never a word of the story. trigger is fixed when the
 * server is asked, so a copy after a saved-story card does not relabel it.
 *
 * mode (lib/leader-card.ts leaderCardMount; RR-1 second pass, R1 third pass):
 * "with_story": the page already asked "eligible" while the story was being
 * written and the server said yes. The card is then in the page
 * from its first paint, together with the story, so nothing moves under her. It
 * takes the slot and records leader_prompt_shown at once, then sends "check" in
 * the background (keepalive) so the once-ever offer is kept on the server. If
 * one of the card's rules answers no (another tab took the offer), the card
 * hides and the page is told it was declined; on anything else (a failed or
 * refused request, a lapsed sign-in, the rate limit, a server error) the card
 * stays: hiding it would move the story (R3, third pass). If the screen is not
 * free in its first frame it never shows for that story (rule A): it is never put
 * in later. "ask" (the copy card): it asks first and shows only on a yes, as
 * before. "silent": it already answered for this story, or a card was shown on
 * this page: nothing is asked and nothing is painted, so a card that left with
 * its story never comes back when the story is put back (after the wall).
 */
export default function LeaderCard({
  storyId,
  onSend,
  canShow = true,
  onShown,
  onDeclined,
  onChecking,
  trigger = "copy",
  mode = "ask",
}: {
  storyId: string;
  trigger?: LeaderCardTrigger;
  mode?: LeaderCardMode;
  onSend: () => void;
  canShow?: boolean;
  onShown?: () => void;
  onDeclined?: () => void;
  /** R7 (fourth pass): true when the copy card sends its check, false when it settles, even after unmount. */
  onChecking?: (busy: boolean) => void;
}) {
  const [show, setShow] = useState(mode === "with_story");
  const asked = useRef("");
  const [askedWith, setAskedWith] = useState<LeaderCardTrigger>(trigger);
  // Read when the answer arrives, without asking again when it changes.
  const shown = useRef(onShown);
  useEffect(() => { shown.current = onShown; }, [onShown]);
  const declined = useRef(onDeclined);
  useEffect(() => { declined.current = onDeclined; }, [onDeclined]);
  const checking = useRef(onChecking);
  useEffect(() => { checking.current = onChecking; }, [onChecking]);
  // RR-4: an answer that arrives after the card has left the page (a new story, Generate again)
  // changes nothing: no state, no onShown, no leader_prompt_shown.
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  useEffect(() => {
    if (!storyId || asked.current === storyId) return;
    const why = trigger;
    if (mode === "silent") {
      // R1: it already answered for this story (or a card was shown on this page): never ask, never paint.
      asked.current = storyId;
      return;
    }
    if (mode === "with_story") {
      asked.current = storyId;
      setAskedWith(why);
      if (!canShow) {
        // Rule A: a saved-story card that is not in its story's first paint is never put in later.
        setShow(false);
        declined.current?.();
        return;
      }
      shown.current?.();
      trackEvent("leader_prompt_shown", { story_id: storyId, trigger: why });
      const check = () =>
        fetch("/api/leader-card", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "check", storyId, trigger: why }), keepalive: true })
          .then(async (response) => leaderServerAnswer(response.ok, await response.json().catch(() => null)))
          .catch(() => "error" as const);
      void check().then((answer) => {
        if (answer === "error") {
          // R6: the once-ever offer may not have been kept (offline right after the save). Send check once
          // more a few seconds later, then give up quietly. Its answer changes nothing on screen: a no there is
          // most likely this card's own first check, kept after all, and the card must not move her story.
          window.setTimeout(() => void check(), LEADER_CHECK_RETRY_MS);
          return;
        }
        // R3: only a RULE "no" takes a painted card away. An error, a refused request, a lapsed
        // sign-in or the rate limit leaves it where it is: hiding it would move her story.
        if (answer !== "no") return;
        // R5: leader_prompt_shown already went, so the weekly numbers count this one back out.
        trackEvent("leader_prompt_withdrawn", { story_id: storyId, trigger: why });
        if (!mounted.current) return;
        setShow(false);
        declined.current?.();
      });
      return;
    }
    if (!canShow) return;
    asked.current = storyId;
    setAskedWith(why);
    // R7: the page asks no "eligible" while this check is out (it may be keeping the once-ever offer).
    checking.current?.(true);
    fetch("/api/leader-card", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "check", storyId, trigger: why }) })
      .then(async (response) => leaderServerAnswer(response.ok, await response.json().catch(() => null)))
      .catch(() => "error" as const)
      .finally(() => checking.current?.(false))
      .then((answer) => {
        if (!mounted.current) return;
        // R8: read the one way (leaderServerAnswer). Only a rule no counts as her answer for this page; a
        // failed check shows nothing and marks nothing, so a later ask (her next saved story) may still come.
        const outcome = leaderCopyOutcome(answer);
        if (outcome === "ask_again") {
          asked.current = "";
          return;
        }
        if (outcome === "declined") {
          declined.current?.();
          return;
        }
        setShow(true);
        shown.current?.();
        trackEvent("leader_prompt_shown", { story_id: storyId, trigger: why });
      });
    // trigger and mode are read when first asked, never a reason to ask again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storyId, canShow]);

  // Another card took this story's slot first: this one stays out of sight.
  if (!show || !canShow) return null;

  const send = () => {
    trackEvent("leader_prompt_tap", { story_id: storyId, trigger: askedWith, choice: "send" });
    setShow(false);
    // Scroll once the card has left the page: started together, the panel would
    // land short by the card's own height, its heading off the top of a phone.
    window.requestAnimationFrame(() => window.requestAnimationFrame(() => onSend()));
  };

  const noThanks = () => {
    trackEvent("leader_prompt_tap", { story_id: storyId, trigger: askedWith, choice: "no" });
    setShow(false);
    void fetch("/api/leader-card", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "dismiss" }) }).catch(() => {});
  };

  return (
    <section className="min-w-0 rounded-2xl border border-sage-200 bg-sage-50/70 p-3.5 sm:p-4" aria-label="Send this to your leader" data-testid="leader-card" data-trigger={askedWith}>
      <div className="flex items-start justify-between gap-2">
        <p className="min-w-0 text-sm font-bold text-ink-900" data-testid="leader-card-heading">{leaderCardHeading(askedWith)}</p>
        <button type="button" onClick={noThanks} aria-label="No thanks" className="-mr-1 -mt-1 flex h-9 w-9 flex-none items-center justify-center rounded-full text-ink-400 hover:bg-sage-100 hover:text-ink-700">
          <X className="h-4 w-4" />
        </button>
      </div>
      <p className="mt-0.5 text-sm leading-relaxed text-ink-700">
        Send it for a quick look. They read it with your note beside it, need no account, and can answer in about two minutes.
      </p>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <button type="button" onClick={send} className="btn-primary min-h-[44px] px-4 text-sm" data-testid="leader-card-send">
          <UserCheck className="h-4 w-4" /> Send it to my leader
        </button>
        <button type="button" onClick={noThanks} className="btn-ghost min-h-[44px] px-3 text-sm" data-testid="leader-card-no">
          No thanks
        </button>
      </div>
    </section>
  );
}
