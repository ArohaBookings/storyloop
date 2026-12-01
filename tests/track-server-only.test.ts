import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { EVENTS } from "../lib/analytics/events";

// 2 Dec 2026: /api/track refuses the events only the server writes, so a browser cannot forge them.
test("/api/track drops every server-only event before it is stored", () => {
  const serverOnly = Object.entries(EVENTS).filter(([, event]) => event.where.startsWith("server:")).map(([name]) => name);
  for (const name of ["welcome_email_opened", "leader_email_sent"]) assert.ok(serverOnly.includes(name), name);
  const route = readFileSync("app/api/track/route.ts", "utf8");
  assert.match(route, /const SERVER_ONLY_EVENTS = new Set<string>\(Object\.entries\(EVENTS\)\.filter\(\(\[, event\]\) => event\.where\.startsWith\("server:"\)\)/);
  // Checked with the allow list, before consent, the rate limit or any insert.
  const guard = route.indexOf("SERVER_ONLY_EVENTS.has(eventType)");
  assert.ok(guard > 0 && guard < route.indexOf("consumeRateLimit({") && guard < route.indexOf('.from("page_events").insert('));
  // The server's own writes do not pass through /api/track.
  for (const file of ["app/api/email/o/route.ts", "lib/email/leader-check.ts"]) assert.doesNotMatch(readFileSync(file, "utf8"), /\/api\/track/, file);
});
