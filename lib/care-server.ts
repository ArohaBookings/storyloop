import { createAdminSupabase } from "@/lib/supabase/admin";
import type { WritingCare } from "@/lib/writing-day";

/**
 * What an educator asked to be reminded of and which quiet lines they have
 * seen (public.educator_care, supabase/migrations/20261224_looked_after.sql).
 *
 * Null means it could not be read, most likely because the migration is not in
 * yet: every caller then offers nothing rather than something it could not
 * remember having offered.
 */
export type Care = WritingCare & {
  user_id: string;
  writing_hour: number | null;
  writing_waved_at: string | null;
  monday_off_at: string | null;
  monday_sent_at: string | null;
  thanks: Record<string, string>;
  regular_asked_on: string | null;
};

const EMPTY: Omit<Care, "user_id"> = {
  writing_day: null, writing_hour: null, writing_zone: null, writing_email: false, writing_set_at: null, writing_sent_at: null,
  writing_unanswered: 0, writing_rested_at: null, writing_waved_at: null, monday_off_at: null, monday_sent_at: null, thanks: {}, regular_asked_on: null,
};

export async function loadCare(userId: string): Promise<Care | null> {
  try {
    const { data, error } = await createAdminSupabase().from("educator_care").select("*").eq("user_id", userId).maybeSingle();
    if (error) return null;
    return { ...EMPTY, ...(data ?? {}), user_id: userId } as Care;
  } catch {
    return null;
  }
}

/** Long lists of ids are asked for in batches, so a request never outgrows its address (lib/story-count.ts does the same). */
export const inBatches = <T,>(list: T[], size = 100): T[][] => Array.from({ length: Math.ceil(list.length / size) }, (_, i) => list.slice(i * size, (i + 1) * size));

/** Every row by user, for the email run; null when it could not be read. */
export async function loadCareFor(userIds: string[]): Promise<Map<string, Care> | null> {
  const rows = new Map<string, Care>(userIds.map((id) => [id, { ...EMPTY, user_id: id }]));
  for (const batch of inBatches(userIds)) {
    const { data, error } = await createAdminSupabase().from("educator_care").select("*").in("user_id", batch);
    if (error) return null;
    for (const row of data ?? []) rows.set(row.user_id as string, { ...EMPTY, ...row } as Care);
  }
  return rows;
}

export async function saveCare(userId: string, patch: Partial<Omit<Care, "user_id">>): Promise<boolean> {
  try {
    const { error } = await createAdminSupabase().from("educator_care").upsert({ user_id: userId, ...patch, updated_at: new Date().toISOString() }, { onConflict: "user_id" });
    if (error) console.error("Care not saved:", error.message);
    return !error;
  } catch {
    return false;
  }
}
