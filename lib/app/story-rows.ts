import { NEWEST } from "@/lib/app/children";
import type { AppPerson } from "@/lib/app/guard";
import { rows } from "@/lib/app/reading";
import { checksOf } from "@/lib/app/story-page";
import { happenedAt, previewOf, titleOf } from "@/lib/app/story-view";
import { isStoryId } from "@/lib/following-on-server";
import { CHECK_COLUMNS } from "@/lib/story-check-server";
import { checkState, type CheckRow } from "@/lib/story-check";
import { createAdminSupabase } from "@/lib/supabase/admin";

/** What a list needs to say what is left to check: three things out of a story's details, not all of them. */
export type ToCheck = { reviewed_at: string | null; educator_checks: unknown; privacy_issues: unknown };
export const TO_CHECK_COLUMNS = "reviewed_at:metadata->>reviewedAt, educator_checks:metadata->educatorChecks, privacy_issues:metadata->privacyGuardian->issues";
/** As many as the story's own page shows, and none once somebody has marked it as checked. Pure. */
export const leftToCheck = (saved: ToCheck): number => (saved.reviewed_at ? 0 : checksOf({ educatorChecks: saved.educator_checks, privacyGuardian: { issues: saved.privacy_issues } }).length);

/** A saved story as a list reads it, enough for its title and its day. Also read by lib/auth/settle-address.ts. */
export type ListRow = { id: string; child_id: string | null; child_name: string | null; created_at: string; story_text: string; stored_title: string | null; edited_at: string | null; observed_at: string | null };
export const LIST_COLUMNS = "id, child_id, child_name, created_at, story_text, stored_title:metadata->>storyTitle, edited_at:metadata->>editedAt, observed_at:metadata->>observedAt";
/** The same with what is left to check: what storyRows() needs. */
export type WholeRow = ListRow & ToCheck;
export const ROW_COLUMNS = `${LIST_COLUMNS}, ${TO_CHECK_COLUMNS}`;

export type Match = { in: "child" | "title" | "note" | "story"; text: string };
export type LeaderMark = "waiting" | "looks_good" | "change" | null;

export const listTitle = (saved: ListRow) => titleOf({ text: saved.story_text, storedTitle: saved.stored_title, childName: saved.child_name });

/** What a leader said about each story, by whichever way they said it last: their private link, or the centre's team page. Of these stories, or of all of them. */
export async function leaderMarks({ user }: AppPerson, ids?: string[]): Promise<Map<string, LeaderMark>> {
  const admin = createAdminSupabase();
  const sent = admin.from("story_checks").select(CHECK_COLUMNS).eq("user_id", user.id).order("created_at", { ascending: false }).limit(NEWEST);
  const looked = admin.from("centre_story_reviews").select("story_id, status, updated_at").eq("author_id", user.id).order("updated_at", { ascending: false }).limit(NEWEST);
  const [checks, reviews] = await Promise.all([
    rows<CheckRow>(ids ? sent.in("story_id", ids) : sent),
    rows<{ story_id: string; status: string; updated_at: string }>(ids ? looked.in("story_id", ids) : looked),
  ]);
  return new Map([...new Set([...checks, ...reviews].map((one) => one.story_id))].map((id) => {
    const check = checks.find((one) => one.story_id === id);
    const review = reviews.find((one) => one.story_id === id);
    const state = check ? checkState(check) : null;
    const said: Array<{ mark: LeaderMark; at: string }> = [];
    if (check && state === "open") said.push({ mark: "waiting", at: check.created_at });
    if (check && state === "answered") said.push({ mark: check.status === "approved" ? "looks_good" : "change", at: check.decided_at ?? check.created_at });
    if (review) said.push({ mark: review.status === "note" ? "change" : "looks_good", at: review.updated_at });
    said.sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
    return [id, said[0]?.mark ?? null];
  }));
}

/** The stories a family can read now. Of these, or of all of them. */
export async function sharedStories({ user }: AppPerson, ids?: string[]): Promise<Set<string>> {
  const shares = createAdminSupabase().from("family_shares").select("story_id").eq("user_id", user.id).limit(NEWEST);
  return new Set((await rows<{ story_id: string }>(ids ? shares.in("story_id", ids) : shares)).map((share) => share.story_id));
}

/** Rows ready to show, in the order given. */
export async function storyRows(person: AppPerson, saved: WholeRow[], matches: Map<string, Match> = new Map()) {
  if (!saved.length) return [];
  const ids = saved.map((one) => one.id);
  const [marks, shared, replies] = await Promise.all([
    leaderMarks(person, ids),
    sharedStories(person, ids),
    rows<{ story_id: string }>(createAdminSupabase().from("family_replies").select("story_id").eq("user_id", person.user.id).is("seen_at", null).in("story_id", ids).limit(500)),
  ]);
  return saved.map((one) => ({
    id: one.id,
    title: listTitle(one),
    preview: previewOf(one.story_text),
    childId: one.child_id,
    childName: one.child_name?.trim() || null,
    createdAt: one.created_at,
    happenedAt: happenedAt(one.observed_at, one.created_at),
    editedAt: one.edited_at || null,
    unseenReplies: replies.filter((reply) => reply.story_id === one.id).length,
    leader: marks.get(one.id) ?? null,
    toCheck: leftToCheck(one),
    shared: shared.has(one.id),
    match: matches.get(one.id) ?? null,
  }));
}

// ---- A page at a time, by the last story seen: one written meanwhile never repeats a row or skips one. ----

type Place = { at: string; id: string };
type Placed = { created_at: string; id: string };

const placeOf = (one: Placed) => Buffer.from(JSON.stringify([one.created_at, one.id])).toString("base64url");
const DATABASE_TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,6})?(\+00:00|Z)$/;

/** The place a page left off, null for the top, or "bad" for anything we did not make ourselves. Pure. */
export function readPlace(value: unknown): Place | null | "bad" {
  if (value === undefined || value === null || value === "") return null;
  try {
    const [at, id] = JSON.parse(Buffer.from(String(value), "base64url").toString("utf8")) as unknown[];
    return typeof at === "string" && DATABASE_TIME.test(at) && isStoryId(id) ? { at, id } : "bad";
  } catch {
    return "bad";
  }
}

export const readLimit = (value: unknown) => { const limit = Math.floor(Number(value)); return Number.isFinite(limit) && limit >= 1 ? Math.min(limit, 50) : 30; };

/** Newest first, and the same order every time for two saved in one instant. The database writes every time one way, so letters compare. Pure. */
const newestFirst = (a: Placed, b: Placed) => {
  const [x, y] = a.created_at === b.created_at ? [a.id, b.id] : [a.created_at, b.created_at];
  return x === y ? 0 : x < y ? 1 : -1;
};

export function pageFrom<T extends Placed>(list: T[], place: Place | null, limit: number): { page: T[]; nextCursor: string | null } {
  const after = [...list].sort(newestFirst).filter((one) => !place || newestFirst({ created_at: place.at, id: place.id }, one) < 0);
  const page = after.slice(0, limit);
  return { page, nextCursor: after.length > limit ? placeOf(page[page.length - 1]) : null };
}
/** Read this many past a page, so stories saved in the same instant as the last one are not lost at the join. */
export const SPARE = 51;
