import "./fixtures/admin-email";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { getAccount } from "../lib/app/account";
import { JOBS } from "../lib/job-runs";
import { readOwner, readOwnerPeople, readOwnerPerson, reopenPerson } from "../lib/app/owner-people";
import { CENTRE, MOANA, REWA, TUI, ask, signedInAs, told, user } from "./fixtures/app-person";
import { MemorySupabase, type Row } from "./fixtures/memory-supabase";
import { sampleHome } from "./fixtures/owner-home-sample";

/** The owner's addresses in the app (29 December 2026): one person sees them, and everybody else is told there is no such page. */
const NOW = new Date("2026-12-29T07:00:00.000Z");
const ago = (days: number, hours = 0) => new Date(NOW.getTime() - days * 86_400_000 - hours * 3_600_000).toISOString();
const LEO = "7d3b1c52-0000-4000-8000-000000000000";
const confirmed = { email_confirmed_at: "2026-04-21T00:00:00Z" };
const story = (id: string, who: string, created_at: string): Row => ({ id, user_id: who, child_name: "Tama", story_text: "Tama at the sandpit.", observations: "Tama dug.", created_at });

function world(tables: Record<string, Row[]> = {}) {
  return new MemorySupabase({
    users: [user(LEO, "leo@example.nz", ["email", "google"], confirmed), user(REWA, "rewa@example.nz", ["email"], confirmed), user(MOANA, "moana@example.nz", ["google"], confirmed), user(TUI, "leo@example.nz.evil.test", ["email"], confirmed)],
    tables: {
      profiles: [
        { id: LEO, email: "leo@example.nz", full_name: "Leo Example", plan: "centre_growth", subscription_status: "admin_override", is_internal: true, created_at: ago(250) },
        { id: REWA, email: "rewa@example.nz", full_name: "Rewa Tane", plan: "educator", subscription_status: "active", stripe_subscription_id: "sub_1", stripe_customer_id: "cus_1", current_period_end: "2027-01-14T21:10:00Z", created_at: ago(90), last_seen_at: ago(1), last_story_at: ago(2), total_stories: 3, signup_source: "google", is_active: true },
        { id: MOANA, email: "moana@example.nz", full_name: null, plan: "free", subscription_status: "free", created_at: ago(5), is_active: false },
        { id: TUI, email: "leo@example.nz.evil.test", full_name: "Tui", plan: "free", subscription_status: "free", created_at: ago(1), is_active: true },
      ],
      stories: [story("s1", REWA, ago(2)), story("s2", REWA, ago(2, 1)), story("s3", REWA, ago(30)), story("s4", LEO, ago(1))],
      page_events: [
        { event_type: "checkout_started", user_id: REWA, session_id: "a", created_at: ago(80), metadata: {} }, { event_type: "app_story_copied", user_id: REWA, session_id: "a", created_at: ago(2), metadata: {} },
        { event_type: "app_story_copied", user_id: REWA, session_id: "a", created_at: ago(2, 2), metadata: {} }, { event_type: "scroll_depth", user_id: REWA, session_id: "a", created_at: ago(2), metadata: {} },
        { event_type: "checkout_started", user_id: MOANA, session_id: "b", created_at: ago(1), metadata: {} },
      ],
      stripe_webhook_events: [{ event_id: "evt_1", type: "invoice.paid", user_id: REWA, amount: 2100, currency: "nzd", summary: "Paid NZ$21.00", stripe_created_at: ago(15), processing_status: "processed" },
        // Stripe says every payment twice, a second apart.
        { event_id: "evt_2", type: "invoice.payment_succeeded", user_id: REWA, amount: 2100, currency: "nzd", summary: "Paid NZ$21.00", stripe_created_at: ago(15), processing_status: "processed" }],
      email_events: [{ id: "e1", email_type: "welcome", user_id: REWA, recipient: "rewa@example.nz", subject: "Welcome, Rewa", delivery_status: "sent", sent_at: ago(90) },
        // Held back, so it never left. The log keeps these as well, with a time.
        { id: "e2", email_type: "weekly_tip", user_id: REWA, recipient: "rewa@example.nz", subject: "A tip", delivery_status: "skipped_frequency_cap", sent_at: ago(40) }],
      centres: [{ id: CENTRE, name: "Kererū Kindergarten" }],
      centre_members: [{ centre_id: CENTRE, user_id: REWA, role: "educator", status: "active", joined_at: ago(20) }],
      feedback_submissions: [
        { id: "f1", user_id: REWA, email: "rewa@example.nz", category: "feature_request", page: "ios:me", message: "Could it read my notes out loud?", status: "new", created_at: ago(3) },
        { id: "f2", user_id: null, email: null, category: "bug", page: "ios:app", message: "The button did nothing.", status: "new", created_at: ago(1) },
      ],
      admin_audit_log: [],
      ...tables,
    },
  });
}
const page = async (db: MemorySupabase, id: string | null, fresh = false) => {
  let dropped = 0;
  const said = await told(await readOwner({ person: signedInAs(db, id), load: async () => sampleHome(), app: async () => null, drop: () => { dropped += 1; } }, fresh));
  return { ...said, dropped };
};
const NOT_HERE = { status: 404, body: { error: "We could not find that page.", code: "not_found" } };

