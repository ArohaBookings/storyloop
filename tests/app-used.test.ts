import { dbTime, loggedBy, person, setClock, startServer, uuid, type Row } from "./fixtures/app-server";
import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import { POST as used } from "../app/api/app/used/route";
import { CODES, USED } from "../lib/app/used";

/** What is used in the app, counted by us and nobody else (29 December 2026). Made-up people only. */
const NOW = "2026-12-29T07:30:00Z";
setClock(NOW);
const PANIA = person(1, "Pania");
const JOSH = person(2, "Josh");
const PHONE = uuid(1, "1");
const AT = "2026-12-29T07:00:00Z";

type Server = ReturnType<typeof startServer>;
const world = () => startServer({ people: [PANIA, JOSH] });
const send = (server: Server, events: unknown, more: Row = {}, who: typeof PANIA | null = PANIA, headers: Record<string, string> = {}) =>
  (who ? server.as(who) : server.signedOut).post("/api/app/used", used, { events, installId: PHONE, ...more }, { headers });
const kept = (server: Server) => server.tables.page_events;
const names = (server: Server) => kept(server).map((one) => one.event_type);
const nothing = ({ status, text }: { status: number; text: string }) => assert.deepEqual([status, text], [204, ""]);

test("what somebody used is kept under their own account, at the time it happened, and nothing else about it", async () => {
  const server = world();
  nothing(await send(server, [{ e: "say_used", at: AT }, { e: "story_done", at: "2026-12-29T07:04:10.250Z" }]));
  assert.deepEqual(kept(server).map((one) => Object.fromEntries(Object.entries(one).filter(([key]) => key !== "id"))), [
    { event_type: "app_say_used", session_id: `app-${PANIA.id}`, user_id: PANIA.id, path: "app", referrer_host: null, utm_source: null, utm_medium: null, utm_campaign: null, device: null, country: null, metadata: { app: "ios" }, created_at: dbTime(AT) },
    { event_type: "app_story_done", session_id: `app-${PANIA.id}`, user_id: PANIA.id, path: "app", referrer_host: null, utm_source: null, utm_medium: null, utm_campaign: null, device: null, country: null, metadata: { app: "ios" }, created_at: dbTime("2026-12-29T07:04:10.250Z") },
  ]);
});

test("before there is an account it is one phone, by a number nobody can turn back into the phone's own", async () => {
  const server = world();
  await send(server, [{ e: "first_page", at: AT }], {}, null);
  await send(server, [{ e: "first_story_begun", at: AT }], {}, null);
  await send(server, [{ e: "first_page", at: AT }], { installId: uuid(2, "1") }, null);
  const [one, again, other] = kept(server);
  assert.deepEqual([one.user_id, one.path, one.metadata], [null, "app", { app: "ios" }]);
  assert.equal(one.session_id, again.session_id, "the same phone");
  assert.notEqual(one.session_id, other.session_id, "another phone");
  assert.match(String(one.session_id), /^[0-9a-f]{64}$/);
  assert.doesNotMatch(JSON.stringify(kept(server)), new RegExp(PHONE), "never the phone's own number");
});

test("whose it is comes from the sign in and never from what was sent", async () => {
  const server = world();
  await send(server, [{ e: "say_used", at: AT, user_id: PANIA.id, session_id: `app-${PANIA.id}`, event_type: "page_view", path: "/admin" }], { userId: PANIA.id, user_id: PANIA.id }, JOSH);
  await send(server, [{ e: "type_used", at: AT }], { userId: PANIA.id }, null);
  assert.deepEqual(kept(server).map((one) => [one.event_type, one.user_id, one.path]), [["app_say_used", JOSH.id, "app"], ["app_type_used", null, "app"]]);
});

test("only names on the list, and beside a name only a word from its own list: the rest is dropped and what is good is kept", async () => {
  const server = world();
  nothing(await send(server, [
    { e: "tool_opened", at: AT, tool: "threads" }, { e: "plan_seen", at: AT, why: "limit" }, { e: "error_shown", at: AT, code: "too_many" }, { e: "given_up", at: AT, where: "photo" },
    // Not names of ours.
    { e: "Tama", at: AT }, { e: "app_say_used", at: AT }, { e: "page_view", at: AT }, { e: "constructor", at: AT }, { e: 7, at: AT }, { at: AT }, null, "say_used", ["say_used"],
    // Ours, with somebody's words beside them.
    { e: "tool_opened", at: "2026-12-29T07:01:00Z", tool: "Tama" }, { e: "error_shown", at: "2026-12-29T07:01:00Z", code: "He said more sand", message: "He said more sand" },
    { e: "story_opened", at: AT, child: "Tama", title: "More sand", tool: "threads" }, { e: "given_up", at: "2026-12-29T07:01:00Z", where: { page: "photo" } },
  ]));
  assert.deepEqual(kept(server).map((one) => [one.event_type, one.metadata]), [
    ["app_tool_opened", { app: "ios", tool: "threads" }], ["app_plan_seen", { app: "ios", why: "limit" }], ["app_error_shown", { app: "ios", code: "too_many" }], ["app_given_up", { app: "ios", where: "photo" }],
    ["app_tool_opened", { app: "ios" }], ["app_error_shown", { app: "ios" }], ["app_story_opened", { app: "ios" }], ["app_given_up", { app: "ios" }],
  ]);
  assert.doesNotMatch(JSON.stringify(kept(server)), /Tama|sand/i);
});

