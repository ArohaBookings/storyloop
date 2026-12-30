/**
 * A pretend Supabase at the edge of the network, and a way to call a real route
 * as the iPhone app does (29 December 2026).
 *
 * Nothing of ours is replaced: the route, the guard, the real Supabase client
 * and Next's own headers() all run. Only fetch is pretend, so no test here can
 * reach a network, spend money on a model or send an email.
 *
 * On purpose it has NO row level security: every row goes to whoever asks. A
 * route that forgets `.eq("user_id", ...)` then shows, changes or deletes
 * somebody else's work, and its test fails. As in production, a table only the
 * server may read refuses a person's own token, and a column that is not in the
 * database is an error. The columns were read from a database made with the
 * whole schema and every migration.
 */
import "next/dist/server/node-environment-baseline";
import { randomUUID } from "node:crypto";
import { mock } from "node:test";
import { NextRequest } from "next/server";
import { workAsyncStorage } from "next/dist/server/app-render/work-async-storage.external";
import { workUnitAsyncStorage } from "next/dist/server/app-render/work-unit-async-storage.external";
import { RequestCookies } from "next/dist/server/web/spec-extension/cookies";

export type Row = Record<string, unknown>;
export type Person = { id: string; email: string; name: string; token: string };
export type Answer = { status: number; body: any; headers: Headers; text: string };

const HOST = "https://pretend.supabase.test";
const SERVICE_KEY = "pretend-service-key";

for (const key of ["OPENAI_API_KEY", "ANTHROPIC_API_KEY", "RESEND_API_KEY", "STRIPE_SECRET_KEY", "OPENAI_BASE_URL", "STORYLOOP_OFFLINE_WRITER", "VERCEL", "VERCEL_ENV"]) delete process.env[key];
process.env.NEXT_PUBLIC_SUPABASE_URL = HOST;
process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "pretend-anon-key";
process.env.SUPABASE_SERVICE_ROLE_KEY = SERVICE_KEY;

// ---- The tables. "name type", "!" for needed, "=x" for a default. ----

