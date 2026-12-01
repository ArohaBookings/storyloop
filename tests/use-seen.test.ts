import assert from "node:assert/strict";
import test from "node:test";
import { isSeenEntry, observeSeen, oncePerTab, resetOncePerTabForTests, seenThresholds, type ObserverConstructor } from "../lib/use-seen";

// The shared "has this been on screen?" hook's hook-free core (3 Dec 2026, G0).

const entry = (ratio: number, visible = 0, screen = 800, isIntersecting = ratio > 0 || visible > 0) => ({
  isIntersecting,
  intersectionRatio: ratio,
  intersectionRect: { height: visible },
  rootBounds: { height: screen },
});

test("seen means half of it is visible, or a tall one covers half the screen", () => {
  assert.equal(isSeenEntry(entry(0.5), 0.5), true);
  assert.equal(isSeenEntry(entry(0.49999), 0.5), true, "rounding in the browser");
  assert.equal(isSeenEntry(entry(0.2, 160), 0.5), false, "a small part of a short card is not seen");
  // A card three screens tall: a third of it fills the whole screen.
  assert.equal(isSeenEntry(entry(0.33, 800), 0.5), true);
  assert.equal(isSeenEntry(entry(0.1, 300), 0.5), false);
  assert.equal(isSeenEntry(entry(0, 0, 800, false), 0.5), false);
  assert.equal(isSeenEntry(entry(0.01, 5), 0), true, "threshold 0 is any part, as LeaderCheck's near-the-screen");
  assert.equal(isSeenEntry({ isIntersecting: true, intersectionRatio: 0.3 }, 0.5), false, "no root size: the ratio decides");
  assert.deepEqual(seenThresholds(0.5), [0, 0.1, 0.25, 0.5]);
  assert.deepEqual(seenThresholds(0), [0]);
});

function fakeObserver() {
  const made: { callback: (entries: ReturnType<typeof entry>[]) => void; init: unknown; observed: unknown[]; disconnected: number }[] = [];
  const Observer = class {
    record: (typeof made)[number];
    constructor(callback: (entries: ReturnType<typeof entry>[]) => void, init?: unknown) {
      this.record = { callback, init, observed: [], disconnected: 0 };
      made.push(this.record);
    }
    observe(node: unknown) { this.record.observed.push(node); }
    disconnect() { this.record.disconnected += 1; }
  } as unknown as ObserverConstructor;
  return { Observer, made };
}

test("observeSeen calls back once, at the first seen entry, then stops watching", () => {
  const { Observer, made } = fakeObserver();
  let calls = 0;
  const node = {} as Element;
  observeSeen(node, () => { calls += 1; }, { rootMargin: "300px" }, Observer);
  assert.equal(made.length, 1);
  assert.deepEqual(made[0].observed, [node]);
  assert.deepEqual(made[0].init, { threshold: [0, 0.1, 0.25, 0.5], rootMargin: "300px" });
  made[0].callback([entry(0.2, 100)]);
  assert.equal(calls, 0);
  made[0].callback([entry(0.6)]);
  made[0].callback([entry(1)]);
  assert.equal(calls, 1);
  assert.ok(made[0].disconnected >= 1);
});

test("observeSeen's clean-up stops a later call; no observer at all counts as seen at once", () => {
  const { Observer, made } = fakeObserver();
  let calls = 0;
  const stop = observeSeen({} as Element, () => { calls += 1; }, {}, Observer);
  stop();
  made[0].callback([entry(1)]);
  assert.equal(calls, 0);
  observeSeen({} as Element, () => { calls += 1; }, {}, undefined);
  assert.equal(calls, 1);
});

test("oncePerTab: true the first time per key, then false; survives storage that throws", () => {
  resetOncePerTabForTests();
  const store = new Map<string, string>();
  const storage = { getItem: (key: string) => store.get(key) ?? null, setItem: (key: string, value: string) => void store.set(key, value) };
  assert.equal(oncePerTab("sl_leader_offered:a", storage), true);
  assert.equal(oncePerTab("sl_leader_offered:a", storage), false);
  assert.equal(oncePerTab("sl_leader_offered:b", storage), true);
  // A reload in the same tab: the page's memory is new, the tab's storage is not.
  resetOncePerTabForTests();
  assert.equal(oncePerTab("sl_leader_offered:a", storage), false);
  // A private window: storage throws, so it is once per page load.
  resetOncePerTabForTests();
  const broken = { getItem: () => { throw new Error("blocked"); }, setItem: () => { throw new Error("blocked"); } };
  assert.equal(oncePerTab("sl_words_kept:x", broken), true);
  assert.equal(oncePerTab("sl_words_kept:x", broken), false);
  assert.equal(oncePerTab("sl_words_kept:y", null), true);
  assert.equal(oncePerTab("sl_words_kept:y", null), false);
  resetOncePerTabForTests();
});
