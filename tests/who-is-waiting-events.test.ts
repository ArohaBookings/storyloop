import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { sanitizeEventMetadata } from "../lib/analytics/events";

/**
 * 15 Dec 2026: "Not written about lately" (History) sent no event, so its
 * reach and use could not be read from the data. It now sends two.
 */

test("the two events pass the analytics filter with only a page and a count", () => {
  assert.deepEqual(sanitizeEventMetadata("ui_action", { action: "who_waiting_shown", page: "/history", n: 4 }), { action: "who_waiting_shown", page: "/history", n: 4 });
  assert.deepEqual(sanitizeEventMetadata("ui_action", { action: "who_waiting_write", page: "/history" }), { action: "who_waiting_write", page: "/history" });
});

test("the card renders the counter and the counted button, and the button looks and goes where it did", () => {
  const card = readFileSync("components/app/WhoIsWaiting.tsx", "utf8");
  assert.match(card, /<WaitingShown n=\{view\.waiting\.length\} \/>/);
  assert.match(card, /<WaitingWriteLink \/>/);
  const events = readFileSync("components/app/WhoIsWaitingEvents.tsx", "utf8");
  assert.match(events, /href="\/generate"\s+className="btn-secondary shrink-0 self-start text-sm"/);
  assert.match(events, />\s*Write a story\s*<\/Link>/);
  assert.match(events, /oncePerTab\("storyloop:who-waiting:shown"\)/, "shown is counted once per tab");
});

test("each event carries only an action, a page and at most a count: no name, no story", () => {
  const events = readFileSync("components/app/WhoIsWaitingEvents.tsx", "utf8");
  const payloads = [...events.matchAll(/trackEvent\("ui_action", \{([^}]*)\}\)/g)].map((match) => match[1]);
  assert.equal(payloads.length, 2);
  for (const payload of payloads) {
    const keys = payload.split(",").map((part) => part.trim().split(":")[0].trim()).filter(Boolean);
    for (const key of keys) assert.ok(["action", "page", "n"].includes(key), key);
  }
});