const SCHEMA: Record<string, string> = {
  profiles: "id uuid!, email text, full_name text, plan text=free, subscription_status text=free, stripe_customer_id text, stripe_subscription_id text, trial_ends_at tz, current_period_end tz, stories_this_month int=0, total_stories int=0, monthly_story_limit_override int, applied_access_code text, story_preferences json={}, is_active bool=true, last_seen_at tz, last_story_at tz, first_story_created_at tz, upgraded_at tz, marketing_unsubscribed_at tz, created_at tz=now, last_reset_at tz=now, is_internal bool=false, term_settings json, referral_code text, notification_state json={}",
  child_profiles: "id uuid=new, user_id uuid!, name text!, age_group text, interests arr=[], developmental_focus text, notes text, whanau_aspirations text, home_languages arr=[], created_at tz=now, updated_at tz=now, voice_consent_at tz",
  stories: "id uuid=new, user_id uuid!, child_id uuid, child_name text, age_group text, observations text, story_text text!, outcomes arr=[], next_steps arr=[], tone text=warm, location text=AU, word_count int, metadata json={}, created_at tz=now, updated_at tz=now",
  daily_captures: "id uuid=new, user_id uuid!, child_id uuid, child_name text, note text!, status text=captured, observed_at tz=now, created_at tz=now, updated_at tz=now",
  child_voice_notes: "id uuid=new, user_id uuid!, child_id uuid!, words text!, about text, provenance text=typed, story_id uuid, said_at tz=now, created_at tz=now",
  wall_cards: "id uuid=new, user_id uuid!, code text!, card json!, scrub_report json={}, source_story_id uuid, status text=draft, expires_at tz=now, revoked_at tz, scan_count int=0, last_scanned_at tz, created_at tz=now, updated_at tz=now, translations json={}",
  family_links: "id uuid=new, user_id uuid!, child_id uuid!, label text, language text, token_hash text!, created_at tz=now, expires_at tz!, revoked_at tz, last_opened_at tz, open_count int=0, tell_centre bool=false",
  family_shares: "id uuid=new, story_id uuid!, child_id uuid!, user_id uuid!, translations json={}, shared_at tz=now",
  family_replies: "id uuid=new, link_id uuid!, story_id uuid, child_id uuid!, user_id uuid!, body text!, body_en text, created_at tz=now, seen_at tz",
  story_checks: "id uuid=new, story_id uuid!, user_id uuid!, token_hash text!, status text=sent, leader_name text, comment text, created_at tz=now, opened_at tz, decided_at tz, expires_at tz!, revoked_at tz, centre_name text, share_counts bool=false, offer_ref_hash text, offer_claimed_by uuid, offer_claimed_at tz, offer_invited_at tz, join_consent bool=false, show_sources bool=false",
  centre_story_reviews: "id uuid=new, centre_id uuid!, story_id uuid!, author_id uuid!, reviewer_id uuid, status text!, note text, created_at tz=now, updated_at tz=now, author_seen_at tz",
  centres: "id uuid=new, name text!, created_by uuid, stripe_customer_id text, stripe_subscription_id text, plan text, seat_limit int=10, created_at tz=now, updated_at tz=now, sample_team_at tz, start_code text",
  centre_members: "centre_id uuid!, user_id uuid!, role text=educator, status text=active, shares_stories bool=false, joined_at tz=now, removed_at tz, shares_stories_since tz, joined_via text",
  centre_invites: "id uuid=new, centre_id uuid!, email text!, role text=educator, token text!, invited_by uuid, expires_at tz!, accepted_at tz, accepted_by uuid, revoked_at tz, created_at tz=now, from_leader_offer bool=false, invitee_name text",
  centre_children: "id uuid=new, centre_id uuid!, name text!, created_by uuid, created_at tz=now",
  centre_child_links: "child_profile_id uuid!, centre_child_id uuid!, centre_id uuid!, linked_by uuid, created_at tz=now",
  leader_sets: "id uuid=new, user_id uuid!, token_hash text!, offer_ref_hash text, offer_claimed_by uuid, offer_claimed_at tz, offer_invited_at tz, centre_name text, status text=sent, join_consent bool=false, show_sources bool=false, created_at tz=now, opened_at tz, expires_at tz!, revoked_at tz, purged_at tz",
  leader_set_items: "id uuid=new, set_id uuid!, position int!, mode text!, framework text!, child_first_name text, note text, draft json, decision text, comment text, decided_at tz",
  offer_grants: "id uuid=new, user_id uuid!, offer_id text!, granted_at tz=now, expires_at tz!, email_sent_at tz, email_status text, clicked_at tz, checkout_started_at tz, checkout_session_id text, redeemed_at tz, stripe_subscription_id text, metadata json={}",
  assistant_edits: "id uuid=new, user_id uuid!, story_id uuid, instruction text!, before_text text, after_text text, change_summary text, accepted bool=false, feedback int, feedback_note text, created_at tz=now",
  page_events: "id uuid=new, event_type text!, session_id text!, user_id uuid, path text, referrer_host text, utm_source text, utm_medium text, utm_campaign text, device text, country text, metadata json={}, created_at tz=now",
  educator_care: "user_id uuid!, writing_day text, writing_hour int, writing_zone text, writing_email bool=false, writing_set_at tz, writing_sent_at tz, writing_unanswered int=0, writing_rested_at tz, writing_waved_at tz, monday_off_at tz, monday_sent_at tz, thanks json={}, regular_asked_on text, updated_at tz=now",
  email_unsubscribes: "id uuid=new, user_id uuid, email text!, reason text, metadata json={}, unsubscribed_at tz=now, created_at tz=now",
};
/** A person's own token may not read these: only the server. */
const SERVER_ONLY = new Set(["family_links", "family_shares", "family_replies", "story_checks", "centre_story_reviews", "centres", "centre_members", "centre_invites", "centre_children", "centre_child_links", "leader_sets", "leader_set_items", "offer_grants", "page_events", "educator_care", "email_unsubscribes"]);
/** What points at what, and what happens to it when that goes. */
const LINKS: Array<{ table: string; column: string; to: string; gone: "with it" | "set to null" }> = [
  ...["family_shares", "story_checks", "centre_story_reviews"].map((table) => ({ table, column: "story_id", to: "stories", gone: "with it" as const })),
  ...["family_replies", "child_voice_notes", "assistant_edits"].map((table) => ({ table, column: "story_id", to: "stories", gone: "set to null" as const })),
  { table: "wall_cards", column: "source_story_id", to: "stories", gone: "set to null" },
  ...["stories", "daily_captures"].map((table) => ({ table, column: "child_id", to: "child_profiles", gone: "set to null" as const })),
];

