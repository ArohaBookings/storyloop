import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import SendToLeader, { leaderOfferedKey, leaderSendPlace, leaderSendPlaceAt } from "../components/app/SendToLeader";
import { EVENTS, LEADER_SEND_PLACES } from "../lib/analytics/events";

(globalThis as unknown as { React: typeof React }).React = React; // the components use the classic JSX runtime

// 25 Nov 2026 integration: the send card records where it is (a story, the
// statement page, the statement wall) on leader_send_offered and leader_check_sent.

test("the send card accepts story, statement and wall, and records what it was given", () => {
  for (const where of ["story", "statement", "wall"] as const) {
    assert.ok((LEADER_SEND_PLACES as readonly string[]).includes(where));
    assert.equal(leaderSendPlace("set", where), where);
    assert.equal(leaderSendPlace("story", where), where);
  }
  assert.equal(leaderSendPlace("set"), "statement", "a set with no place is the statement page, as before");
  assert.equal(leaderSendPlace("story"), "history", "a story with no place is History, as before");
  assert.equal(leaderSendPlace("set", "nowhere" as never), "statement");
  const html = renderToStaticMarkup(React.createElement(SendToLeader, { kind: "set", pieces: [{ childFirstName: "Mia", mode: "transition", framework: "TW", note: "n", draft: {}, at: 0 } as never], where: "wall" }));
  assert.match(html, /data-testid="send-to-leader" data-kind="set" data-where="wall"/);
});

test("the statement wall passes wall, and both events carry the place", () => {
  assert.match(readFileSync("components/app/AppLimitWall.tsx", "utf8"), /<SendToLeader kind="set" pieces=\{centrePieces\} where="wall" \/>/);
  const panel = readFileSync("components/app/SendToLeader.tsx", "utf8");
  // F2b (3 Dec 2026): the offer is recorded where the card is seen, once per story per tab.
  assert.match(panel, /trackEvent\("leader_send_offered", props\.kind === "story"\s*\? \{ kind: props\.kind, where: seenPlace, story_id: id \}\s*: \{ kind: props\.kind, where: seenPlace \}\)/);
  assert.match(panel, /useSeen\(card, \{/);
  assert.match(panel, /if \(!oncePerTab\(leaderOfferedKey\(props\.kind, id, seenPlace\)\)\) return;/);
  assert.doesNotMatch(panel, /offered\.current = true/, "no longer fired once per mount");
  assert.match(panel, /trackEvent\("leader_check_sent", \{\s*kind: props\.kind,\s*where: place,/);
  const specs = EVENTS as unknown as Record<string, { keys: Record<string, unknown> }>;
  assert.ok(specs.leader_check_sent.keys.where, "leader_check_sent accepts where");
  assert.ok(specs.leader_send_offered.keys.where);
});

test("F2b: the offer's place is read from the path when the card is seen", () => {
  assert.equal(leaderSendPlaceAt("story", null, "/generate"), "generate");
  assert.equal(leaderSendPlaceAt("story", "history", "/generate"), "generate", "LeaderCheck's late flip no longer matters");
  assert.equal(leaderSendPlaceAt("story", undefined, "/history"), "history");
  assert.equal(leaderSendPlaceAt("story", "story", "/children/abc"), "story");
  assert.equal(leaderSendPlaceAt("story", undefined, "/dashboard"), "history", "unknown page keeps the old default");
  assert.equal(leaderSendPlaceAt("set", undefined, "/statement"), "statement");
  assert.equal(leaderSendPlaceAt("set", "wall", "/generate"), "wall", "a set is never relabelled by the path");
  assert.equal(leaderSendPlaceAt("story", null, "/generateX"), "history");
});

test("F2b: one key per story, one per place for a set, and never a name", () => {
  assert.equal(leaderOfferedKey("story", "abc-123", "history"), "sl_leader_offered:abc-123");
  assert.equal(leaderOfferedKey("story", "abc-123", "generate"), "sl_leader_offered:abc-123", "same story on two pages counts once");
  assert.equal(leaderOfferedKey("set", "set", "wall"), "sl_leader_offered:set:wall");
  assert.notEqual(leaderOfferedKey("set", "set", "wall"), leaderOfferedKey("set", "set", "statement"));
});