test("fifty at most in one go", async () => {
  const server = world();
  nothing(await send(server, Array.from({ length: 80 }, (_, i) => ({ e: "story_opened", at: new Date(Date.parse(AT) + i * 1000).toISOString() }))));
  assert.equal(kept(server).length, 50);
});

test("a phone that was away for days is counted on the day it happened, and a clock that cannot be right when it arrived", async () => {
  const server = world();
  const day = "2026-12-20T03:00:00Z";
  await send(server, [{ e: "say_used", at: day }, { e: "type_used", at: "2027-06-01T00:00:00Z" }, { e: "photo_used", at: "2001-01-01T00:00:00Z" }, { e: "room_used", at: "yesterday" }, { e: "joined" }]);
  assert.deepEqual(kept(server).map((one) => one.created_at), [dbTime(day), ...Array(4).fill(dbTime(NOW))]);
});

test("sent twice, because the first answer was lost or both at once, it is counted once, and so is what was sent before in a longer list", async () => {
  const server = world();
  const first = [{ e: "say_used", at: AT }, { e: "tool_opened", at: AT, tool: "threads" }];
  const answers = await Promise.all([send(server, first), send(server, first)]);
  answers.forEach(nothing);
  await send(server, [...first, { e: "tool_opened", at: AT, tool: "words" }, { e: "story_done", at: "2001-01-01T00:00:00Z" }]);
  await send(server, [{ e: "story_done", at: "2001-01-01T00:00:00Z" }]);
  assert.deepEqual(names(server), ["app_say_used", "app_tool_opened", "app_tool_opened", "app_story_done"]);
  await send(server, first, {}, JOSH);
  assert.equal(kept(server).length, 6, "the same thing by somebody else is another one");
});

test("it says 204 whatever comes of it, because counting never stands in anybody's way", async () => {
  const server = world();
  const { result, log } = await loggedBy(async () => {
    nothing(await send(server, "say_used"));
    nothing(await send(server, []));
    nothing(await server.as(PANIA).post("/api/app/used", used, null));
    nothing(await server.as(PANIA).post("/api/app/used", used, undefined, { raw: "{ not json" }));
    nothing(await send(server, [{ e: "say_used", at: AT }], { installId: "Tama's phone" }, null));
    nothing(await send(server, [{ e: "say_used", at: AT }], { installId: undefined }, null));
    assert.equal(kept(server).length, 0);
    // A sign in that has run out: it is still that phone.
    nothing(await send(server, [{ e: "type_used", at: AT }], {}, { ...PANIA, token: "head.old.sign" }));
    assert.deepEqual(kept(server).map((one) => [one.event_type, one.user_id]), [["app_type_used", null]]);
    server.fail("page_events");
    nothing(await send(server, [{ e: "say_used", at: AT }]));
    server.mend();
    return names(server);
  });
  assert.deepEqual(result, ["app_type_used"]);
  assert.match(log, /App used was not kept/, "and we can see in our own log that it was not");
  assert.doesNotMatch(log, /say_used|Pania|example\.test/);
});

test("a phone that never stops is no longer counted, and neither is one address that says it is hundreds of phones", async () => {
  const server = world();
  const tap = (i: number) => [{ e: "story_opened", at: new Date(Date.parse(AT) + i * 1000).toISOString() }];
  for (let i = 0; i < 130; i += 1) nothing(await send(server, tap(i)));
  const mine = kept(server).length;
  assert.ok(mine >= 60 && mine < 130, String(mine));
  await send(server, tap(0), {}, JOSH);
  assert.equal(kept(server).length, mine + 1, "somebody else in the same room is");
  for (let i = 0; i < 400; i += 1) nothing(await send(server, tap(0), { installId: uuid(i, "2") }, null));
  assert.ok(kept(server).length - mine - 1 <= 300, String(kept(server).length));
  const before = kept(server).length;
  await send(server, tap(1), { installId: uuid(1, "3") }, null, { "x-forwarded-for": "198.51.100.9" });
  assert.equal(kept(server).length, before + 1, "a phone somewhere else is");
});

test("every refusal a route of the app's can give has its code on the list, so the owner can see which one people meet", () => {
  const files = (dir: string): string[] => readdirSync(dir).flatMap((name) => { const full = path.join(dir, name); return statSync(full).isDirectory() ? files(full) : /\.ts$/.test(name) ? [full] : []; });
  const codes = new Set([...files(path.join("lib", "app")), ...files(path.join("app", "api", "app"))].flatMap((file) => [...readFileSync(file, "utf8").matchAll(/refuse\(\d+, "(\w+)"/g)].map((match) => match[1])));
  assert.ok(codes.size > 40, String(codes.size));
  assert.deepEqual([...codes].filter((code) => !(CODES as readonly string[]).includes(code)), []);
});

test("every name has plain words for the owner's page", () => {
  assert.equal(Object.keys(USED).length, 35);
  for (const [name, words] of Object.entries(USED)) {
    assert.match(name, /^[a-z]+(_[a-z]+)*$/);
    assert.match(words, /^[A-Z][^.–—]{4,60}$/, name);
  }
  assert.equal(new Set(Object.values(USED)).size, 35, "no two of them read the same");
});
