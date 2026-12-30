import { refuse } from "@/lib/app/answers";
import type { AppPerson } from "@/lib/app/guard";
import { isOneChild } from "@/lib/app/one-child";
import { cut, rows, rowsAndCount } from "@/lib/app/reading";
import { fold, sameName } from "@/lib/child-names";
import { storiesOf } from "@/lib/following-on";
import { knownChildren, type ProfileRow } from "@/lib/known-children";
import type { WaitingStory } from "@/lib/who-is-waiting";
import type { KnownChildRow } from "@/lib/whos-next";

/** The most rows the database hands back at once. Past this the newest are read, and the answer says so. */
export const NEWEST = 1000;

/** A child's name as somebody sent it, in the size a saved child's may be. "" for none. Pure. */
export const nameFrom = (value: unknown): string => (typeof value === "string" ? cut(value.replace(/\s+/g, " ").trim(), 80).trim() : "");
/** Two saved children have this name, and a name alone cannot say which. */
export const whichChild = (name: string) => refuse(409, "which_child", `More than one of your children is called ${name}. Choose the one you mean.`);

type Reader = Pick<AppPerson, "supabase" | "user">;
export const readProfiles = ({ supabase, user }: Reader) =>
  rows<ProfileRow>(supabase.from("child_profiles").select("id, name, age_group, created_at").eq("user_id", user.id).order("name").limit(200));

/** A story as the class list reads it: whose it is and when, and none of its words. */
export type NamedStory = { id: string; child_id: string | null; child_name: string | null; created_at: string; observed_at: string | null };
/** `stories` is without the ones two saved children could each be meant by (withAnOwner). */
export type Everyone = { known: KnownChildRow[]; profiles: ProfileRow[]; stories: NamedStory[]; storyCount: number; partial: boolean };

/** Everyone this person has: saved children, then the names in their own stories. The same two reads as app/api/whos-next. */
export async function readChildren(person: Reader): Promise<Everyone> {
  const { supabase, user } = person;
  const [profiles, saved] = await Promise.all([
    readProfiles(person),
    rowsAndCount<NamedStory>(supabase.from("stories").select("id, child_id, child_name, created_at, observed_at:metadata->>observedAt", { count: "exact" }).eq("user_id", user.id).order("created_at", { ascending: false }).limit(NEWEST)),
  ]);
  const stories = withAnOwner(saved.rows, profiles);
  return { known: knownChildren(profiles, stories, isOneChild), profiles, stories, storyCount: saved.count, partial: saved.count > saved.rows.length };
}

/**
 * One child's stories, newest first: by the saved child, or by a name that
 * nobody has saved. A story that is a saved child's is never a name's: they may
 * have been called Tama too, until the second Tama came. Who is meant is
 * lib/following-on.ts's rule, which never guesses between two. Pure.
 */
export const storiesOfChild = ({ stories }: Everyone, child: { id: string | null; name: string }): NamedStory[] =>
  storiesOf(child.id ? stories : stories.filter((one) => !one.child_id), child);

/** Each child with their own stories, by the rule that counted them (lib/known-children.ts): the saved child on it, else the name on it. For stories that have been through withAnOwner(). Pure. */
export function storiesByChild<T extends WaitingStory>(known: KnownChildRow[], stories: T[]): Map<KnownChildRow, T[]> {
  const nameKey = (name: string) => fold(name).replace(/\s+/g, " ");
  const byId = new Map(known.map((child) => [child.childId, child]));
  const byName = new Map(known.map((child) => [nameKey(child.name), child]));
  const theirs = new Map(known.map((child): [KnownChildRow, T[]] => [child, []]));
  for (const story of stories) {
    const child = (story.child_id && byId.get(story.child_id)) || byName.get(nameKey(story.child_name ?? ""));
    if (child) theirs.get(child)?.push(story);
  }
  return theirs;
}

/** Nobody's name is on it. "Mia and Tama" is a name on it, though it is not one child's. Pure. */
export const hasNoName = (story: Pick<WaitingStory, "child_id" | "child_name">) => !story.child_id && !story.child_name?.trim();

/** The one child with exactly this name, with or without its macrons. When two share it, nobody: it is never guessed. Pure. */
function theOneNamed<T extends { name: string }>(children: T[], name: string | null): T | undefined {
  const same = name?.trim() ? children.filter((child) => sameName(child.name, name)) : [];
  return same.length === 1 ? same[0] : undefined;
}

/**
 * Without the stories that carry only a name two saved children share. Nobody
 * can say whose they are, and giving them to one would show a parent another
 * child's. They are still in the list of every story, and still found. Pure.
 */
export const withAnOwner = <T extends { child_id?: string | null; child_name?: string | null }>(saved: T[], children: Array<{ name: string }>): T[] =>
  saved.filter((one) => one.child_id || !one.child_name?.trim() || children.filter((child) => sameName(child.name, one.child_name ?? "")).length < 2);

/** Whose a caught moment is: by the saved child, or by the name when it was kept with a name and no profile. Pure. */
export function childOfMoment<T extends { name: string; childId: string | null }>(known: T[], moment: { child_id: string | null; child_name: string | null }): T | undefined {
  return moment.child_id ? known.find((child) => child.childId === moment.child_id) : theOneNamed(known, moment.child_name);
}

/**
 * Stories and moments with the saved child they are about filled in. One
 * written before the child was saved only carries the name, and sharing with a
 * family saves a child without going back to it. Without this the pickup brief
 * would say nothing was written down on a day there was a story. The same rule
 * as a child's own page (lib/following-on.ts storiesOf): a name that is on
 * another saved child's story as well, because they were called that once, is
 * nobody's. Pure.
 */
export function withChild<T extends { child_id: string | null; child_name: string | null }>(saved: T[], children: Array<{ id: string; name: string }>): T[] {
  const key = (name: string | null) => fold(name ?? "").replace(/\s+/g, " ");
  const on = new Map<string, Set<string>>();
  for (const one of saved) if (one.child_id && one.child_name) on.set(key(one.child_name), (on.get(key(one.child_name)) ?? new Set()).add(one.child_id));
  const meant = new Map<string, string | null>();
  const whose = (name: string | null) => {
    const k = key(name);
    if (!meant.has(k)) { const one = theOneNamed(children, name); meant.set(k, one && ![...(on.get(k) ?? [])].some((id) => id !== one.id) ? one.id : null); }
    return meant.get(k) ?? null;
  };
  return saved.map((one) => (one.child_id ? one : { ...one, child_id: whose(one.child_name) }));
}