type Column = { name: string; type: string; needed: boolean; start: string | null };
const columnsOf = (table: string): Column[] => SCHEMA[table].split(", ").map((part) => {
  const [, name, type, needed, start] = /^(\w+) (\w+)(!?)(?:=(.*))?$/.exec(part) as RegExpExecArray;
  return { name, type, needed: needed === "!", start: start ?? null };
});
const COLUMNS = Object.fromEntries(Object.keys(SCHEMA).map((table) => [table, columnsOf(table)]));

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** The time as the database writes it: six decimals and an offset. */
export const dbTime = (at: string | number | Date = Date.now()) => new Date(at).toISOString().replace(/\.(\d{3})Z$/, ".$1000+00:00");

/** Every word in a row, however deep. */
const textIn = (value: unknown): string => (typeof value === "string" ? value : value && typeof value === "object" ? Object.values(value).map(textIn).join(" ") : "");

class DbError extends Error {
  constructor(readonly status: number, readonly code: string, message: string) { super(message); }
}

function whole(table: string, given: Row): Row {
  for (const key of Object.keys(given)) if (!COLUMNS[table].some((column) => column.name === key)) throw new DbError(400, "PGRST204", `Could not find the '${key}' column of '${table}' in the schema cache`);
  return Object.fromEntries(COLUMNS[table].map(({ name, type, needed, start }) => {
    let value = given[name];
    if (value === undefined) value = start === null ? null : start === "new" ? randomUUID() : start === "now" ? dbTime() : type === "json" || type === "arr" ? JSON.parse(start) : type === "int" ? Number(start) : type === "bool" ? start === "true" : start;
    if (value === null && needed) throw new DbError(400, "23502", `null value in column "${name}" of relation "${table}" violates not-null constraint`);
    if (value !== null && type === "uuid" && !UUID.test(String(value))) throw new DbError(400, "22P02", `invalid input syntax for type uuid: "${value}"`);
    if (value !== null && type === "tz") value = Number.isNaN(Date.parse(String(value))) ? (() => { throw new DbError(400, "22007", `invalid input syntax for type timestamp with time zone: "${value}"`); })() : /\+00:00$/.test(String(value)) ? value : dbTime(String(value));
    return [name, value];
  }));
}

// ---- Reading a request the way the database's own front door does. ----

type Where = { path: string; not: boolean; op: string; value: string };
export type Ask = { method: string; table: string; select: string; where: Where[]; order: Array<{ path: string; down: boolean }>; limit: number | null; offset: number; body: unknown; returning: boolean; one: boolean; count: boolean; /** For an upsert: what makes two rows the same, and what happens to the one that is there. */ sameBy: string[]; ifThere: "leave" | "change" | null; as: "server" | string };

const RESERVED = new Set(["select", "order", "limit", "offset", "columns", "on_conflict"]);

/** Microseconds for a time, else the value: so "…32.5+00:00" and "…32.500Z" are one instant. */
function comparable(value: unknown): unknown {
  if (typeof value !== "string" || !/^\d{4}-\d\d-\d\dT\d\d:\d\d/.test(value)) return value;
  const second = Date.parse(value.replace(/\.\d+/, ""));
  return second * 1000 + Number((/\.(\d+)/.exec(value)?.[1] ?? "0").padEnd(6, "0").slice(0, 6));
}

function read(row: Row, path: string): unknown {
  const [column, ...steps] = path.split(/->>?/);
  const found = steps.reduce<unknown>((so, step) => (so && typeof so === "object" ? (so as Row)[step] : undefined), row[column]);
  if (!steps.length) return found;
  if (found === undefined || found === null) return null;
  return path.includes("->>") ? (typeof found === "object" ? JSON.stringify(found) : String(found)) : found;
}

const listOf = (value: string) => [...value.slice(1, -1).matchAll(/"((?:[^"\\]|\\.)*)"|([^,]+)/g)].map((match) => (match[1] !== undefined ? match[1].replace(/\\(.)/g, "$1") : match[2]));

