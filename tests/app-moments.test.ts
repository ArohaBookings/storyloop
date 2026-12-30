import { dbTime, loggedBy, person, setClock, startServer, uuid, type Row } from "./fixtures/app-server";
import assert from "node:assert/strict";
import test from "node:test";
import { DELETE, PATCH } from "../app/api/app/moments/[id]/route";
import { GET, POST } from "../app/api/app/moments/route";
import { momentLabel } from "../lib/app/moments";

/** Caught moments: kept with their own time, however late and however often they are sent. Made-up people only. */
setClock("2026-12-29T00:42:00Z");
const PANIA = person(1, "Pania");
const JOSH = person(2, "Josh");
const [NIKAU, ISLA, JOSHS] = [1, 2, 9].map((n) => uuid(n, "c"));
const id = (n: number) => uuid(n, "9");
const NOTE = "Nīkau put his gumboots on the wrong feet, laughed, and swapped them over.";

const moment = (n: number, over: Row = {}): Row => ({ id: id(n), user_id: PANIA.id, child_id: NIKAU, child_name: "Nīkau", note: NOTE, observed_at: `2026-12-2${n}T21:42:07.318Z`, created_at: "2026-12-28T22:00:00Z", ...over });
const room = (over: Record<string, Row[]> = {}, plan = "free") => startServer({
  people: [PANIA, JOSH],
  tables: {
    profiles: [{ id: PANIA.id, full_name: "Pania", plan, subscription_status: plan === "free" ? "free" : "active" }],
    child_profiles: [{ id: NIKAU, user_id: PANIA.id, name: "Nīkau" }, { id: ISLA, user_id: PANIA.id, name: "Isla" }, { id: JOSHS, user_id: JOSH.id, name: "Wren" }],
    ...over,
  },
});
type Room = ReturnType<typeof room>;
const send = (server: Room, body: unknown) => server.as(PANIA).post("/api/app/moments", POST, body);
const change = (server: Room, which: string, body: unknown) => server.as(PANIA).patch(`/api/app/moments/${which}`, PATCH, body, { params: { id: which } });
const remove = (server: Room, which: string) => server.as(PANIA).delete(`/api/app/moments/${which}`, DELETE, { params: { id: which } });

test("the moments waiting, newest first, each with a name for its row", async () => {
  const server = room({ daily_captures: [moment(1), moment(3, { child_id: null, child_name: null, status: "planned" }), moment(2, { status: "story_ready" }), moment(4, { status: "archived" }), moment(5, { user_id: JOSH.id })] });
  const { status, body } = await server.as(PANIA).get("/api/app/moments", GET);
  assert.equal(status, 200);
  assert.deepEqual(body.moments.map((one: Row) => [one.id, one.label, one.status]), [[id(3), "A moment, his gumboots", "planned"], [id(1), "Nīkau, his gumboots", "captured"]]);
  assert.deepEqual(body.moments[1], { id: id(1), childId: NIKAU, childName: "Nīkau", label: "Nīkau, his gumboots", note: NOTE, status: "captured", observedAt: dbTime("2026-12-21T21:42:07.318Z"), createdAt: dbTime("2026-12-28T22:00:00Z"), updatedAt: dbTime() });
  assert.equal(body.waiting, 2);
  assert.deepEqual(body.allowance, { limit: 10, used: 4, remaining: 6, allowed: true });
});

test("a hundred and fifty notes waiting are a hundred and fifty notes, not the newest hundred", async () => {
  const many = Array.from({ length: 150 }, (_, n) => moment(1, { id: uuid(n + 1, "7"), observed_at: new Date(Date.parse("2026-12-20T00:00:00Z") + n * 60_000).toISOString() }));
  const { body } = await room({ daily_captures: many }, "educator").as(PANIA).get("/api/app/moments", GET);
  assert.deepEqual([body.moments.length, body.waiting], [150, 150], "the phone takes one that is missing here as written up somewhere else");
});

test("a moment caught this morning and sent now says this morning", async () => {
  const server = room();
  const { status, body } = await send(server, { id: id(1), note: `  ${NOTE} `, childId: NIKAU, childName: "nikau", observedAt: "2026-12-28T21:42:07.318Z" });
  assert.equal(status, 201);
  assert.deepEqual([body.already, body.moment.id, body.moment.childId, body.moment.childName, body.moment.note, body.moment.observedAt], [false, id(1), NIKAU, "Nīkau", NOTE, dbTime("2026-12-28T21:42:07.318Z")]);
  assert.deepEqual(body.allowance, { limit: 10, used: 1, remaining: 9, allowed: true });
  assert.equal(server.tables.daily_captures[0].user_id, PANIA.id);
});

