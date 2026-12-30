import { createHash } from "node:crypto";
import { createAdminSupabase } from "@/lib/supabase/admin";

/**
 * Taking a place before something is done, and giving it back when it was not
 * (29 December 2026). The database does the taking in one step, so two at the
 * same moment cannot both have the last one (20261222_free_allowances.sql, the
 * same functions as the free statements).
 *
 * When the database cannot say, the answer is "unknown" and the caller decides.
 * It never falls back to the ordinary limiter by itself: that counts in whole
 * hours and days, and would lock an educator out until tomorrow.
 */
export type Taken = { state: "taken"; used: number; giveBack: () => Promise<void> } | { state: "full"; used: number } | { state: "unknown" };

const hashOf = (key: string) => createHash("sha256").update(key).digest("hex");

export async function take({ scope, key, windowMs, limit, keepMs = windowMs }: { scope: string; key: string; windowMs: number; limit: number; keepMs?: number }): Promise<Taken> {
  const now = Date.now();
  const place = { p_scope: scope, p_key_hash: hashOf(key) };
  try {
    const admin = createAdminSupabase();
    const { data, error } = await admin.rpc("take_allowance", { ...place, p_since: new Date(now - windowMs).toISOString(), p_limit: limit, p_keep_until: new Date(now + keepMs).toISOString() });
    const row = (Array.isArray(data) ? data[0] : data) as { use_id: number | null; used: number } | null | undefined;
    if (error || !row) throw new Error(error?.message ?? "no answer");
    if (row.use_id === null) return { state: "full", used: Number(row.used) };
    return {
      state: "taken",
      used: Number(row.used),
      giveBack: async () => {
        const { error: kept } = await admin.rpc("give_back_allowance", { p_use_id: row.use_id, ...place });
        if (kept) console.error(`App ${scope}: a place was not given back.`, kept.message);
      },
    };
  } catch (error) {
    console.error(`App ${scope}: the count could not be read.`, error instanceof Error ? error.message : "unknown");
    return { state: "unknown" };
  }
}

/** How many are taken, or null when the database cannot say. */
export async function taken({ scope, key, windowMs }: { scope: string; key: string; windowMs: number }): Promise<number | null> {
  try {
    const { data, error } = await createAdminSupabase().rpc("count_allowance", { p_scope: scope, p_key_hash: hashOf(key), p_since: new Date(Date.now() - windowMs).toISOString() });
    if (error || typeof data !== "number") throw new Error(error?.message ?? "no answer");
    return data;
  } catch (error) {
    console.error(`App ${scope}: the count could not be read.`, error instanceof Error ? error.message : "unknown");
    return null;
  }
}
