import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
process.env.ADMIN_EMAIL = " Leo@Example.NZ ";
import { NOW, daysAgo, personId, sampleHome } from "./fixtures/owner-home-sample";
import type { AppFacts } from "../lib/app/owner-page";

/** The owner's page in the app (29 December 2026): who may see it, and what it says. Everybody in it is made up. */
const load = async () => ({ page: await import("../lib/app/owner-page"), owner: await import("../lib/app/owner") });
const app: AppFacts = {
  phones: { d7: 18, d28: 18, ever: 18 }, stories: { d7: 9, d28: 9, ever: 9 }, people: { d7: 5, d28: 5, ever: 5 }, joined: { d7: 6, d28: 6, ever: 6 },
  plans: [{ plan: "educator", status: "trialing", n: 2 }, { plan: "educator_pro", status: "active", n: 1 }],
  uses: [{ e: "say_used", people: 14, times: 41 }, { e: "story_copied", people: 5, times: 9 }, { e: "a_name_from_later", people: 4, times: 4 }, { e: "given_up", people: 2, times: 3 }],
};

test("the first thing says how the business is, and today's list holds five at most, most money first, each with where it opens", async () => {
  const { page } = await load();
  const said = page.ownerPage(sampleHome(), app);
  assert.equal(said.sentence, "9 paying, 4 of them writing, NZ$189 a month, no change this week. 5 people signed up in 7 days, 2 wrote a story.");
  assert.match(said.season ?? "", /closed over Christmas/);
  assert.equal(said.readAt, daysAgo(0));
  assert.deepEqual(said.missing, []);
  assert.equal(said.today.length, 5);
  assert.deepEqual(said.today.slice(0, 3).map((item) => [item.title, item.go]), [
    ["Sione's card was refused", { to: "person", id: personId(5) }],
    ["Bree renews in 2 days and has gone quiet", { to: "person", id: personId(4) }],
    ["Ruby opened checkout and left", { to: "person", id: personId(11) }],
  ]);
  assert.ok(said.todayMore >= 1);
  assert.doesNotMatch(JSON.stringify(said), /\/admin/, "no address of the website's admin: the app has its own pages");
});

test("money: what a month is worth, the line, and both goals with what would close the gap", async () => {
  const { page } = await load();
  const { money } = page.ownerPage(sampleHome(), app);
  assert.ok(money);
  assert.deepEqual([money.nzd, money.payers, money.writing, money.teams], [189, 9, 4, 0]);
  assert.deepEqual([money.week, money.month], ["No change this week", "Up NZ$21 in a month"]);
  assert.deepEqual(money.points.map((point) => point.nzd), [21, 63, 105, 147, 168, 189, 189, 189]);
  assert.deepEqual(money.goals.map((goal) => [goal.name, goal.nzd, goal.by, goal.share]), [["NZ$5,000 a month", 5000, "2027-06-30", 0.038], ["NZ$10,000 a month", 10000, null, 0.019]]);
  assert.match(money.goals[0].words, /^NZ\$4,811 to go by 30 Jun: 230 more educators, or 45 centres\. That is about \d+(\.\d)? new payers a week\. The last eight weeks brought 0\.3\.$/);
  assert.equal(money.goals[1].words, "NZ$9,811 to go: 468 more educators, or 91 centres.");
  assert.equal(money.collected, "NZ$168 came in over the last 30 days, from 8 payments.");
  assert.deepEqual(money.places, { nz: 126, au: 63 });
});

test("this week beside last week up to the same hour, in words that do not cry wolf", async () => {
  const { page } = await load();
  const { week } = page.ownerPage(sampleHome(), app);
  assert.deepEqual(week.map((tile) => [tile.key, tile.value, tile.before]), [["visits", 31, 34], ["tried", 5, 3], ["accounts", 2, 1], ["writers", 3, 3], ["stories", 5, 4], ["statements", 0, 1], ["clicks", 55, null], ["money", 42, 0]]);
  assert.equal(week[0].words, "34 before, within normal");
  assert.equal(week[6].words, "in the last full week read");
  assert.equal(week[7].words, "NZ$0 by this time last week");
  assert.deepEqual(week[0].bars.map((bar) => bar.value), [201, 160, 97, 31]);
});

test("who pays, who is close to it, and why, by first name and nothing else", async () => {
  const { page } = await load();
  const said = page.ownerPage(sampleHome(), app);
  assert.deepEqual(said.payers.map((one) => [one.name, one.plan, one.tone, one.words]), [
    ["Ngaire", "Educator", "good", "Wrote yesterday"], ["Marama", "Educator Pro", "good", "Wrote 4 days ago"], ["Lani", "Educator", "good", "Wrote 6 days ago"], ["Sione", "Educator", "good", "Wrote 9 days ago"],
    ["Bree", "Educator", "warn", "Quiet for 38 days"],
  ]);
  assert.equal(said.payers[0].uses, "typed notes, statements, copy pack");
  assert.equal(said.payers[0].renews, "Renews in 12 days");
  assert.deepEqual(said.likely.map((one) => [one.name, one.words]), [["Ruby", "Opened checkout yesterday and did not finish"], ["Hamish", "Used all three free stories in 3 months"], ["Priya", "Saw the price 5 days ago"]]);
});