function passes(row: Row, { path, not, op, value }: Where): boolean {
  const mine = read(row, path);
  const yes = ((): boolean => {
    if (op === "is") return value === "null" ? mine === null || mine === undefined : String(mine) === value;
    if (mine === null || mine === undefined) return false;
    if (op === "in") return listOf(value).includes(String(mine));
    const a = comparable(mine) as number | string;
    const b = (typeof a === "number" && typeof mine !== "number" ? comparable(value) : typeof mine === "number" ? Number(value) : value) as number | string;
    if (op === "eq") return typeof a === "number" ? a === b : String(a) === String(b);
    if (op === "neq") return typeof a === "number" ? a !== b : String(a) !== String(b);
    if (op === "gt") return a > b;
    if (op === "gte") return a >= b;
    if (op === "lt") return a < b;
    if (op === "lte") return a <= b;
    throw new DbError(400, "PGRST100", `this pretend database does not know "${op}"`);
  })();
  return not ? mine !== null && mine !== undefined && !yes || (not && op === "is" && !yes) : yes;
}

function picked(row: Row, select: string): Row {
  if (!select || select === "*") return { ...row };
  return Object.fromEntries(select.split(",").flatMap((part): Array<[string, unknown]> => {
    if (part === "*") return Object.entries(row);
    const [, as, path] = /^(?:(\w+):)?(.+)$/.exec(part) as RegExpExecArray;
    return [[as ?? path.split(/->>?/).pop() ?? path, read(row, path)]];
  }));
}

function checkColumns(ask: Ask) {
  const known = COLUMNS[ask.table];
  const paths = [...(ask.select && ask.select !== "*" ? ask.select.split(",").map((part) => part.replace(/^\w+:/, "")).filter((part) => part !== "*") : []), ...ask.where.map((one) => one.path), ...ask.order.map((one) => one.path)];
  for (const path of paths) {
    const column = known.find((one) => one.name === path.split(/->>?/)[0]);
    if (!column) throw new DbError(400, "42703", `column ${ask.table}.${path} does not exist`);
  }
  for (const { path, op, value } of ask.where) {
    const column = known.find((one) => one.name === path);
    const values = op === "in" ? listOf(value) : op === "is" ? [] : [value];
    if (column?.type === "uuid") for (const one of values) if (!UUID.test(one)) throw new DbError(400, "22P02", `invalid input syntax for type uuid: "${one}"`);
  }
}

// ---- The server. ----

type Rpc = (args: Record<string, any>) => unknown;

export type PretendServer = ReturnType<typeof startServer>;

