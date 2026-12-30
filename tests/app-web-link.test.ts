import "./fixtures/admin-email";
import assert from "node:assert/strict";
import test from "node:test";
import { createClient } from "@supabase/supabase-js";
import { makeWebLink, openWebLink } from "../lib/app/web-link";
import { MOANA, REWA, ask, signedInAs, told, user } from "./fixtures/app-person";
import { MemorySupabase, type Row } from "./fixtures/memory-supabase";

/**
 * A page of the website, opened from the iPhone app already signed in (29 Dec 2026). Whoever opens the address is
 * signed in as the person who asked, so it works once, for two minutes, and for the one page it was made for.
 */
const NOW = new Date("2026-12-29T00:42:00.000Z");
const later = (seconds: number) => new Date(NOW.getTime() + seconds * 1000);
const world = (profile: Row = {}) => new MemorySupabase({ users: [user(REWA, "rewa@example.nz"), user(MOANA, "moana@example.nz")], tables: { profiles: [{ id: REWA, email: "rewa@example.nz", is_active: true, ...profile }] } });
const make = async (db: MemorySupabase, to: unknown, id: string | null = REWA) => told(await makeWebLink(ask("POST", "/api/app/web-link", { to }), { person: signedInAs(db, id), now: () => NOW }));

/** A browser with no session of its own opens it: who it is signed in as afterwards, and where it lands. */
async function open(url: string, when = later(5)) {
  const browser = createClient("http://memory.supabase.test", "anon-for-tests", { auth: { persistSession: false, autoRefreshToken: false } });
  const response = await openWebLink(new Request(url), { supabase: async () => browser as never, now: () => when });
  const { data } = await browser.auth.getSession();
  assert.equal(response.headers.get("cache-control"), "private, no-store");
  assert.equal(response.headers.get("referrer-policy"), "no-referrer");
  return { status: response.status, to: response.headers.get("location"), as: data.session?.user.id ?? null };
}
const REFUSED = (page = "/dashboard") => ({ status: 307, to: `https://storyloop.space/login?link=expired&redirect=${encodeURIComponent(page)}`, as: null });

test("it opens the page it was made for, signed in as the person who asked", async () => {
  const { status, body } = await make(world(), "/centre");
  assert.equal(status, 200);
  assert.deepEqual(Object.keys(body), ["url", "expiresAt"]);
  assert.match(body.url, /^https:\/\/storyloop\.space\/auth\/app\?t=[\w.-]+$/);
  assert.equal(body.expiresAt, "2026-12-29T00:44:00.000Z");
  assert.deepEqual(await open(body.url), { status: 307, to: "https://storyloop.space/centre", as: REWA });
});

test("once", async () => {
  const { body } = await make(world(), "/centre");
  assert.equal((await open(body.url)).as, REWA);
  assert.deepEqual(await open(body.url), REFUSED("/centre"));
});

test("for two minutes", async () => {
  const db = world();
  assert.equal((await open((await make(db, "/centre")).body.url, later(119))).as, REWA);
  assert.deepEqual(await open((await make(db, "/centre")).body.url, later(121)), REFUSED());
});

test("only pages on the list, or below one, with a plain address", async () => {
  const db = world();
  const child = `/children/${MOANA}`;
  for (const page of ["/centre", "/centre-tools", "/dashboard", "/evidence", "/group", "/history", "/support", "/year", child, `${child}/passport`, `/generate?child=${MOANA}`, "/centre?tab=people"]) {
    const { body } = await make(db, page);
    assert.equal((await open(body.url)).to, `https://storyloop.space${page}`, page);
  }
});

test("never a page that sells, another site, or anything that only looks like one of ours", async () => {
  const no: unknown[] = [
    "/billing", "/billing?feature=wall-cards", "/pricing", "/", "", undefined, null, 5, ["/centre"], { to: "/centre" },
    "https://evil.example/centre", "//evil.example", "/\\evil.example", "/.//evil.example", "https://storyloop.space/centre", "centre",
    "/centre/../billing", "/centre/%2e%2e/billing", "/centre/..%2fbilling", "/centre/./../billing", "/centre\\..\\billing", "/centre//evil.example",
    "/centrex", "/Centre", "/centre/", "/centre%00", "/centre\n", "/centre?next=//evil.example", "/centre?a=b&redirect=https://evil.example", "/centre#x",
    "/login?redirect=/billing", "/auth/confirm?token_hash=x", "/api/app/account", "/admin", "/upgraded", "/join?token=x",
  ];
  const db = world();
  for (const to of no) assert.deepEqual(await make(db, to), { status: 400, body: { error: "That page can't be opened from here.", code: "not_allowed" } }, JSON.stringify(to));
  assert.deepEqual(db.log.filter((line) => line.startsWith("auth")), [], "and nothing was made");
});

