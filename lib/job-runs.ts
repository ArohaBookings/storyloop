import { createAdminSupabase } from "@/lib/supabase/admin";
import type { JobRow } from "@/lib/owner-home/types";

/**
 * The timed jobs, when each should run, and one row saying it did (job_runs, 23
 * Dec 2026). Until now a job that stopped firing looked the same as a quiet
 * day: the weekly blog schedule stopped after July 2026 and nobody knew.
 */
export type Job = { key: string; label: string; every: string; lateAfterHours: number; page: string };

export const JOBS: Job[] = [
  { key: "email-automation", label: "Emails", every: "every six hours", lateAfterHours: 13, page: "/admin/email" },
  { key: "blog", label: "Blog and Bing", every: "every morning", lateAfterHours: 30, page: "/admin/blog" },
  { key: "business-manager", label: "Weekly report", every: "Monday mornings", lateAfterHours: 8 * 24, page: "/admin/manager" },
  { key: "reset-usage", label: "Free stories start again", every: "the first of the month", lateAfterHours: 32 * 24, page: "/admin/system" },
];

/** Notes that a job ran. Never throws and never slows the job's own work: a missing table is only a missing note. */
export async function recordJobRun(job: string, ok: boolean, note?: string): Promise<void> {
  try {
    const { error } = await createAdminSupabase().rpc("record_job_run", { p_job: job, p_ok: ok, p_note: note?.slice(0, 200) ?? null });
    if (error) console.error("[job-runs] not recorded", job, error.message);
  } catch (error) {
    console.error("[job-runs] not recorded", job, error instanceof Error ? error.message : error);
  }
}

export type JobState = Job & { state: "ok" | "late" | "failed" | "waiting"; last: string | null; note: string | null };

/** Whether each job is on time. "Waiting" until it has had a fair chance to run since the record began. Pure. */
export function jobStates(rows: JobRow[], now: number, jobs: Job[] = JOBS): JobState[] {
  const began = Math.min(...rows.map((r) => Date.parse(r.first_ran_at)), now);
  return jobs.map((job) => {
    const row = rows.find((r) => r.job === job.key);
    const limit = job.lateAfterHours * 3_600_000;
    if (!row) return { ...job, state: now - began > limit ? "late" : "waiting", last: null, note: null };
    const state = now - Date.parse(row.last_ran_at) > limit ? "late" : row.last_ok ? "ok" : "failed";
    return { ...job, state, last: row.last_ran_at, note: row.last_note };
  });
}
