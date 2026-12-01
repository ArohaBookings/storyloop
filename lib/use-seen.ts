"use client";

import { useEffect, useRef, useState, type RefObject } from "react";

/**
 * "Has this been on screen?" in one place (3 December 2026 build, groundwork
 * G0; CODEMAP section 1). Callers: the leader send card (F2b, fire
 * leader_send_offered only when the card is seen), the guide proof chip (F4),
 * "Your words kept" (F6) and the sample centre's value cards (F9). The older
 * copies in components/app/LeaderCheck.tsx and
 * components/marketing/DrafterSeen.tsx can move onto it later.
 *
 * Seen means: on screen (inside rootMargin) and either `threshold` of the
 * element is visible, or, for an element taller than the screen, it covers
 * `threshold` of the screen's height. The second rule matters on phones: a
 * card taller than twice the screen can never be half visible, and would
 * otherwise never count.
 *
 * Without IntersectionObserver (an old browser, a test) it counts as seen at
 * once, like LeaderCheck's copy, so nothing is hidden behind it.
 *
 * The hook-free parts (isSeenEntry, observeSeen, oncePerTab) are pure or take
 * their browser objects as arguments, so tests/use-seen.test.ts runs them in
 * node without React or a DOM.
 */

export type SeenOptions = {
  /** Share of the element (or of the screen, for a tall one) that must be visible. 0 = any part. Default 0.5. */
  threshold?: number;
  /** As IntersectionObserver's rootMargin, e.g. "300px" to count "near the screen". Default "0px". */
  rootMargin?: string;
};

type EntryLike = Pick<IntersectionObserverEntry, "isIntersecting" | "intersectionRatio"> & {
  intersectionRect?: { height: number } | null;
  rootBounds?: { height: number } | null;
};

type ObserverLike = { observe(node: Element): void; disconnect(): void };
export type ObserverConstructor = new (
  callback: (entries: EntryLike[]) => void,
  init?: { threshold?: number | number[]; rootMargin?: string },
) => ObserverLike;

const DEFAULT_THRESHOLD = 0.5;

function thresholdOf(options: SeenOptions): number {
  const value = options.threshold ?? DEFAULT_THRESHOLD;
  return Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : DEFAULT_THRESHOLD;
}

/** The observer's trigger points: enough steps that a tall element's growing share is noticed. Pure. */
export function seenThresholds(threshold: number): number[] {
  return [...new Set([0, 0.1, 0.25, threshold].filter((step) => step <= threshold))].sort((a, b) => a - b);
}

/** Whether one observer entry counts as seen. Pure. */
export function isSeenEntry(entry: EntryLike, threshold: number): boolean {
  if (!entry.isIntersecting) return false;
  if (threshold <= 0) return true;
  if (entry.intersectionRatio >= threshold - 0.001) return true;
  const screen = entry.rootBounds?.height ?? 0;
  const visible = entry.intersectionRect?.height ?? 0;
  return screen > 0 && visible >= screen * threshold - 0.5;
}

/**
 * Calls onSeen once, the first time the node is seen, then stops watching.
 * Returns the clean-up. Pass the observer constructor in tests; in the
 * browser it is the window's IntersectionObserver, and with none at all the
 * node counts as seen at once.
 */
export function observeSeen(
  node: Element,
  onSeen: () => void,
  options: SeenOptions = {},
  Observer: ObserverConstructor | undefined = typeof IntersectionObserver === "undefined" ? undefined : (IntersectionObserver as unknown as ObserverConstructor),
): () => void {
  if (!Observer) {
    onSeen();
    return () => {};
  }
  let done = false;
  const threshold = thresholdOf(options);
  const observer = new Observer(
    (entries) => {
      if (done || !entries.some((entry) => isSeenEntry(entry, threshold))) return;
      done = true;
      observer.disconnect();
      onSeen();
    },
    { threshold: seenThresholds(threshold), rootMargin: options.rootMargin ?? "0px" },
  );
  observer.observe(node);
  return () => {
    done = true;
    observer.disconnect();
  };
}

type StorageLike = Pick<Storage, "getItem" | "setItem">;
/** Keys claimed in this page load when sessionStorage cannot be used (a private window). */
const claimedInMemory = new Set<string>();

function sessionStore(): StorageLike | null {
  try {
    return typeof window === "undefined" ? null : window.sessionStorage;
  } catch {
    return null;
  }
}

/**
 * True the first time a key is claimed in this browser tab's session, false
 * after: "once per story per tab" for leader_send_offered (F2b) and
 * words_kept_shown (F6). Keys are short and chosen in code, such as
 * `sl_leader_offered:<storyId>`; never put a name or typed text in one.
 * When sessionStorage throws or is missing it falls back to once per page
 * load, so a private window still never counts twice in one view.
 */
export function oncePerTab(key: string, storage: StorageLike | null = sessionStore()): boolean {
  if (claimedInMemory.has(key)) return false;
  claimedInMemory.add(key);
  if (!storage) return true;
  try {
    if (storage.getItem(key) !== null) return false;
    storage.setItem(key, "1");
  } catch {
    // Storage full or blocked: the in-memory claim above still holds for this page load.
  }
  return true;
}

/** For tests only: forget the in-memory claims. */
export function resetOncePerTabForTests(): void {
  claimedInMemory.clear();
}

/**
 * True once the element behind `ref` has been seen (see the file header), and
 * calls `onSeen` that once. It never turns back to false.
 *
 *   const card = useRef<HTMLDivElement>(null);
 *   const seen = useSeen(card, { onSeen: () => trackEvent("guide_proof_seen", { page: location.pathname }) });
 *   return <div ref={card}>...</div>;
 *
 * `enabled: false` waits (for a switch that is off). The ref must be attached
 * on the render where `enabled` is true: for a card that renders later, pass
 * the same condition that renders it as `enabled`, or put the hook inside the
 * card's own component. An element over about ten screens tall may never
 * count (the observer steps stop at a tenth of it).
 */
export function useSeen(
  ref: RefObject<Element | null>,
  options: SeenOptions & { onSeen?: () => void; enabled?: boolean } = {},
): boolean {
  const [seen, setSeen] = useState(false);
  const onSeen = useRef(options.onSeen);
  useEffect(() => {
    onSeen.current = options.onSeen;
  });
  const { threshold, rootMargin, enabled = true } = options;
  useEffect(() => {
    const node = ref.current;
    if (seen || !enabled || !node) return;
    return observeSeen(node, () => {
      setSeen(true);
      onSeen.current?.();
    }, { threshold, rootMargin });
  }, [ref, seen, enabled, threshold, rootMargin]);
  return seen;
}