export function startServer(start: { people?: Person[]; tables?: Record<string, Row[]> } = {}) {
  const people = [...(start.people ?? [])];
  const tables: Record<string, Row[]> = Object.fromEntries(Object.keys(SCHEMA).map((table) => [table, []]));
  const add = (table: string, row: Row) => { const full = whole(table, row); tables[table].push(full); return full; };
  for (const [table, rows] of Object.entries(start.tables ?? {})) for (const row of rows) add(table, row);
  for (const person of people) if (!tables.profiles.some((row) => row.id === person.id)) add("profiles", { id: person.id, email: person.email, full_name: person.name });

  const asked: Ask[] = [];
  const outside: string[] = [];
  const failing = new Map<string, (ask: Ask) => boolean>();
  const absent = new Set<string>();
  /** Runs before a request is answered: for two things at once. */
  const waits: Array<(ask: Ask | { rpc: string }) => Promise<void> | void> = [];

  // private.allowance_uses and private.rate_limits, with the functions that keep them.
  const uses: Array<{ id: number; scope: string; key: string; at: number; until: number }> = [];
  const rates = new Map<string, number>();
  let nextUse = 1;
  const countUses = (scope: string, key: string, since: string) => uses.filter((use) => use.scope === scope && use.key === key && use.at >= Date.parse(since)).length;
  const rpcs: Record<string, Rpc> = {
    take_allowance: ({ p_scope, p_key_hash, p_since, p_limit, p_keep_until }) => {
      for (let i = uses.length - 1; i >= 0; i -= 1) if (uses[i].until < Date.now()) uses.splice(i, 1);
      const used = countUses(p_scope, p_key_hash, p_since);
      if (used >= p_limit) return [{ use_id: null, used }];
      uses.push({ id: nextUse, scope: p_scope, key: p_key_hash, at: Date.now(), until: Date.parse(p_keep_until) });
      return [{ use_id: nextUse++, used: used + 1 }];
    },
    count_allowance: ({ p_scope, p_key_hash, p_since }) => countUses(p_scope, p_key_hash, p_since),
    give_back_allowance: ({ p_use_id, p_scope, p_key_hash }) => {
      const at = uses.findIndex((use) => use.id === p_use_id && use.scope === p_scope && use.key === p_key_hash);
      if (at >= 0) uses.splice(at, 1);
      return null;
    },
    consume_rate_limit: ({ p_scope, p_key_hash, p_window_seconds, p_limit }) => {
      const key = `${p_scope}|${p_key_hash}|${Math.floor(Date.now() / 1000 / p_window_seconds)}`;
      rates.set(key, (rates.get(key) ?? 0) + 1);
      return (rates.get(key) as number) <= p_limit;
    },
    get_app_secret: () => null,
    // supabase/migrations/20260917_centre_team_model.sql: everybody in the centre, with what they have written.
    centre_activity: ({ p_centre_id }) => tables.centre_members.filter((member) => member.centre_id === p_centre_id && member.status === "active").flatMap((member) => {
      const who = tables.profiles.find((one) => one.id === member.user_id);
      if (!who) return [];
      const recent = tables.stories.filter((one) => one.user_id === who.id && Date.parse(String(one.created_at)) >= Date.now() - 30 * 86_400_000).length;
      return [{ user_id: who.id, full_name: who.full_name, email: who.email, role: member.role, shares_stories: member.shares_stories, stories_total: who.total_stories ?? 0, stories_30d: recent, last_story_at: who.last_story_at ?? null, joined_at: member.joined_at }];
    }),
  };

  const remove = (table: string, row: Row) => {
    tables[table].splice(tables[table].indexOf(row), 1);
    for (const link of LINKS.filter((one) => one.to === table)) {
      for (const other of tables[link.table].filter((one) => one[link.column] === row.id)) {
        if (link.gone === "with it") remove(link.table, other);
        else other[link.column] = null;
      }
    }
  };

  function run(ask: Ask): { rows: Row[]; total: number } {
    if (ask.as !== "server" && SERVER_ONLY.has(ask.table)) throw new DbError(403, "42501", `permission denied for table ${ask.table}`);
    checkColumns(ask);
    // And it refuses half a character, wherever in the row it is.
    if (ask.body && /[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/.test(textIn(ask.body))) throw new DbError(400, "22P02", "invalid input syntax for type json: Unicode low surrogate must follow a high surrogate");
    const table = tables[ask.table];
    if (ask.method === "POST") {
      const added = (Array.isArray(ask.body) ? ask.body : [ask.body]).flatMap((given): Row[] => {
        const row = whole(ask.table, given as Row);
        const there = table.find((one) => ask.sameBy.every((column) => row[column] != null && one[column] === row[column]));
        if (there && ask.ifThere === "leave") return [];
        if (there && ask.ifThere === "change") return [Object.assign(there, Object.fromEntries(Object.entries(row).filter(([key]) => key in (given as Row))))];
        if (there) throw new DbError(409, "23505", `duplicate key value violates unique constraint "${ask.table}_pkey"`);
        for (const link of LINKS.filter((one) => one.table === ask.table && row[one.column] !== null)) if (!tables[link.to].some((one) => one.id === row[link.column])) throw new DbError(409, "23503", `insert or update on table "${ask.table}" violates foreign key constraint`);
        // The real one counts characters, where JavaScript counts the two halves of an emoji.
        if (ask.table === "daily_captures" && ([...String(row.note)].length < 10 || [...String(row.note)].length > 2000)) throw new DbError(400, "23514", "new row violates check constraint \"daily_captures_note_length\"");
        table.push(row);
        return [row];
      });
      return { rows: added, total: added.length };
    }
    let found = table.filter((row) => ask.where.every((one) => passes(row, one)));
    if (ask.method === "PATCH") {
      const changed = found.map((row) => Object.assign(row, Object.fromEntries(Object.entries(whole(ask.table, { ...row, ...(ask.body as Row) })).filter(([key]) => key in (ask.body as Row)))));
      return { rows: changed, total: changed.length };
    }
    if (ask.method === "DELETE") {
      for (const row of found) remove(ask.table, row);
      return { rows: found, total: found.length };
    }
    const total = found.length;
    found = [...found].sort((a, b) => {
      for (const { path, down } of ask.order) {
        const x = comparable(read(a, path)) as string | number | null;
        const y = comparable(read(b, path)) as string | number | null;
        if (x === y) continue;
        if (x === null || y === null) return (x === null) === down ? -1 : 1;
        return (x < y ? -1 : 1) * (down ? -1 : 1);
      }
      return 0;
    });
    // The database hands back at most 1,000 rows a request, whatever was asked for.
    return { rows: found.slice(ask.offset, ask.offset + Math.min(ask.limit ?? 1000, 1000)), total };
  }

  const problem = (status: number, code: string, message: string) => Response.json({ code, message, details: null, hint: null }, { status });

  async function answer(url: URL, init: RequestInit): Promise<Response> {
    const headers = new Headers(init.headers);
    const token = (headers.get("authorization") ?? "").replace(/^Bearer /, "");
    const person = people.find((one) => one.token === token);
    if (url.pathname === "/auth/v1/user") {
      return person
        ? Response.json({ id: person.id, aud: "authenticated", role: "authenticated", email: person.email, app_metadata: {}, user_metadata: { full_name: person.name }, created_at: "2026-10-01T00:00:00Z" })
        : Response.json({ code: 403, error_code: "bad_jwt", msg: "invalid JWT" }, { status: 403 });
    }
    const as = token === SERVICE_KEY ? "server" : person?.id ?? "nobody";
    const [, what] = /^\/rest\/v1\/(.+)$/.exec(url.pathname) ?? [];
    if (!what) return problem(404, "404", `nothing at ${url.pathname}`);
    const body = typeof init.body === "string" && init.body ? JSON.parse(init.body) : null;

    if (what.startsWith("rpc/")) {
      const name = what.slice(4);
      for (const wait of waits) await wait({ rpc: name });
      if (as !== "server") return problem(403, "42501", `permission denied for function ${name}`);
      if (!rpcs[name] || failing.has(`rpc/${name}`)) return problem(404, "PGRST202", `Could not find the function public.${name} in the schema cache`);
      return Response.json(rpcs[name](body ?? {}));
    }
    if (!SCHEMA[what] || absent.has(what)) return problem(404, "PGRST205", `Could not find the table 'public.${what}' in the schema cache`);

    const ask: Ask = {
      method: (init.method ?? "GET").toUpperCase(), table: what, select: (url.searchParams.get("select") ?? "").replace(/\s+/g, ""),
      where: [...url.searchParams].filter(([key]) => !RESERVED.has(key)).map(([path, given]) => {
        const [, not, op, value] = /^(not\.)?(\w+)\.([\s\S]*)$/.exec(given) as RegExpExecArray;
        return { path, not: Boolean(not), op, value };
      }),
      order: (url.searchParams.get("order") ?? "").split(",").filter(Boolean).map((part) => ({ path: part.split(".")[0], down: part.split(".")[1] === "desc" })),
      limit: url.searchParams.has("limit") ? Number(url.searchParams.get("limit")) : null, offset: Number(url.searchParams.get("offset") ?? 0),
      body, returning: (headers.get("prefer") ?? "").includes("return=representation"), one: (headers.get("accept") ?? "").includes("pgrst.object"), count: (headers.get("prefer") ?? "").includes("count=exact"), as,
      sameBy: (url.searchParams.get("on_conflict") ?? "id").split(","), ifThere: (headers.get("prefer") ?? "").includes("resolution=ignore-duplicates") ? "leave" : (headers.get("prefer") ?? "").includes("resolution=merge-duplicates") ? "change" : null,
    };
    asked.push(ask);
    for (const wait of waits) await wait(ask);
    if (failing.get(what)?.(ask)) return problem(500, "57014", "canceling statement due to statement timeout");
    try {
      const { rows, total } = run(ask);
      const shown = rows.map((row) => picked(row, ask.select));
      const extra = { "content-range": `${rows.length ? `0-${rows.length - 1}` : "*"}/${ask.count ? total : "*"}` };
      if (ask.method === "HEAD") return new Response(null, { status: 200, headers: extra });
      if (ask.one && shown.length !== 1) return problem(406, "PGRST116", "JSON object requested, multiple (or no) rows returned");
      if (ask.method !== "GET" && !ask.returning) return new Response(null, { status: ask.method === "POST" ? 201 : 204, headers: extra });
      return Response.json(ask.one ? shown[0] : shown, { status: ask.method === "POST" ? 201 : 200, headers: extra });
    } catch (error) {
      if (error instanceof DbError) return problem(error.status, error.code, error.message);
      throw error;
    }
  }

  const emails: Array<Record<string, unknown>> = [];
  globalThis.fetch = (async (input: RequestInfo | URL, init: RequestInit = {}) => {
    const url = new URL(typeof input === "string" ? input : input instanceof URL ? input.href : input.url);
    if (url.origin === HOST) return answer(url, init);
    if (url.href === "https://api.resend.com/emails" && process.env.RESEND_API_KEY) {
      emails.push(JSON.parse(String(init.body)));
      return Response.json({ id: `email_${emails.length}` });
    }
    outside.push(url.href);
    throw new Error(`A test tried to reach ${url.host}.`);
  }) as typeof fetch;

  type Handler = (request: NextRequest, context: any) => Promise<Response> | Response;
  type Extra = { params?: Record<string, string>; headers?: Record<string, string>; body?: unknown; form?: FormData; raw?: string };

  /** Calls a route as the phone does, or with no sign-in at all. */
  async function call(person: Person | null, method: string, path: string, handler: Handler, extra: Extra = {}): Promise<Answer> {
    const headers = new Headers({ "user-agent": "StoryLoop-iOS/1.0 (iPhone; iOS 18.2)", "x-storyloop-app": "ios", "x-forwarded-for": "203.0.113.7", ...(person ? { authorization: `Bearer ${person.token}` } : {}), ...extra.headers });
    if (extra.body !== undefined || extra.raw !== undefined) headers.set("content-type", "application/json");
    const request = new NextRequest(`https://storyloop.test${path}`, { method, headers, body: extra.form ?? extra.raw ?? (extra.body === undefined ? undefined : JSON.stringify(extra.body)) });
    const cookies = new RequestCookies(new Headers());
    const response = await workAsyncStorage.run({ route: path, forceStatic: false, dynamicShouldError: false } as never, () =>
      workUnitAsyncStorage.run({ type: "request", phase: "action", headers: request.headers, cookies, userspaceMutableCookies: cookies } as never, async () => handler(request, { params: Promise.resolve(extra.params ?? {}) })));
    const text = await response.text();
    let parsed: unknown = null;
    try { parsed = JSON.parse(text); } catch { /* not every answer is JSON: the passport is a file */ }
    return { status: response.status, body: parsed, headers: response.headers, text };
  }
  const caller = (person: Person | null) => ({
    get: (path: string, handler: Handler, extra?: Extra) => call(person, "GET", path, handler, extra),
    post: (path: string, handler: Handler, body?: unknown, extra?: Extra) => call(person, "POST", path, handler, { body, ...extra }),
    patch: (path: string, handler: Handler, body?: unknown, extra?: Extra) => call(person, "PATCH", path, handler, { body, ...extra }),
    delete: (path: string, handler: Handler, extra?: Extra) => call(person, "DELETE", path, handler, extra),
  });

  return {
    tables, add, asked, outside, uses, waits, emails,
    as: (person: Person) => caller(person),
    signedOut: caller(null),
    /** Every request to this table fails, as when the database is slow, until mend(). */
    fail: (table: string, when: (ask: Ask) => boolean = () => true) => failing.set(table, when),
    mend: () => failing.clear(),
    /** This table is not in the database yet: its migration has not been run. */
    without: (table: string) => absent.add(table),
  };
}

export const person = (id: number, name: string): Person => ({
  id: `aaaaaaaa-0000-4000-8000-${String(id).padStart(12, "0")}`, email: `${name.toLowerCase().normalize("NFD").replace(/[^a-z]/g, "")}@example.test`, name, token: `head.person${id}.sign`,
});
/** A made-up id that reads as one: uuid(7). */
export const uuid = (n: number, family = "b") => `${family.repeat(8)}-0000-4000-8000-${String(n).padStart(12, "0")}`;

/** Stops the clock at this moment, for everything: our code, the pretend database, the real client. */
export function setClock(at: string) {
  mock.timers.reset();
  mock.timers.enable({ apis: ["Date"], now: new Date(at) });
}

/** What was written to the server's own log while `work` ran. Nothing is printed. */
export async function loggedBy<T>(work: () => Promise<T>): Promise<{ result: T; log: string }> {
  const lines: string[] = [];
  const keep = (...parts: unknown[]) => { lines.push(parts.map((part) => (part instanceof Error ? `${part.message}\n${part.stack ?? ""}` : typeof part === "string" ? part : JSON.stringify(part))).join(" ")); };
  const quiet = (["error", "warn", "log", "info"] as const).map((name) => mock.method(console, name, keep));
  try { return { result: await work(), log: lines.join("\n") }; } finally { quiet.forEach((one) => one.mock.restore()); }
}
