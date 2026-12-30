import { randomUUID } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";

/**
 * Supabase in memory, for testing the routes the iPhone app calls (29 Dec 2026).
 *
 * It stands in where the client calls fetch, so the real client, the real queries and every helper that makes its
 * own client run as they do live. The tables have exactly the columns supabase/schema.sql and the migrations give
 * them, so a misspelt column fails here as it would in the database. Emails to Resend are kept in `emails`. Any other
 * address throws, unless the test stands in for it with `elsewhere`: a test that needs the network is wrong.
 */
export type Row = Record<string, unknown>;
type Answer = { status?: number; body?: unknown; headers?: Record<string, string> };

const NOT_COLUMNS = new Set(["primary", "unique", "check", "constraint", "foreign", "references", "or", "and", "exclude"]);
type Table = { columns: Set<string>; key: string[] };
let schema: Map<string, Table> | null = null;

/** Every public table, its columns and its key, read from the SQL the database is made from. */
export function tablesFromMigrations(): Map<string, Table> {
  if (schema) return schema;
  const files = ["supabase/schema.sql", ...readdirSync("supabase/migrations").filter((name) => name.endsWith(".sql")).sort().map((name) => `supabase/migrations/${name}`)];
  const sql = files.map((file) => readFileSync(file, "utf8")).join("\n").replace(/--[^\n]*/g, "");
  schema = new Map();
  const table = (name: string) => schema!.get(name) ?? schema!.set(name, { columns: new Set(), key: [] }).get(name)!;
  for (const [, name, body] of sql.matchAll(/create table if not exists public\.(\w+)\s*\(([\s\S]*?)\n\)\s*;/g)) {
    for (const line of body.split("\n")) {
      const column = /^\s*(\w+)\s+\w/.exec(line)?.[1];
      const whole = /^\s*primary key \(([^)]+)\)/.exec(line);
      if (whole) table(name).key = whole[1].split(",").map((part) => part.trim());
      if (!column || NOT_COLUMNS.has(column)) continue;
      table(name).columns.add(column);
      if (/primary key/.test(line)) table(name).key = [column];
    }
  }
  for (const [, name, body] of sql.matchAll(/alter table (?:if exists )?(?:public\.)?(\w+)\s+([\s\S]*?);/g)) {
    for (const [, column] of body.matchAll(/add column (?:if not exists )?(\w+)/g)) table(name).columns.add(column);
  }
  return schema;
}

const read = (row: Row, column: string): unknown => {
  const [name, inner] = column.split(/->>?/);
  return inner ? ((row[name] ?? {}) as Row)[inner] : row[name];
};
const isDate = (value: string) => /^\d{4}-\d\d-\d\dT/.test(value);
const compare = (a: unknown, b: string) => (isDate(String(a)) && isDate(b) ? Date.parse(String(a)) - Date.parse(b) : Number(a) - Number(b));

function matches(row: Row, column: string, filter: string): boolean {
  if (filter.startsWith("not.")) return !matches(row, column, filter.slice(4));
  const value = read(row, column);
  const op = filter.slice(0, filter.indexOf("."));
  const want = filter.slice(op.length + 1);
  if (op === "is") return want === "null" ? value == null : String(value) === want;
  if (value == null) return false;
  if (op === "eq") return isDate(want) ? compare(value, want) === 0 : String(value) === want;
  if (op === "neq") return String(value) !== want;
  // "%" stands for anything, as in the database; every other letter for itself.
  if (op === "ilike") return new RegExp(`^${want.split("%").map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("[\\s\\S]*")}$`, "i").test(String(value));
  if (op === "in") return want.slice(1, -1).split(",").map((part) => part.replace(/^"|"$/g, "")).includes(String(value));
  const order = compare(value, want);
  if (op === "gt") return order > 0;
  if (op === "gte") return order >= 0;
  if (op === "lt") return order < 0;
  if (op === "lte") return order <= 0;
  throw new Error(`The memory database does not know the filter ${column}=${filter}`);
}

