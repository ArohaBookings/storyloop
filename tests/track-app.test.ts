import assert from "node:assert/strict";
import test from "node:test";
import { NextRequest } from "next/server";
import { POST } from "../app/api/track/route";
import { eventDevice, eventPerson } from "../lib/analytics/who-sent-it";
import { REWA } from "./fixtures/app-person";
import { MemorySupabase } from "./fixtures/memory-supabase";

/**
 * The iPhone app's events (29 Dec 2026), counted under the right person and the right device. Everything a browser
 * sends is counted as it was.
 */
const APP = "StoryLoop-iOS/1.0 (iPhone; iOS 26.2)";
const headers = (more: Record<string, string>) => new Headers(more);

test("the app is a phone or a tablet, never a computer, and a browser is what it says it is", () => {
  const ios = { "x-storyloop-app": "ios" };
  assert.equal(eventDevice(headers({ ...ios, "user-agent": APP })), "mobile");
  assert.equal(eventDevice(headers({ ...ios, "user-agent": "StoryLoop-iOS/1.0 (iPad; iOS 26.2)" })), "tablet");
  assert.equal(eventDevice(headers({ ...ios, "user-agent": "StoryLoop-iOS/1.0" })), "mobile", "the app's first builds did not say which");
  assert.equal(eventDevice(headers(ios)), "mobile");
  assert.equal(eventDevice(headers({ "user-agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Safari/605.1.15" })), "desktop");
  assert.equal(eventDevice(headers({ "user-agent": "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0) Mobile Safari" })), "mobile");
  assert.equal(eventDevice(headers({})), "unknown");
});

test("the app's person comes from its token, checked; a browser's from its own cookie, with no question asked", async () => {
  const asked: string[] = [];
  const client = { auth: { getUser: async () => { asked.push("user"); return { data: { user: { id: REWA } } }; }, getSession: async () => { asked.push("session"); return { data: { session: { user: { id: "somebody-in-a-cookie" } } } }; } } } as never;
  assert.equal(await eventPerson(client, headers({ "x-storyloop-app": "ios", authorization: "Bearer a.b.c" })), REWA);
  assert.equal(await eventPerson(client, headers({ "user-agent": "Mozilla/5.0" })), "somebody-in-a-cookie");
  assert.deepEqual(asked, ["user", "session"]);
  const out = { auth: { getUser: async () => ({ data: { user: null } }), getSession: async () => ({ data: { session: null } }) } } as never;
  assert.equal(await eventPerson(out, headers({ "x-storyloop-app": "ios", authorization: "Bearer a.b.c" })), null, "a sign in that has run out");
  assert.equal(await eventPerson(out, headers({ "x-storyloop-app": "ios" })), null, "nobody signed in yet");
});

test("every event the app is asked to send is one the server keeps", async () => {
  const events = [
    "app_generate_click", "app_story_shown", "app_story_error", "app_clarification", "notes_photo", "app_note_english", "app_first_note_started", "app_first_story_done", "app_story_copied",
    "app_story_edit_started", "app_story_regenerated", "words_kept_shown", "wall_shown", "demo_started", "demo_completed", "demo_limit", "app_statement_started", "app_statement_completed", "app_statement_error",
    "room_sorted", "room_started", "room_story_done", "room_story_failed", "room_finished",
  ];
  const db = new MemorySupabase();
  for (const event of events) {
    const response = await POST(new NextRequest("https://storyloop.space/api/track", { method: "POST", headers: { "x-storyloop-app": "ios", "user-agent": APP }, body: JSON.stringify({ event, sessionId: "run-1", userId: REWA, path: "/ios/write", consent: "essential" }) }));
    assert.deepEqual(await response.json(), { ok: true });
  }
  const rows = db.rows("page_events");
  assert.deepEqual(rows.map((row) => row.event_type), events);
  assert.ok(rows.every((row) => row.device === "mobile" && row.user_id === REWA && row.path === "/ios/write"));
});