test("sent again, it is the same moment and counts once, one after another or both at once", async () => {
  const body = { id: id(1), note: NOTE, observedAt: "2026-12-28T21:42:07.318Z" };
  const server = room();
  await send(server, body);
  const again = await send(server, body);
  assert.deepEqual([again.status, again.body.already, again.body.allowance.used, server.tables.daily_captures.length], [200, true, 1, 1]);

  const both = room();
  const answers = await Promise.all([send(both, body), send(both, body)]);
  assert.deepEqual(answers.map((one) => one.status).sort(), [200, 201]);
  assert.equal(both.tables.daily_captures.length, 1);
});

test("changed on the phone before the first answer came back: sent again, the new words are the ones kept", async () => {
  const server = room();
  const first = { id: id(1), note: NOTE, childId: NIKAU, observedAt: "2026-12-28T21:42:07.318Z" };
  await send(server, first);
  const again = await send(server, { ...first, note: `${NOTE} Twice.`, childId: null, childName: "Isla", observedAt: "2026-12-28T21:40:00Z" });
  assert.deepEqual([again.status, again.body.already, again.body.moment.note, again.body.moment.childId, again.body.moment.childName, again.body.moment.observedAt], [200, true, `${NOTE} Twice.`, null, "Isla", dbTime("2026-12-28T21:40:00Z")]);
  assert.deepEqual([server.tables.daily_captures.length, again.body.allowance.used], [1, 1]);
  // Already turned into a story since: it stays that way.
  server.tables.daily_captures[0].status = "story_ready";
  assert.equal((await send(server, first)).body.moment.status, "story_ready");
});

test("at the month's limit a new one is not taken, and one already here still is", async () => {
  const ten = Array.from({ length: 10 }, (_, n) => moment(1, { id: uuid(100 + n, "9"), created_at: "2026-12-05T00:00:00Z" }));
  const server = room({ daily_captures: ten });
  const { status, body } = await send(server, { id: id(1), note: NOTE, observedAt: "2026-12-28T21:42:07Z" });
  assert.equal(status, 403);
  assert.deepEqual(body, { error: "You have used this month's 10 free moments.", code: "moment_limit", upgradeRequired: true, allowance: { limit: 10, used: 10, remaining: 0, allowed: false } });
  assert.equal((await send(server, { id: uuid(100, "9"), note: NOTE, observedAt: "2026-12-28T21:42:07Z" })).body.already, true);
  const paid = await send(room({ daily_captures: ten }, "educator"), { id: id(1), note: NOTE, observedAt: "2026-12-28T21:42:07Z" });
  assert.deepEqual([paid.status, paid.body.allowance], [201, { limit: null, used: 11, remaining: null, allowed: true }]);
  // Last month's do not count.
  assert.equal((await send(room({ daily_captures: ten.map((one) => ({ ...one, created_at: "2026-11-30T23:00:00Z" })) }), { id: id(1), note: NOTE, observedAt: "2026-12-28T21:42:07Z" })).status, 201);
});

test("a few letters are not a moment yet, and an id that is not one is refused", async () => {
  for (const note of ["Nīkau ran", "          ", undefined, 7]) {
    const { status, body } = await send(room(), { id: id(1), note, observedAt: "2026-12-28T21:42:07Z" });
    assert.deepEqual([status, body.code], [400, "too_short"]);
  }
  for (const body of [{ note: NOTE }, { id: "1", note: NOTE }, null]) assert.equal((await send(room(), body)).status, 400);
});

test("emoji are counted as the database counts them, and a long note is never cut through one", async () => {
  assert.equal((await send(room(), { id: id(1), note: "🌧️🌈🐛🐝🌻" })).body.code, "too_short");
  assert.equal((await send(room(), { id: id(1), note: "🌧🌈🐛🐝🌻🌼🌷🌹🍀🍁" })).status, 201);
  const server = room({ daily_captures: [moment(1)] });
  const long = `${"a".repeat(1999)}😀 and more`;
  assert.equal((await send(server, { id: id(2), note: long, childName: `${"b".repeat(79)}😀` })).status, 201);
  assert.equal((await change(server, id(1), { note: long })).body.moment.note, "a".repeat(1999));
});

test("a time that cannot be true becomes now, and a moment is never lost over a child who has gone", async () => {
  for (const observedAt of ["2027-02-01T00:00:00Z", "yesterday", undefined]) assert.equal((await send(room(), { id: id(1), note: NOTE, observedAt })).body.moment.observedAt, dbTime(), String(observedAt));
  for (const childId of [JOSHS, uuid(77, "c"), "Nīkau"]) {
    const { status, body } = await send(room(), { id: id(1), note: NOTE, childId, childName: "Wren", observedAt: "2026-12-28T21:42:07Z" });
    assert.deepEqual([status, body.moment.childId, body.moment.childName], [201, null, "Wren"], "somebody else's child is never attached");
  }
});