test("the owner gets the page, with what people told us on it", async () => {
  const { status, body, dropped } = await page(world(), LEO);
  assert.equal(status, 200);
  assert.match(body.sentence, /^9 paying/);
  assert.deepEqual(body.said.map((one: Row) => [one.name, one.kind, one.words, one.personId]), [["Somebody with no account", "report", "The button did nothing.", null], ["Rewa", "idea", "Could it read my notes out loud?", REWA]], "in the two words the app draws: a problem and an idea");
  assert.equal(dropped, 0);
  assert.equal((await page(world(), LEO, true)).dropped, 1, "reading it again drops the copies that are kept for five minutes");
});

test("nobody else is told that there is such a page: not a payer, not an address that only looks like his, not a stranger", async () => {
  for (const id of [REWA, TUI]) assert.deepEqual([(await page(world(), id)).status, (await page(world(), id)).body], [NOT_HERE.status, NOT_HERE.body]);
  assert.equal((await page(world(), null)).status, 401);
  for (const ask of [readOwnerPeople({ person: signedInAs(world(), REWA) }, ""), readOwnerPerson({ person: signedInAs(world(), REWA), now: () => NOW }, REWA), reopenPerson({ person: signedInAs(world(), REWA) }, MOANA)]) assert.deepEqual(await told(await ask), NOT_HERE);
});

test("one person: who they are, what they pay, when they wrote, and what they did, with no story and no child in it", async () => {
  const { status, body } = await told(await readOwnerPerson({ person: signedInAs(world(), LEO), now: () => NOW }, REWA));
  assert.equal(status, 200, JSON.stringify(body));
  assert.deepEqual([body.id, body.name, body.firstName, body.email], [REWA, "Rewa Tane", "Rewa", "rewa@example.nz"]);
  assert.deepEqual(body.plan, { name: "Educator", words: "Pays on the website, renews 15 Jan" });
  assert.deepEqual([body.stories, body.from, body.centre, body.closed], [3, "Google", { name: "Kererū Kindergarten", role: "educator" }, false]);
  assert.deepEqual(body.signals, [{ tone: "good", words: "Wrote a story this week." }]);
  assert.deepEqual([body.weeks.length, body.weeks.at(-1), body.weeks.reduce((a: number, b: number) => a + b, 0)], [26, 2, 3]);
  assert.deepEqual(body.timeline.map((one: Row) => [one.words, one.tone]), [
    ["Wrote 2 stories", "plain"], ["Copied a story out 2 times", "plain"], ["Paid NZ$21.00", "good"], ["Wrote a story", "plain"], ["Opened checkout", "plain"], ["We emailed them: welcome", "plain"], ["Made an account", "good"],
  ]);
  assert.doesNotMatch(JSON.stringify(body), /Tama|sandpit|Welcome, Rewa/);
});