export class MemorySupabase {
  tables = new Map<string, Row[]>();
  users = new Map<string, Row>();
  files: string[] = [];
  /** What went out through Resend. Nothing really does. */
  emails: Row[] = [];
  /** Every write and every call to auth, in order: "delete profiles", "auth delete <id>", "rpc forget_person". */
  log: string[] = [];
  /** Tables, functions or "table.column" that a migration has not made yet. */
  missing = new Set<string>();
  /** Tables or functions that answer with an error. */
  broken = new Set<string>();
  rpc: Record<string, (args: Row) => unknown> = {};
  /** Something that happens elsewhere just after a table has been read: how a test makes two things cross. */
  afterRead: ((table: string) => void) | null = null;
  /** Stands in for one more address, such as Apple's. Answer null for one it does not know. */
  elsewhere: ((url: URL, body: string) => Response | null | Promise<Response | null>) | null = null;
  /** Who is signed in where: the person, by their access token. */
  readonly sessions = new Map<string, string>();
  /** The one link or code that is still good for each person: their id, by its hash. Asking for another ends it. */
  private links = new Map<string, string>();
  private counts = new Map<string, number>();
  /** Places taken in the counted allowances (20261222_free_allowances.sql). A test makes time pass by moving `at`. */
  uses: Array<{ id: number; scope: string; key: string; at: number }> = [];
  private nextUse = 1;

