import { loggedBy, person, setClock, startServer, type Row } from "./fixtures/app-server";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import test from "node:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { GET } from "../app/api/app/statement/route";
import StatementFromNotes from "../components/app/StatementFromNotes";
import TransitionDemo from "../components/marketing/TransitionDemo";

(globalThis as unknown as { React: typeof React }).React = React; // the components use the classic JSX runtime

/** What the statement screen needs before anything is written: the count, the words, and the right place first. */
setClock("2026-12-29T00:42:00Z");
const PANIA = person(1, "Pania");
const room = (profile: Row = {}, tables: Record<string, Row[]> = {}) => startServer({ people: [PANIA], tables: { profiles: [{ id: PANIA.id, full_name: "Pania", ...profile }], ...tables } });
const ask = (server: ReturnType<typeof room>, query = "") => server.as(PANIA).get(`/api/app/statement${query}`, GET);
/** Used this month, as the statement route itself counts them. */
const used = (server: ReturnType<typeof room>, count: number) => {
  for (let n = 0; n < count; n += 1) server.uses.push({ id: 900 + n, scope: "free-statement-month", key: createHash("sha256").update(PANIA.id).digest("hex"), at: Date.parse("2026-12-10T00:00:00Z"), until: Date.parse("2027-02-01T00:00:00Z") });
  return server;
};

test("a free account sees how many are left this month and when they come back", async () => {
  const { status, body } = await ask(used(room(), 1));
  assert.equal(status, 200);
  assert.deepEqual([body.paid, body.paidDaily, body.free], [false, 30, { left: 2, of: 3, again: "2027-01-01T00:00:00.000Z", line: "2 of 3 free drafts left this month." }]);
  assert.deepEqual(body.notes, { min: 80, max: 3000 });
  assert.equal((await ask(used(room(), 3))).body.free.line, "No free drafts left this month. They come back on 1 January.");
});

test("a paid plan has no count; in the free week there is one, and the app is not told that the plan is open for them already", async () => {
  assert.deepEqual((await ask(room({ plan: "educator", subscription_status: "active" }))).body.free, null);
  const week = await ask(room({ plan: "educator", subscription_status: "trialing", stripe_subscription_id: "sub_made_up", trial_ends_at: "2027-01-02T00:00:00Z" }));
  assert.deepEqual([week.body.paid, week.body.free.left], [false, 3]);
});

test("when the count cannot be read it states the rule and never a number", async () => {
  const server = room();
  server.fail("rpc/count_allowance");
  const { result } = await loggedBy(() => ask(server));
  assert.deepEqual([result.status, result.body.free.left, result.body.free.line], [200, null, "A free account has 3 drafts a month."]);
});

test("the first place is where they are, then the curriculum they saved, and never EYLF for somebody at home in Aotearoa", async () => {
  for (const [query, saved, first] of [
    ["?zone=Pacific/Auckland", "AU", "TW"], ["?zone=Pacific%2FChatham", undefined, "TW"], ["?zone=Australia/Melbourne", "NZ", "VEYLDF"], ["?zone=Australia/Brisbane", undefined, "QKLG"], ["?zone=Australia/Perth", undefined, "EYLF"],
    ["", "NZ", "TW"], ["", "AU", "EYLF"], ["", undefined, "EYLF"], ["?zone=Asia/Tokyo", "NZ", "TW"], ["?zone=", "NZ", "TW"], ["?zone=Europe/London", "UK", "EYLF"],
  ] as const) assert.equal((await ask(room({ story_preferences: saved ? { defaultFramework: saved } : {} }), query)).body.framework, first, `${query} ${saved}`);
});

test("the places, the kinds and the buttons say exactly what the website draws", async () => {
  const { body } = await ask(room());
  const chooser = renderToStaticMarkup(React.createElement(StatementFromNotes));
  for (const kind of body.kinds) {
    assert.ok(chooser.includes(kind.label), kind.label);
    const drawn = (framework: string, strategy = "") => renderToStaticMarkup(React.createElement(TransitionDemo, {
      framework: framework as never, mode: kind.mode, choices: body.places.map((place: Row) => place.framework), inApp: true,
      initialDraft: (strategy ? { framework, mode: kind.mode, childName: "", outcomes: [{ outcome: "One", seen: "Seen.", strategy, gap: "" }], checks: [], privacyGuardian: { status: "clear", issues: [], checks: {} } } : null) as never,
    }));
    const options = [...drawn("EYLF").matchAll(/<option value="(\w+)"[^>]*>([^<]+)<\/option>/g)].map((match) => [match[1], match[2]]);
    assert.deepEqual(body.places.map((place: Row) => [place.framework, place[kind.mode]]), options);
    assert.ok(drawn("EYLF").includes(kind.button), kind.button);
    for (const place of body.places) assert.ok(drawn(place.framework, "Try this.").includes(kind.mode === "summary" ? place.nextStepLabel : place.strategyLabel), `${place.framework} ${kind.mode}`);
  }
  assert.deepEqual(body.places.find((place: Row) => place.framework === "TW").outcomes, ["Mana atua | Wellbeing", "Mana whenua | Belonging", "Mana tangata | Contribution", "Mana reo | Communication", "Mana aotūroa | Exploration"]);
});

test("signed out", async () => {
  assert.equal((await room().signedOut.get("/api/app/statement", GET)).body.code, "signed_out");
});