test("an id somebody else is using gives nothing away and changes nothing", async () => {
  const server = room({ daily_captures: [moment(1, { user_id: JOSH.id, child_id: JOSHS, child_name: "Wren" })] });
  const { result } = await loggedBy(() => send(server, { id: id(1), note: "Something else altogether.", observedAt: "2026-12-28T21:42:07Z" }));
  assert.deepEqual([result.status, result.body.code], [400, "invalid"]);
  assert.doesNotMatch(result.text, /Wren|gumboots/);
  assert.deepEqual([server.tables.daily_captures.length, server.tables.daily_captures[0].note], [1, NOTE]);
});

test("the words, the child, the time and what becomes of it can all be changed", async () => {
  const server = room({ daily_captures: [moment(1)] });
  assert.equal((await change(server, id(1), { note: `${NOTE} Then went out.` })).body.moment.note, `${NOTE} Then went out.`);
  const other = await change(server, id(1), { childId: ISLA });
  assert.deepEqual([other.body.moment.childId, other.body.moment.childName, other.body.moment.label], [ISLA, "Isla", "Isla, his gumboots"]);
  const named = await change(server, id(1), { childName: "Hēmi" });
  assert.deepEqual([named.body.moment.childId, named.body.moment.childName], [null, "Hēmi"], "a new name is not left on the last child's list");
  const nobody = await change(server, id(1), { childName: null });
  assert.deepEqual([nobody.body.moment.childId, nobody.body.moment.childName, nobody.body.moment.label], [null, null, "A moment, his gumboots"]);
  assert.equal((await change(server, id(1), { observedAt: "2026-12-20T00:00:00Z", status: "planned" })).body.moment.status, "planned");
  assert.equal(server.tables.daily_captures[0].observed_at, dbTime("2026-12-20T00:00:00Z"));
});

test("a change that says nothing, or too little, changes nothing", async () => {
  const server = room({ daily_captures: [moment(1)] });
  for (const [body, code] of [[{}, "invalid"], [{ status: "gone" }, "invalid"], [null, "invalid"], [{ note: "short" }, "too_short"]] as const) {
    const { status, body: said } = await change(server, id(1), body);
    assert.deepEqual([status, said.code], [400, code]);
  }
  assert.equal(server.tables.daily_captures[0].note, NOTE);
});

test("a deleted moment is gone and gives its place back, and deleting twice is no trouble", async () => {
  const server = room({ daily_captures: [moment(1), moment(2)] });
  for (let n = 0; n < 2; n += 1) { const { status, body } = await remove(server, id(1)); assert.deepEqual([status, body], [200, { ok: true }]); }
  assert.deepEqual(server.tables.daily_captures.map((one) => one.id), [id(2)]);
  assert.equal((await server.as(PANIA).get("/api/app/moments", GET)).body.allowance.used, 1);
});

test("somebody else's moment cannot be changed or deleted", async () => {
  const server = room({ daily_captures: [moment(1, { user_id: JOSH.id })] });
  assert.deepEqual((await change(server, id(1), { note: "Mine now, thank you." })).status, 404);
  await remove(server, id(1));
  assert.deepEqual([server.tables.daily_captures.length, server.tables.daily_captures[0].note], [1, NOTE]);
});

test("signed out, and a database that does not answer", async () => {
  const server = room();
  assert.equal((await server.signedOut.get("/api/app/moments", GET)).body.code, "signed_out");
  server.fail("daily_captures");
  const { result, log } = await loggedBy(async () => [await server.as(PANIA).get("/api/app/moments", GET), await send(server, { id: id(1), note: NOTE, childName: "Nīkau", observedAt: "2026-12-28T21:42:07Z" }), await change(server, id(1), { note: NOTE }), await remove(server, id(1))]);
  assert.deepEqual(result.map((one) => [one.status, one.body.code]), Array(4).fill([500, "failed"]));
  assert.doesNotMatch(log, /Nīkau|gumboots/);
});

test("a moment is called by the child and the first thing they were at", () => {
  for (const [note, name, label] of [
    ["Isla at the sandpit, filled the red bucket", "Isla", "Isla, sandpit"], ["Tried to put her shoes on", "Māia", "Māia, her shoes"], ["Built a hut", null, "A moment, hut"],
    ["Sang all the way through", "Isla", "Isla"], ["", null, "A moment"], ["Sat in the pōhutukawa’s shade", "Isla", "Isla, pōhutukawa"],
  ] as const) assert.equal(momentLabel(note, name), label);
});
