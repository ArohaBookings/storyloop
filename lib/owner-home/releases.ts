/**
 * The releases, so a chart can say "this is when we changed it". The list below
 * is history up to the day this page was built; from then on every new deploy
 * adds itself (lib/owner-home/load.ts writes one admin_audit_log row the first
 * time it sees a new commit), so nobody has to keep a list. Pure.
 */
export type Release = { at: string; label: string };

export const RELEASE_ACTION = "release_seen";

export const PAST_RELEASES: Release[] = [
  { at: "2026-11-10T09:00:00+13:00", label: "Photo of my notes, family link" },
  { at: "2026-11-13T12:00:00+13:00", label: "Film on the homepage, centres free" },
  { at: "2026-11-20T12:00:00+13:00", label: "Price on the walls, new sign-up" },
  { at: "2026-11-25T18:00:00+13:00", label: "Leader path, statements need a plan" },
  { at: "2026-12-02T12:00:00+13:00", label: "Statement pages show value first" },
  { at: "2026-12-09T15:25:00+13:00", label: "Leader pages" },
  { at: "2026-12-16T20:00:00+13:00", label: "Polish, sample centre" },
];

/** Past and recorded releases together, oldest first, one a day at most (a day's last push is the day's release). */
export function mergeReleases(recorded: Array<{ created_at: string; details: unknown }>): Release[] {
  const byDay = new Map(PAST_RELEASES.map((release) => [release.at.slice(0, 10), release]));
  for (const row of [...recorded].sort((a, b) => a.created_at.localeCompare(b.created_at))) {
    const details = (row.details ?? {}) as { label?: unknown };
    const label = typeof details.label === "string" && details.label.trim() ? details.label.trim().slice(0, 60) : "Release";
    byDay.set(new Intl.DateTimeFormat("en-CA", { timeZone: "Pacific/Auckland" }).format(new Date(row.created_at)), { at: row.created_at, label });
  }
  return [...byDay.values()].sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
}