  constructor(seed: { tables?: Record<string, Row[]>; users?: object[] } = {}) {
    for (const [name, rows] of Object.entries(seed.tables ?? {})) this.tables.set(name, rows.map((row) => ({ ...row })));
    for (const user of (seed.users ?? []) as Row[]) this.users.set(String(user.id), structuredClone(user));
    process.env.NEXT_PUBLIC_SUPABASE_URL = "http://memory.supabase.test";
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "anon-for-tests";
    process.env.SUPABASE_SERVICE_ROLE_KEY = "service-role-for-tests-only-0123456789";
    process.env.RESEND_API_KEY = "re_for_tests";
    // Stripe's client does not use fetch, so nothing here would stop it. It is sent to a port on this machine that
    // nobody listens on (lib/stripe-client.ts): a test that forgets to stand in for Stripe fails and never reaches it.
    process.env.STRIPE_API_BASE_FOR_TESTS = "http://127.0.0.1:9";
    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const request = input instanceof Request ? input : new Request(input, init);
      const text = await request.text();
      return (await this.elsewhere?.(new URL(request.url), text)) ?? this.answer(new URL(request.url), request.method, request.headers, text);
    }) as typeof fetch;
  }

  /** Signs somebody in on one more device and gives its access token. */
  signIn(id: string): string {
    const token = `device.${this.sessions.size + 1}.token`;
    this.sessions.set(token, id);
    return token;
  }

  rows(table: string): Row[] {
    return this.tables.get(table) ?? this.tables.set(table, []).get(table)!;
  }

  private answer(url: URL, method: string, headers: Headers, text: string): Response {
    const body = text ? JSON.parse(text) : null;
    let reply: Answer;
    if (url.href.startsWith("https://api.resend.com/emails")) {
      if (this.broken.has("resend")) reply = { status: 500, body: { name: "internal_server_error", message: "Resend is down" } };
      else {
        this.emails.push(body as Row);
        reply = { body: { id: `email-${this.emails.length}` } };
      }
    } else if (url.hostname !== "memory.supabase.test") throw new Error(`This test tried to reach ${url.href}`);
    else if (url.pathname.startsWith("/rest/v1/rpc/")) reply = this.call(url.pathname.slice("/rest/v1/rpc/".length), (body ?? {}) as Row);
    else if (url.pathname.startsWith("/rest/v1/")) reply = this.table(url.pathname.slice("/rest/v1/".length), url.searchParams, method, headers, body);
    else if (url.pathname.startsWith("/auth/v1/")) reply = this.auth(url.pathname.slice("/auth/v1/".length), url.searchParams, method, headers, (body ?? {}) as Row);
    else if (url.pathname.startsWith("/storage/v1/object/")) reply = this.storage(url.pathname.slice("/storage/v1/object/".length), method, (body ?? {}) as Row);
    else throw new Error(`The memory database has no ${url.pathname}`);
    const empty = method === "HEAD" || reply.body === undefined;
    return new Response(empty ? null : JSON.stringify(reply.body), { status: reply.status ?? 200, headers: { "content-type": "application/json", ...reply.headers } });
  }

  private call(name: string, args: Row): Answer {
    if (this.missing.has(name)) return { status: 404, body: { code: "PGRST202", message: `Could not find the function public.${name} in the schema cache` } };
    if (this.broken.has(name)) return { status: 500, body: { code: "XX000", message: `${name} is broken` } };
    if (this.rpc[name]) {
      this.log.push(`rpc ${name}`);
      return { body: this.rpc[name](args) ?? null };
    }
    if (name === "consume_rate_limit") {
      const key = `${args.p_scope}:${args.p_key_hash}`;
      this.counts.set(key, (this.counts.get(key) ?? 0) + 1);
      return { body: this.counts.get(key)! <= Number(args.p_limit) };
    }
    if (["take_allowance", "count_allowance", "give_back_allowance"].includes(name)) {
      const mine = this.uses.filter((use) => use.scope === args.p_scope && use.key === args.p_key_hash);
      const used = mine.filter((use) => use.at >= Date.parse(String(args.p_since))).length;
      if (name === "count_allowance") return { body: used };
      if (name === "give_back_allowance") {
        this.uses = this.uses.filter((use) => !(mine.includes(use) && use.id === args.p_use_id));
        return { body: null };
      }
      if (used >= Number(args.p_limit)) return { body: [{ use_id: null, used }] };
      this.uses.push({ id: this.nextUse, scope: String(args.p_scope), key: String(args.p_key_hash), at: Date.now() });
      return { body: [{ use_id: this.nextUse++, used: used + 1 }] };
    }
    throw new Error(`The memory database has no function ${name}`);
  }

  private table(name: string, params: URLSearchParams, method: string, headers: Headers, body: unknown): Answer {
    const known = tablesFromMigrations().get(name);
    if (!known || this.missing.has(name)) return { status: 404, body: { code: "PGRST205", message: `Could not find the table 'public.${name}' in the schema cache` } };
    if (this.broken.has(name)) return { status: 500, body: { code: "XX000", message: `${name} is broken` } };
    const has = (column: string) => known.columns.has(column.split(/->>?/)[0]) && !this.missing.has(`${name}.${column}`);
    const noColumn = (column: string): Answer => ({ status: 400, body: { code: "42703", message: `column ${name}.${column} does not exist` } });

    // "name:column" gives a column another name in the answer.
    const wanted = (params.get("select") ?? "*").split(",").map((part) => part.trim()).filter(Boolean).map((part) => /^(?:(\w+):)?(.+)$/.exec(part)!.slice(1) as [string | undefined, string]);
    for (const [, column] of wanted) if (column !== "*" && !has(column)) return noColumn(column);
    const either = (params.get("or") ?? "").replace(/^\(|\)$/g, "").split(",").filter(Boolean).map((part) => [part.slice(0, part.indexOf(".")), part.slice(part.indexOf(".") + 1)]);
    const filters = [...params].filter(([key]) => !["select", "order", "limit", "offset", "on_conflict", "columns", "or"].includes(key));
    for (const [column] of [...filters, ...either]) if (!has(column)) return noColumn(column);
    const pass = (row: Row) => filters.every(([column, filter]) => matches(row, column, filter)) && (!either.length || either.some(([column, filter]) => matches(row, column, filter)));
    const show = (row: Row) => {
      const columns = wanted.some(([, column]) => column === "*") ? [...known.columns].filter(has).map((column) => [undefined, column] as const) : wanted;
      return Object.fromEntries(columns.map(([name, column]) => [name ?? column.split(/->>?/).at(-1)!, read(row, column) ?? null]));
    };
    const prefer = headers.get("prefer") ?? "";
    const finish = (rows: Row[], status: number): Answer => {
      if (method !== "GET" && method !== "HEAD" && !prefer.includes("return=representation")) return { status: status === 200 ? 204 : status };
      const shown = rows.map(show);
      if (!headers.get("accept")?.includes("vnd.pgrst.object")) return { status, body: shown };
      if (shown.length === 1) return { status, body: shown[0] };
      return { status: 406, body: { code: "PGRST116", details: `The result contains ${shown.length} rows`, message: "Cannot coerce the result to a single JSON object" } };
    };

    if (method === "GET" || method === "HEAD") {
      let rows = this.rows(name).filter(pass);
      const total = rows.length;
      for (const part of (params.get("order") ?? "").split(",").filter(Boolean).reverse()) {
        const [column, direction] = part.split(".");
        const at = (row: Row) => String(read(row, column) ?? "");
        rows = [...rows].sort((a, b) => (direction === "desc" ? -1 : 1) * at(a).localeCompare(at(b)));
      }
      const from = Number(params.get("offset") ?? 0);
      rows = rows.slice(from, params.has("limit") ? from + Number(params.get("limit")) : undefined);
      const reply = { ...finish(rows, 200), headers: { "content-range": `${rows.length ? `0-${rows.length - 1}` : "*"}/${prefer.includes("count=exact") ? total : "*"}` } };
      this.afterRead?.(name);
      return reply;
    }

    const given = (Array.isArray(body) ? body : body ? [body] : []) as Row[];
    for (const row of given) for (const column of Object.keys(row)) {
      if (!has(column)) return { status: 400, body: { code: "PGRST204", message: `Could not find the '${column}' column of '${name}' in the schema cache` } };
    }
    this.log.push(`${{ POST: "insert", PATCH: "update", DELETE: "delete" }[method]} ${name}`);
    if (method === "DELETE") {
      const gone = this.rows(name).filter(pass);
      this.tables.set(name, this.rows(name).filter((row) => !pass(row)));
      return finish(gone, 200);
    }
    if (method === "PATCH") {
      const changed = this.rows(name).filter(pass);
      for (const row of changed) Object.assign(row, given[0]);
      return finish(changed, 200);
    }
    const conflict = (params.get("on_conflict") ?? "").split(",").filter(Boolean);
    const key = conflict.length ? conflict : known.key;
    const made: Row[] = [];
    for (const row of given) {
      const fresh: Row = { ...(known.columns.has("id") ? { id: randomUUID() } : {}), ...(known.columns.has("created_at") ? { created_at: new Date().toISOString() } : {}), ...row };
      const same = key.length ? this.rows(name).find((old) => key.every((column) => old[column] === fresh[column])) : undefined;
      if (same && prefer.includes("resolution=ignore-duplicates")) continue;
      if (same && prefer.includes("resolution=merge-duplicates")) made.push(Object.assign(same, row));
      else if (same) return { status: 409, body: { code: "23505", message: `duplicate key value violates unique constraint "${name}_pkey"` } };
      else {
        this.rows(name).push(fresh);
        made.push(fresh);
      }
    }
    return finish(made, 201);
  }

  private auth(path: string, params: URLSearchParams, method: string, headers: Headers, body: Row): Answer {
    const version = { "x-supabase-api-version": "2024-01-01" };
    const notFound: Answer = { status: 404, headers: version, body: { code: "user_not_found", message: "User not found" } };
    if (this.broken.has("auth")) return { status: 500, headers: version, body: { code: "unexpected_failure", message: "auth is broken" } };
    if (path === "admin/generate_link") {
      const user = [...this.users.values()].find((one) => one.email === body.email);
      this.log.push(`auth link ${body.type}`);
      // As Supabase does: a recovery link for a stranger is refused, a magic link for a stranger makes them an account.
      if (!user && body.type === "recovery") return notFound;
      if (!user) throw new Error(`A ${String(body.type)} link for ${String(body.email)} would have made a new account`);
      const mark = `${String(body.type)}-${this.log.length}`;
      for (const [hash, id] of this.links) if (id === user.id) this.links.delete(hash);
      this.links.set(`hashed-${mark}`, String(user.id));
      return { body: { ...user, action_link: `http://memory.supabase.test/verify?token=${mark}`, email_otp: "482913", hashed_token: `hashed-${mark}`, redirect_to: "", verification_type: body.type } };
    }
    if (path === "verify") {
      const id = this.links.get(String(body.token_hash));
      this.links.delete(String(body.token_hash));
      const user = id ? this.users.get(id) : undefined;
      if (!user) return { status: 403, headers: version, body: { code: "otp_expired", message: "Email link is invalid or has expired" } };
      this.log.push(`auth verify ${id}`);
      return { body: { access_token: "header.payload.signature", refresh_token: "refresh", token_type: "bearer", expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, user } };
    }
    if (path === "user" || path.startsWith("user/identities/")) {
      // What a person may do to their own login, with their own token.
      const token = (headers.get("authorization") ?? "").replace("Bearer ", "");
      const user = this.users.get(this.sessions.get(token) ?? "");
      if (!user) return { status: 403, headers: version, body: { code: "session_not_found", message: "Session from session_id claim in JWT does not exist" } };
      if (method === "DELETE") {
        const id = path.slice("user/identities/".length);
        this.log.push(`auth unlink ${id}`);
        user.identities = (user.identities as Row[]).filter((identity) => identity.identity_id !== id);
        return { body: {} };
      }
      if (method === "PUT" && typeof body.password === "string") {
        // With a second step on the account, a sign in that has not passed it may not change the password.
        if ((user.factors as Row[] | undefined)?.length) return { status: 401, headers: version, body: { code: "insufficient_aal", message: "AAL2 session is required" } };
        this.log.push("auth own password");
        user.test_password = body.password;
        // As Supabase does: every other device is signed out, and this one stays.
        for (const [other, id] of this.sessions) if (id === user.id && other !== token) this.sessions.delete(other);
      }
      return { body: user };
    }
    if (path === "logout") {
      this.log.push(`auth sign out ${params.get("scope")} ${headers.get("authorization")}`);
      return { status: 204 };
    }
    const factors = /^admin\/users\/([\w-]+)\/factors(?:\/([\w-]+))?$/.exec(path);
    if (factors) {
      const owner = this.users.get(factors[1]);
      if (!owner) return notFound;
      if (method === "DELETE") {
        this.log.push(`auth factor off ${factors[2]}`);
        owner.factors = ((owner.factors as Row[] | undefined) ?? []).filter((factor) => factor.id !== factors[2]);
        return { body: { id: factors[2] } };
      }
      return { body: owner.factors ?? [] };
    }
    const id = /^admin\/users\/([\w-]+)$/.exec(path)?.[1];
    const user = id ? this.users.get(id) : undefined;
    if (!id) throw new Error(`The memory database has no auth/${path}`);
    if (!user) return notFound;
    if (method === "DELETE") {
      this.log.push(`auth delete ${id}`);
      this.users.delete(id);
      this.tables.set("profiles", this.rows("profiles").filter((row) => row.id !== id));
      return { body: {} };
    }
    if (method === "PUT") {
      this.log.push(`auth update ${Object.keys(body).sort().join("+")}`);
      for (const field of ["app_metadata", "user_metadata"]) {
        if (!body[field]) continue;
        const merged = { ...(user[field] as Row), ...(body[field] as Row) };
        user[field] = Object.fromEntries(Object.entries(merged).filter(([, value]) => value !== null));
      }
      if (body.password !== undefined) {
        user.test_password = body.password;
        // Changed by the admin, every device is signed out, the one that is asking too.
        for (const [device, whose] of this.sessions) if (whose === user.id) this.sessions.delete(device);
      }
    }
    return { body: user };
  }

  private storage(path: string, method: string, body: Row): Answer {
    if (this.missing.has("child-media")) return { status: 404, body: { statusCode: "404", error: "Bucket not found", message: "Bucket not found" } };
    if (this.broken.has("child-media")) return { status: 500, body: { statusCode: "500", error: "Internal", message: "storage is broken" } };
    if (path.startsWith("list/")) {
      const prefix = `${String(body.prefix ?? "").replace(/\/$/, "")}/`;
      const inside = this.files.filter((file) => file.startsWith(prefix)).map((file) => file.slice(prefix.length));
      const names = [...new Set(inside.map((rest) => rest.split("/")[0]))].slice(Number(body.offset ?? 0), Number(body.offset ?? 0) + Number(body.limit ?? 100));
      return { body: names.map((name) => ({ name, id: inside.includes(name) ? randomUUID() : null })) };
    }
    if (method === "DELETE") {
      const paths = body.prefixes as string[];
      this.log.push(`files removed ${paths.length}`);
      this.files = this.files.filter((file) => !paths.includes(file));
      return { body: paths.map((name) => ({ name })) };
    }
    throw new Error(`The memory database has no storage/${path}`);
  }
}
