/**
 * The children an account already has (22 December 2026): saved profiles, then
 * the names in its own stories. 6 people have saved a profile and 72 have
 * written a story, so the stories are where most of the names are. Used by
 * app/api/whos-next/route.ts for the note reader (lib/whole-room.ts) and for
 * "Who's next?" (lib/whos-next.ts). Pure.
 */
import { looksLikeAName, sameName, type KnownChild } from "@/lib/whole-room";
import type { WaitingStory } from "@/lib/who-is-waiting";
import type { KnownChildRow } from "@/lib/whos-next";

export type ProfileRow = { id: string; name: string; age_group: string | null; created_at: string };

/** Everyone this account has: saved profiles, then names from its own stories. Newest spelling wins; anything that is not one name is left out, and the app has its own rule for that (lib/app/one-child.ts). Pure. */
export function knownChildren(profiles: ProfileRow[], stories: WaitingStory[], isOne: (name: string) => boolean = looksLikeAName): KnownChildRow[] {
  const known: KnownChildRow[] = profiles
    .filter((profile) => profile.name?.trim())
    .map((profile) => ({ name: profile.name.replace(/\s+/g, " ").trim(), childId: profile.id, ageGroup: profile.age_group, lastAt: null, stories: 0, savedAt: profile.created_at }));
  for (const story of stories) {
    const name = (story.child_name ?? "").replace(/\s+/g, " ").trim();
    let child = known.find((one) => story.child_id && one.childId === story.child_id) ?? known.find((one) => name && sameName(one.name, name));
    if (!child) {
      if (!name || !isOne(name)) continue;
      child = { name, childId: null, ageGroup: null, lastAt: null, stories: 0, savedAt: null };
      known.push(child);
    }
    child.stories += 1;
    if (!child.lastAt || Date.parse(story.created_at) > Date.parse(child.lastAt)) child.lastAt = story.created_at;
  }
  return known;
}

/** The names the note reader looks for first (lib/whole-room.ts). */
export const namesForReader = (known: KnownChildRow[]): KnownChild[] => known.map((child) => ({ name: child.name, childId: child.childId }));
