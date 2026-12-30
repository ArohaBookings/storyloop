import assert from "node:assert/strict";
import test from "node:test";
import type { NextRequest } from "next/server";
import type Stripe from "stripe";
import { centreOffer, startCentre } from "../lib/app/centre-start";
import { CENTRE, REWA, ask, signedInAs, told, user } from "./fixtures/app-person";
import { MemorySupabase } from "./fixtures/memory-supabase";

/** A centre started free from the iPhone app (29 December 2026). The website's own route does the work; this is what goes into it and what the app is told. */
const db = () => new MemorySupabase({ users: [user(REWA, "rewa@example.nz")], tables: { profiles: [{ id: REWA, email: "rewa@example.nz", plan: "free", subscription_status: "free", is_active: true }] } });
/** What Stripe has of them, when they paid before. */
type Kept = { customer: object | Error; plans?: object[] };
async function start(body: unknown, says: object = { centreId: CENTRE, trialEndsAt: "2027-01-31T10:59:59.000Z" }, status = 200, who: string | null = REWA, before?: Kept) {
  const sent: Array<{ url: string; body: unknown; token: string | null }> = [];
  const website = async (request: NextRequest) => { sent.push({ url: new URL(request.url).pathname, body: await request.json(), token: request.headers.get("authorization") }); return Response.json(says, { status }); };
  const world = db(); const asked: string[] = [];
  if (before) world.rows("profiles")[0].stripe_customer_id = "cus_rewa";
  const stripe = () => ({ customers: { retrieve: async (id: string) => { asked.push(id); if (before?.customer instanceof Error) throw before.customer; return before?.customer; } }, subscriptions: { list: async () => ({ data: before?.plans ?? [] }) } }) as unknown as Stripe;
  const said = await told(await startCentre(ask("POST", "/api/app/centre/start", body, { authorization: "Bearer a.b.c" }), { person: signedInAs(world, who), start: website, stripe }));
  return { ...said, sent, asked };
}

test("a name and one press: the whole team, free, with the day it is free until", async () => {
  const { status, body, sent } = await start({ name: "  Kererū   Kindergarten ", currency: "NZD" });
  assert.deepEqual([status, body], [200, { centre: { id: CENTRE, name: "Kererū Kindergarten" }, freeUntil: "2027-01-31T10:59:59.000Z" }]);
  assert.deepEqual(sent, [{ url: "/api/centres/start-free", body: { centreName: "Kererū Kindergarten", plan: "centre_starter", currency: "NZD" }, token: "Bearer a.b.c" }], "by the website's own way in, as the person who asked");
});

test("up to 25, and Australia; anything else is the smaller plan and New Zealand", async () => {
  assert.deepEqual((await start({ name: "Banksia House", plan: "centre_growth", currency: "AUD" })).sent[0].body, { centreName: "Banksia House", plan: "centre_growth", currency: "AUD" });
  assert.deepEqual((await start({ name: "Banksia House", plan: "free", currency: "USD" })).sent[0].body, { centreName: "Banksia House", plan: "centre_starter", currency: "NZD" });
});

test("started, but the name did not take: the app asks for it once more, and nothing is started twice", async () => {
  assert.deepEqual((await start({ name: "Banksia House" }, { centreId: null, trialEndsAt: "2027-01-31T10:59:59.000Z" })).body, { centre: null, freeUntil: "2027-01-31T10:59:59.000Z" });
});

test("no name, and everything the website may say no with, in words for a phone that has no checkout page", async () => {
  for (const name of [undefined, "", " ", "K", 7]) { const { status, body, sent } = await start({ name }); assert.deepEqual([status, body.code, sent.length], [400, "no_name", 0]); }
  for (const [code, mine] of [["already", "already"], ["app_store_plan", "app_plan"], ["needs_checkout", "not_free"]]) {
    const { status, body } = await start({ name: "Banksia House" }, { error: "Use the checkout page.", code }, 409, REWA, { customer: {}, plans: [{ status: "canceled", metadata: { plan: "centre_starter" } }] });
    assert.deepEqual([status, body.code], [409, mine]);
    assert.doesNotMatch(body.error, /checkout|website|page/i);
  }
  const { status, body } = await start({ name: "Banksia House" }, { error: "x", code: "something else" }, 500);
  assert.deepEqual([status, body.code], [500, "failed"]);
});

test("the website says \"use the checkout page\" to a fault as well, and only somebody who has had the free time is told that they have", async () => {
  const no = { error: "Use the checkout page.", code: "needs_checkout" };
  const said = async (before?: Kept) => { const { status, body } = await start({ name: "Banksia House" }, no, 409, REWA, before); return [status, body.code]; };
  assert.deepEqual(await said(), [500, "failed"], "a sixth press in an hour, or Stripe away: they have had nothing");
  assert.deepEqual(await said({ customer: {}, plans: [{ status: "canceled", metadata: { plan: "educator" } }] }), [500, "failed"], "a plan of their own that is over is no reason");
  assert.deepEqual(await said({ customer: {}, plans: [{ status: "active", metadata: { plan: "educator" } }] }), [409, "not_free"], "a plan that is running is one");
  assert.deepEqual(await said({ customer: {}, plans: [{ status: "canceled", metadata: { plan: "centre_growth" } }] }), [409, "not_free"], "and so is a centre before");
});

test("a card kept from an earlier plan would be charged when the free time ends, and the app says that nobody is: so nothing is started", async () => {
  for (const customer of [{ invoice_settings: { default_payment_method: "pm_old" } }, { invoice_settings: {}, default_source: "card_old" }]) {
    const { status, body, sent, asked } = await start({ name: "Banksia House" }, undefined, 200, REWA, { customer });
    assert.deepEqual([status, body.code, sent.length, asked], [409, "card_saved", 0, ["cus_rewa"]]);
    assert.match(body.error, /card/); assert.doesNotMatch(body.error, /website|checkout/i);
  }
  const without = await start({ name: "Banksia House" }, undefined, 200, REWA, { customer: { invoice_settings: { default_payment_method: null }, default_source: null } });
  assert.deepEqual([without.status, without.sent.length], [200, 1], "they paid once, and no card is kept");
  const unsure = await start({ name: "Banksia House" }, undefined, 200, REWA, { customer: new Error("Stripe is away") });
  assert.deepEqual([unsure.status, unsure.body.code, unsure.sent.length], [500, "failed", 0], "nothing is started on a guess");
  assert.deepEqual((await start({ name: "Banksia House" })).asked, [], "never a customer: Stripe is not asked");
});

test("signed out", async () => {
  assert.equal((await start({ name: "Banksia House" }, {}, 200, null)).status, 401);
});

test("the free start switched off: the deal is nowhere in the app, and nothing else changes", () => {
  const who = { plan: { source: "none" as const }, inCentre: false, hadCentre: false, now: new Date("2026-12-29T00:42:00Z") };
  assert.deepEqual(centreOffer({ ...who, on: true }), { freeUntil: "2027-01-31", freeDays: null });
  assert.equal(centreOffer({ ...who, on: false }), null);
});
