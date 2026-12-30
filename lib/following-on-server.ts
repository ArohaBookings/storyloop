/**
 * The queries behind "Last time" and the joined-up loop (23 December 2026,
 * CHILD_THREAD_ON). Only this account's own stories: every query names the
 * user, as well as the row level security under it. A colleague's stories are
 * left out on purpose: the follow-up path opens an educator's own stories only.
 */
import { happenedAt } from "@/lib/app/story-view";
import { followedFrom, lastTime, storiesOf, theLoop, type LastTime, type LoopStep, type StoryRow } from "@/lib/following-on";
import type { createClient } from "@/lib/supabase/server";

type Database = Awaited<ReturnType<typeof createClient>>;
const WHOLE_ROW = "id, child_id, child_name, created_at, observations, next_steps, metadata";
const LOOP_MAX = 12;

/** This child's last story, or null. Two small reads: who and when first, then the one row with words in it. */
export async function readLastTime(db: Database, userId: string, child: { id: string | null; name: string }): Promise<LastTime | null> {
  const { data, error } = await db.from("stories").select("id, child_id, child_name, created_at").eq("user_id", userId).order("created_at", { ascending: false }).limit(1000);
  if (error) throw error;
  const theirs = storiesOf(data ?? [], child);
  if (!theirs.length) return null;
  const { data: row } = await db.from("stories").select(WHOLE_ROW).eq("id", theirs[0].id).eq("user_id", userId).maybeSingle();
  const last = row ? lastTime(row as StoryRow, child.name || (row.child_name ?? ""), theirs.length) : null;
  // A moment caught on Tuesday and written up on Friday was on Tuesday, as the child's page says.
  return last && { ...last, at: happenedAt((row?.metadata as { observedAt?: unknown } | null)?.observedAt, last.at) };
}

/** The loop a story closes, oldest first, or [] when it follows on from nothing. One read per step back: loops are short. */
export async function readLoop(db: Database, userId: string, storyId: string): Promise<{ name: string; steps: LoopStep[] }> {
  const rows: StoryRow[] = [];
  for (let id = storyId; id && rows.length < LOOP_MAX && !rows.some((row) => row.id === id); id = followedFrom(rows[rows.length - 1])) {
    const { data } = await db.from("stories").select(WHOLE_ROW).eq("id", id).eq("user_id", userId).maybeSingle();
    if (!data) break;
    rows.push(data as StoryRow);
  }
  return { name: (rows[0]?.child_name ?? "").trim(), steps: theLoop(rows, storyId, LOOP_MAX) };
}

/** Ids come from an address or a request: anything else never reaches the database. */
export const isStoryId = (value: unknown): value is string => typeof value === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
