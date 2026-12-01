import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { renderLifecycleEmail } from "../lib/email/templates";
import { shouldTrack, TRACK_OPENS, verifyLink, withTracking } from "../lib/email/tracking";
import { isMarketing } from "../lib/email/brain";
import { WELCOME_OPENS_ON } from "../lib/build-switches";

// F2c (3 Dec 2026): the welcome email carries the open pixel and tracked links,
// so opens are measured, and it stays transactional in the brain. Receipts never do.
const EVENT = "11111111-2222-4333-8444-555555555555";
const USER = "00000000-0000-4000-8000-000000000001";

test("only the welcome email joins marketing mail in being tracked", () => {
  assert.deepEqual([...TRACK_OPENS], ["welcome"]);
  assert.equal(isMarketing("welcome"), false, "the welcome email stays transactional: no cap, no quiet hours");
  assert.equal(shouldTrack("welcome", false, true), true);
  assert.equal(shouldTrack("payment_succeeded", false, true), false, "a receipt is never tracked");
  assert.equal(shouldTrack("payment_succeeded", true, false), true, "marketing mail is tracked as before");
});

test("WELCOME_OPENS_ON off: the welcome email exactly as before, no pixel, no tracked links", () => {
  assert.equal(typeof WELCOME_OPENS_ON, "boolean");
  assert.equal(shouldTrack("welcome", false, false), false);
  // The route writes welcome_email_opened only while the switch is on.
  assert.match(readFileSync("app/api/email/o/route.ts", "utf8"), /if \(WELCOME_OPENS_ON && row && isOpenCounted\(row\.email_type\)\) \{/);
  // send.ts decides with shouldTrack, whose default is the switch.
  const send = readFileSync("lib/email/send.ts", "utf8");
  assert.match(send, /const tracked = shouldTrack\(params\.type, marketing\);/);
  assert.match(send, /const html = tracked \? withTracking\(final\.html, eventId\) : final\.html;/);
  assert.match(send, /\.\.\.\(tracked \? \{ tracked: true \} : \{\}\)/);
});

test("the tracked welcome email gains a signed pixel and a tracked /generate link", () => {
  const email = renderLifecycleEmail({ type: "welcome", userId: USER, recipient: "test@example.com", name: "Test" });
  const html = withTracking(email.html, EVENT);
  const pixel = html.match(/\/api\/email\/o\?e=([0-9a-f-]+)&amp;s=([A-Za-z0-9_-]+)"/);
  assert.ok(pixel, "the pixel is there");
  assert.equal(pixel![1], EVENT);
  assert.ok(verifyLink(EVENT, "open", pixel![2]), "its signature checks");
  assert.match(html, /\/api\/email\/c\?e=[0-9a-f-]+&amp;u=%2Fgenerate/, "the /generate button goes through the click route");
  assert.doesNotMatch(html, /test@example\.com.*api\/email\/o/, "the address is never in the pixel");
  // Not tracked: the plain email has neither.
  assert.doesNotMatch(email.html, /\/api\/email\/(o|c)\?/);
});

test("a forged or unsigned pixel load records nothing", () => {
  assert.equal(verifyLink(EVENT, "open", "x".repeat(32)), false);
  assert.equal(verifyLink(EVENT, "open", ""), false);
  const route = readFileSync("app/api/email/o/route.ts", "utf8");
  assert.match(route, /if \(isEventId\(eventId\) && verifyLink\(eventId, "open", signature\)\) \{/);
  assert.match(route, /event: "welcome_email_opened"/);
  assert.doesNotMatch(route, /recipient/, "the event never carries the address");
});

test("a browser cannot pass for the server's open row: the source key is dropped", async () => {
  const { sanitizeEventMetadata } = await import("../lib/analytics/events");
  assert.deepEqual(sanitizeEventMetadata("welcome_email_opened", { first: true, source: "server" }), { first: true });
  assert.match(readFileSync("app/api/email/o/route.ts", "utf8"), /metadata: \{ first: true \}/, "only the first load writes a row");
});

test("WELCOME_OPENS_ON: /privacy section 10 says so exactly while the switch is on, and not a word off", () => {
  const privacy = readFileSync("app/privacy/page.tsx", "utf8");
  assert.ok(privacy.includes(
    '"Our welcome email and our product tips carry a tiny image and links that pass through storyloop.space, so we can tell whether an email was opened and which link was tapped; we keep that with your account only to judge whether our emails are useful, and never share it."',
  ));
  assert.match(privacy, /It is never used to show you personalised ads\." \+ \(WELCOME_OPENS_ON \? ` \$\{WELCOME_OPENS_SENTENCE\}` : ""\) \},/);
  assert.ok(!/—/.test(privacy.match(/const WELCOME_OPENS_SENTENCE =[\s\S]*?;\n/)![0]));
});

test("WELCOME_OPENS_ON: /privacy section 2 names the welcome email beside the tips and offers emails only while the switch is on", () => {
  const privacy = readFileSync("app/privacy/page.tsx", "utf8");
  assert.ok(privacy.includes('In our tips and offers emails" + (WELCOME_OPENS_ON ? " and our welcome email" : "") + " (not billing or account emails), we record'));
});