test("somebody who gave no name is still somebody, and a closed account can be opened again, once", async () => {
  const db = world();
  const seen = () => readOwnerPerson({ person: signedInAs(db, LEO), now: () => NOW }, MOANA).then(told);
  const { body } = await seen();
  assert.deepEqual([body.name, body.firstName, body.closed, body.stories, body.plan.words], [body.email, null, true, 0, "On the free plan"]);
  assert.ok(body.email, "their address stands where a name would, as in the list: the app cannot open a page with no name on it");
  assert.deepEqual(await told(await reopenPerson({ person: signedInAs(db, LEO) }, MOANA)), { status: 200, body: { closed: false } });
  assert.equal(db.rows("profiles").find((one) => one.id === MOANA)?.is_active, true);
  assert.deepEqual(db.rows("admin_audit_log").map((one) => [one.action, one.target_id]), [["enable_user", MOANA]]);
  assert.equal((await seen()).body.closed, false);
  assert.equal((await told(await reopenPerson({ person: signedInAs(db, LEO) }, MOANA))).body.code, "not_closed");
});

test("finding somebody: the newest first, by name or address, and never himself or a search that is really a filter", async () => {
  const find = async (words: string) => (await told(await readOwnerPeople({ person: signedInAs(world(), LEO) }, words))).body;
  assert.deepEqual((await find("")).people.map((one: Row) => [one.id, one.name, one.plan, one.stories]), [[TUI, "Tui", "Free", 0], [MOANA, "moana@example.nz", "Free", 0], [REWA, "Rewa Tane", "Educator", 3]]);
  assert.deepEqual((await find("rewa")).people.map((one: Row) => one.id), [REWA]);
  assert.deepEqual((await find("Tane,plan.eq.free")).people, []);
  assert.deepEqual((await find("nobody at all")).people, []);
});

test("an id that is nobody's, or not an id, is not found", async () => {
  for (const id of ["7d3b1c52-8888-4000-8000-000000000008", "not-an-id", ""]) assert.equal((await told(await readOwnerPerson({ person: signedInAs(world(), LEO), now: () => NOW }, id))).body.code, "not_found", id);
  assert.ok(ask);
});

test("the account says so to him, and to nobody else is the word even there", async () => {
  const account = async (id: string) => (await told(await getAccount({ person: signedInAs(world(), id), now: () => NOW }))).body;
  assert.equal((await account(LEO)).owner, true);
  for (const id of [REWA, TUI]) assert.equal("owner" in (await account(id)), false);
});

test("a plan from Apple's test shop is never said to be paid for", async () => {
  const bought = (environment: string): Row => ({ original_transaction_id: environment, user_id: REWA, product_id: "p", plan: "educator", status: "active", environment, last_signed_at: ago(1), created_at: ago(1), updated_at: ago(1) });
  for (const [environments, words] of [[["Sandbox"], /^From Apple's test shop, nobody is charged$/], [["Production"], /^Pays in the App Store/], [["Sandbox", "Production"], /^Pays in the App Store/]] as const) {
    const db = world({ app_store_subscriptions: environments.map(bought) });
    Object.assign(db.rows("profiles").find((one) => one.id === REWA)!, { plan_source: "apple", stripe_subscription_id: null });
    const { body } = await told(await readOwnerPerson({ person: signedInAs(db, LEO), now: () => NOW }, REWA));
    assert.match(body.plan.words, words);
  }
});

test("every timed job notes that it ran, so the owner's page shows one that stopped", () => {
  const crons = (JSON.parse(readFileSync("vercel.json", "utf8")) as { crons: Array<{ path: string }> }).crons.map((one) => one.path.replace("/api/cron/", "")).sort();
  assert.deepEqual(JOBS.map((job) => job.key).sort(), crons, "every timed job in vercel.json is watched");
  for (const job of crons) {
    const code = readFileSync(`app/api/cron/${job}/route.ts`, "utf8");
    for (const ok of ["true", "false"]) assert.match(code, new RegExp(`recordJobRun\\("${job}", ${ok}`), `${job} says so when it ${ok === "true" ? "ran" : "stopped"}`);
  }
});