test("centres, the app, what just happened, and whether everything works", async () => {
  const { page } = await load();
  const said = page.ownerPage(sampleHome(), app);
  assert.deepEqual(said.centres?.teams, [{ id: personId(21), ownerId: personId(22), name: "Kererū Kindergarten", words: "Joined, no story from the team yet", line: "4 invitations, 2 joined, 0 stories. Started 6 days ago.", step: 3, of: 5 }]);
  assert.deepEqual([said.centres?.goal, said.centres?.using, said.centres?.by], [3, 0, "2027-03-31"]);
  assert.equal(said.app?.words, "18 phones wrote a first story in 28 days. 6 people joined in the app, and 3 have a plan from the App Store.");
  assert.deepEqual(said.app?.plans, [{ name: "Educator", words: "in their free week", n: 2 }, { name: "Educator Pro", words: "paying", n: 1 }]);
  assert.deepEqual(said.app?.uses, [{ name: "Said a note out loud", people: 14, times: 41 }, { name: "Copied a story out", people: 5, times: 9 }, { name: "Left with something half done", people: 2, times: 3 }], "in plain words, and a name we have none for is left out");
  assert.deepEqual(page.ownerPage(sampleHome(), { ...app, uses: undefined } as never).app?.uses, [], "a database that does not count them yet");
  assert.deepEqual(said.feed.map((one) => [one.words, one.tone, one.personId]), [
    ["Ngaire wrote a story", "plain", personId(1)], ["Ruby opened checkout", "plain", personId(11)], ["Tess made an account, from Google, in Australia, on a phone", "good", personId(15)],
    ["Sione’s card was refused", "bad", personId(5)], ["Somebody new got a finished story, from Facebook and Instagram, in New Zealand, on a phone", "plain", null], ["Marama paid NZ$33", "good", personId(2)],
  ]);
  assert.equal(said.health?.ok, false);
  assert.equal(said.health?.words, "1 thing needs a look.");
  assert.equal(said.health?.lines[0].name, "Errors people met", "what is wrong comes first");
});

test("search, where people come from, when they write, and who comes back", async () => {
  const { page } = await load();
  const said = page.ownerPage(sampleHome(), app);
  assert.equal(said.search?.words, "Google brought 55 people in the week to 27 Dec, 44 of them to pages for people who pay. 6 of the 40 questions put to AI assistants on 22 Dec named StoryLoop.");
  assert.deepEqual(said.search?.weeks.map((one) => one.clicks), [96, 71, 55]);
  assert.deepEqual(said.search?.queries[0], { query: "learning story examples", clicks: 21, position: 6.1 });
  assert.deepEqual(said.sources?.rows.map((row) => [row.name, row.visits, row.accounts, row.paid]), [["Google", 612, 15, 1], ["No source given", 203, 9, 1], ["Facebook and Instagram", 141, 8, 1]]);
  assert.equal(said.writing?.cells.length, 7);
  assert.deepEqual(said.writing?.how[0], { name: "Typed", n: 140 });
  assert.equal(said.stay?.rows.length, 3);
  assert.deepEqual(said.uses?.trouble[0], { name: "Tapped the same spot again and again", people: 9, times: 15 });
});

test("a search or a page with no place written down is left out: the app cannot open his page with one in it", async () => {
  const { page } = await load();
  const home = sampleHome(); const search = (home as unknown as { search: { data?: Array<Record<string, unknown>>; value?: Array<Record<string, unknown>> } }).search;
  const month = (search.data ?? search.value ?? []).find((one) => one.window_days === 28)!;
  Object.assign(month, { top_queries: [{ query: "no place", clicks: 30, impressions: 900, position: null }, { query: "learning story examples", clicks: 21, impressions: 900, position: 6.1 }], top_pages: [{ path: "/", clicks: 40, impressions: 800, position: null }] });
  const said = page.ownerPage(home, app);
  assert.deepEqual(said.search?.queries, [{ query: "learning story examples", clicks: 21, position: 6.1 }]);
  assert.deepEqual(said.search?.pages, []);
});

test("one source of numbers that could not be read is said by name, and the rest is still there", async () => {
  const { page } = await load();
  const off = { ok: false as const, error: "took too long" };
  const said = page.ownerPage(sampleHome({ money: off, health: off, search: off }), null);
  assert.deepEqual(said.missing, ["money", "health", "search", "the app"]);
  assert.deepEqual([said.money, said.health, said.search, said.app], [null, null, null, null]);
  assert.equal(said.sentence, "5 people signed up in 7 days, 2 wrote a story.");
  assert.equal(said.payers.length, 5);
  const none = page.ownerPage(sampleHome({ money: off, people: off, centres: off, health: off, search: off, numbers: off, feed: off, visits: off, accounts: off, features: off }), null);
  assert.equal(none.sentence, "The numbers could not be read just now.");
  assert.deepEqual([none.today, none.week, none.payers, none.feed, none.readAt], [[], [], [], [], null]);
});

test("the owner is one address, proved, and nobody is told that there is such a page", async () => {
  const { owner } = await load();
  const user = (over: object) => ({ id: "x", email: "leo@example.nz", email_confirmed_at: "2026-04-21T00:00:00Z", ...over }) as never;
  assert.equal(owner.isOwner(user({})), true);
  assert.equal(owner.isOwner(user({ email: "LEO@example.nz" })), true);
  for (const over of [{ email: "leo@example.com" }, { email: undefined }, { email: "" }, { email_confirmed_at: null }, { email_confirmed_at: undefined }, { is_anonymous: true }]) assert.equal(owner.isOwner(user(over)), false, JSON.stringify(over));
});

test("no address, no story, no child: only first names, counts and ids go to the phone", () => {
  assert.doesNotMatch(readFileSync("lib/app/owner-page.ts", "utf8"), /child_name|story_text|observations|email/);
  assert.ok(NOW);
});
