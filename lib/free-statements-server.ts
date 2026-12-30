import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { createAdminSupabase, hasSupabaseAdminConfig } from "@/lib/supabase/admin";
import { consumeRateLimit } from "@/lib/rate-limit";
import {
  ACCOUNT_FREE_DRAFTS,
  NETWORK_FREE_DRAFTS,
  NETWORK_WINDOW_DAYS,
  freeDraftDecision,
  freeDraftRefusal,
  freeDraftsLeft,
  freeMonthRefusal,
  freeMonthStart,
} from "@/lib/free-statements";

/**
 * Counting the free statements (lib/free-statements.ts has the rule).
 *
 * A draft is counted BEFORE the model is called, so two taps at once cannot
 * both get the last one, and given back if no draft came of it: a failed try
 * never costs anyone a free draft. The counts are rows in
 * private.allowance_uses (20261222_free_allowances.sql), kept only as long as
 * they count.
 */
const DAY_MS = 86_400_000;
const NETWORK_SCOPE = "free-draft-network";
const MONTH_SCOPE = "free-statement-month";
/** Tries, finished or not, from one address in an hour: a broken or scripted caller, not a teacher. */
const TRIES_AN_HOUR = 10;

const keyHash = (key: string) => createHash("sha256").update(key).digest("hex");

type Taken = { ok: boolean; used: number | null; giveBack: () => Promise<void> };
const nothing = async () => {};

async function take(scope: string, key: string, since: Date, limit: number, keepUntil: Date, fallback: { key: string; days: number }): Promise<Taken> {
  if (hasSupabaseAdminConfig()) {
    try {
      const admin = createAdminSupabase();
      const hash = keyHash(key);
      const { data, error } = await admin.rpc("take_allowance", { p_scope: scope, p_key_hash: hash, p_since: since.toISOString(), p_limit: limit, p_keep_until: keepUntil.toISOString() });
      const row = (Array.isArray(data) ? data[0] : data) as { use_id: number | null; used: number } | null;
      if (!error && row) {
        const id = row.use_id;
        if (id === null) return { ok: false, used: Number(row.used), giveBack: nothing };
        return {
          ok: true,
          used: Number(row.used),
          giveBack: async () => {
            const { error: backError } = await admin.rpc("give_back_allowance", { p_use_id: id, p_scope: scope, p_key_hash: hash });
            if (backError) console.error("Free draft not given back:", backError.message);
          },
        };
      }
      console.error("Free draft count failed:", error?.message ?? "no answer");
    } catch (error) {
      console.error("Free draft count unreachable:", error);
    }
  }
  // The count cannot be read (the migration not applied yet, the database away):
  // the ordinary limiter holds the line. It cannot give a draft back or say how many are left.
  return { ok: await consumeRateLimit({ scope, key: fallback.key, limit, windowSeconds: fallback.days * 86_400 }), used: null, giveBack: nothing };
}

// ---- The public page: one draft per browser, three per address in 7 days. ----

export const FREE_DRAFT_COOKIE = "sl_free_draft";
/** The longest a browser keeps a cookie. */
const COOKIE_MAX_AGE = 400 * 24 * 60 * 60;

function sign(payload: string): string | null {
  const base = process.env.FREE_DRAFT_SECRET?.trim() || process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() || process.env.ADMIN_JWT_SECRET?.trim();
  if (!base) return null;
  const secret = createHash("sha256").update(`storyloop-free-draft:${base}`).digest();
  return createHmac("sha256", secret).update(payload).digest("base64url");
}

/** The cookie's value: when, a random part, our signature. Nothing about the person or the child. */
export function freeDraftMark(now = Date.now()): string | null {
  const payload = `${now}.${randomBytes(9).toString("base64url")}`;
  const signature = sign(payload);
  return signature ? `${payload}.${signature}` : null;
}

/** Whether a cookie value is one we set. A made-up one counts for nothing. */
export function isFreeDraftMark(value: string | undefined): boolean {
  if (!value || value.length > 200) return false;
  const cut = value.lastIndexOf(".");
  const expected = cut > 0 ? sign(value.slice(0, cut)) : null;
  if (!expected) return false;
  const a = Buffer.from(expected);
  const b = Buffer.from(value.slice(cut + 1));
  return a.length === b.length && timingSafeEqual(a, b);
}

export type FreeDraftGate =
  | { refusal: NextResponse }
  | { refusal: null; done: <T extends NextResponse>(response: T) => T; giveBack: () => Promise<void> };

/** Asked by the public route before any model call. `done` marks the browser on its finished draft. */
export async function openFreeDraft(request: NextRequest, address: string, now = new Date()): Promise<FreeDraftGate> {
  const refuse = (why: "browser" | "network") => ({ refusal: NextResponse.json(freeDraftRefusal(why), { status: 429 }) });
  if (freeDraftDecision({ browserUsed: isFreeDraftMark(request.cookies.get(FREE_DRAFT_COOKIE)?.value), networkUsed: 0 }) === "browser") return refuse("browser");
  if (!(await consumeRateLimit({ scope: "free-draft-tries", key: address, limit: TRIES_AN_HOUR, windowSeconds: 3600 }))) return refuse("network");
  const window = NETWORK_WINDOW_DAYS * DAY_MS;
  // The address is scrambled with our own secret first, so the row alone never says whose it is.
  const taken = await take(NETWORK_SCOPE, sign(`network:${address}`) ?? address, new Date(now.getTime() - window), NETWORK_FREE_DRAFTS, new Date(now.getTime() + window), { key: address, days: NETWORK_WINDOW_DAYS });
  if (!taken.ok) return refuse("network");
  return {
    refusal: null,
    giveBack: taken.giveBack,
    done: (response) => {
      const mark = freeDraftMark(now.getTime());
      if (mark) response.cookies.set(FREE_DRAFT_COOKIE, mark, { httpOnly: true, sameSite: "lax", secure: request.nextUrl.protocol === "https:", path: "/api/transition-draft", maxAge: COOKIE_MAX_AGE });
      return response;
    },
  };
}

// ---- A free account (and a free week): three a month. ----

export type FreeStatement = { refusal: NextResponse | null; left: number | null; giveBack: () => Promise<void> };

/** Takes one of this month's three, or refuses with the date they come back. `extra` goes in the refusal (payToday). */
export async function takeFreeStatement(userId: string, extra: Record<string, unknown> = {}, now = new Date()): Promise<FreeStatement> {
  const since = freeMonthStart(now);
  const taken = await take(MONTH_SCOPE, userId, since, ACCOUNT_FREE_DRAFTS, new Date(since.getTime() + 62 * DAY_MS), { key: `${userId}:${since.toISOString().slice(0, 7)}`, days: 31 });
  return {
    refusal: taken.ok ? null : NextResponse.json({ ...freeMonthRefusal(now), ...extra }, { status: 429 }),
    left: taken.used === null ? null : freeDraftsLeft(taken.used),
    giveBack: taken.giveBack,
  };
}

/** How many are left this month, for the page. null when it cannot be read: the page then states the rule, not a number. */
export async function readFreeStatementsLeft(userId: string, now = new Date()): Promise<number | null> {
  try {
    const { data, error } = await createAdminSupabase().rpc("count_allowance", { p_scope: MONTH_SCOPE, p_key_hash: keyHash(userId), p_since: freeMonthStart(now).toISOString() });
    return error || typeof data !== "number" ? null : freeDraftsLeft(data);
  } catch {
    return null;
  }
}