test("the address gives nothing away and cannot be changed", async () => {
  const db = world();
  const { body } = await make(db, "/centre");
  const token = new URL(body.url).searchParams.get("t")!;
  const readable = token.split(".").map((part) => Buffer.from(part, "base64url").toString("latin1")).join(" ");
  assert.doesNotMatch(readable, /hashed-|magiclink|rewa|centre|7d3b1c52/i, "neither the sign in inside it, nor who it is for");
  const parts = token.split(".");
  for (let n = 0; n < parts.length; n += 1) {
    const bent = parts.map((part, at) => (at === n ? `${part.slice(0, -2)}${part.endsWith("AA") ? "BB" : "AA"}` : part)).join(".");
    if (bent !== token) assert.deepEqual(await open(`https://storyloop.space/auth/app?t=${bent}`), REFUSED(), `part ${n}`);
  }
  assert.deepEqual(await open("https://storyloop.space/auth/app"), REFUSED());
  assert.equal((await open(body.url)).as, REWA, "and none of that used it up");
});

test("asking again ends the one before", async () => {
  const db = world();
  const first = (await make(db, "/centre")).body.url;
  const second = (await make(db, "/history")).body.url;
  assert.equal((await open(first)).as, null);
  assert.equal((await open(second)).as, REWA);
});

test("if it would ever sign in somebody else, nobody is let in", async () => {
  const { body } = await make(world(), "/centre");
  let left: unknown = null;
  const other = { auth: { verifyOtp: async () => ({ data: { user: { id: MOANA } }, error: null }), signOut: async (how: unknown) => { left = how; } } };
  const response = await openWebLink(new Request(body.url), { supabase: async () => other as never, now: () => later(5) });
  assert.deepEqual([response.headers.get("location"), left], [REFUSED("/centre").to, { scope: "local" }], "and only this browser is signed out, not that person everywhere");
});

test("it needs a sign in and an open account, and thirty in ten minutes is enough for anybody", async () => {
  assert.equal((await make(world(), "/centre", null)).status, 401);
  assert.equal((await make(world({ is_active: false }), "/centre")).body.code, "account_off");
  const db = world();
  for (let n = 0; n < 30; n += 1) assert.equal((await make(db, "/centre")).status, 200);
  assert.deepEqual(await make(db, "/centre"), { status: 429, body: { error: "Too many pages in a short time. Wait a minute and try again.", code: "too_many" } });
});

test("when it cannot be made, they are told so", async () => {
  const db = world();
  db.broken.add("auth");
  assert.deepEqual(await make(db, "/centre"), { status: 500, body: { error: "We couldn't open that page. Try again.", code: "failed" } });
});

test("the admin opens for the owner alone, through the website's own door, which looks again at who it is", async () => {
  const owner = "7d3b1c52-0000-4000-8000-000000000000";
  const db = new MemorySupabase({
    users: [user(owner, "leo@example.nz", ["email"], { email_confirmed_at: "2026-04-21T00:00:00Z" }), user(MOANA, "moana@example.nz", ["email"], { email_confirmed_at: "2026-04-21T00:00:00Z" })],
    tables: { profiles: [{ id: owner, email: "leo@example.nz", is_active: true }, { id: MOANA, email: "moana@example.nz", is_active: true }] },
  });
  assert.deepEqual(await open((await make(db, "/admin", owner)).body.url), { status: 307, to: "https://storyloop.space/api/admin/session", as: owner });
  assert.equal((await make(db, "/admin", MOANA)).body.code, "not_allowed");
  for (const page of ["/admin/users", "/api/admin/session", "/admin?x=1", "/admin/"]) assert.equal((await make(db, page, owner)).body.code, "not_allowed", page);
});
