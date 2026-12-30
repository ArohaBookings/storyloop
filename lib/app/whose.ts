import { nameFrom, readProfiles } from "@/lib/app/children";
import type { AppPerson } from "@/lib/app/guard";
import { moveStory } from "@/lib/app/move";
import { isOneChild } from "@/lib/app/one-child";
import { asAge, row } from "@/lib/app/reading";
import { sameName, spokenName } from "@/lib/child-names";
import { isStoryId } from "@/lib/following-on-server";
import { createAdminSupabase } from "@/lib/supabase/admin";

type Named = { child_id: string | null; child_name: string | null; age_group: string | null };

/**
 * Whose a story is, before a family is let in or their words are kept (30 December 2026). For the app only.
 *
 * The website finds the child by the first word of the name (lib/family-link-server.ts, which is protected): a story about
 * "Tama R" goes to Tama's family, and "Te Ao" to Te Aroha's. In the app those are two children everywhere else, so here it
 * is the whole name, with or without its macrons, or nobody. The story hangs on the child afterwards. Without that, "it goes
 * along when you next write about Tama" is not true: the writer reads only stories that hang on a saved child.
 *
 * "Tama" when there is a Tama and a Tama R could be either: an older story often is. It is asked, as it always was.
 *
 * `picked` is who they chose themselves. With `save`, a child who is only a name is saved now, which sharing always did, when
 * nobody saved is called that. `own`: they were asked, and it is a child of that name whom nobody has saved.
 * Null when nobody can tell: there is no name, or more than one child's, two children could be meant, or it is with a family of another name. Then the app asks
 * which child it is.
 */
export async function whoseStory(person: AppPerson, storyId: string, { picked, save, own = false }: { picked?: unknown; save: boolean; own?: boolean }): Promise<string | null> {
  const { supabase, user } = person;
  if (!isStoryId(storyId)) return null;
  const story = await row<Named>(supabase.from("stories").select("child_id, child_name, age_group").eq("id", storyId).eq("user_id", user.id).maybeSingle());
  if (!story) return null;
  if (story.child_id) return story.child_id;
  let id = typeof picked === "string" && picked ? picked : null;
  if (!id) {
    const name = nameFrom(story.child_name);
    const [share, saved] = await Promise.all([
      row<{ child_id: string }>(createAdminSupabase().from("family_shares").select("child_id").eq("story_id", storyId).eq("user_id", user.id).maybeSingle()),
      readProfiles(person),
    ]);
    const called = name ? saved.filter((child) => sameName(child.name, name)) : [];
    // Shared before: the child whose family reads it, when that can be. "Tama R" with Tama's family is the website's first
    // word at work, or a name that was changed since. It stays as it is: nobody is moved for it, and nobody is saved.
    if (share) id = !name || called.some((child) => child.id === share.child_id) ? share.child_id : null;
    else if (called.length === 1 && saved.filter((child) => sameName(spokenName(child.name), name)).length < 2) id = called[0].id;
    // "Mia and Tama" and "The group" are on stories too, and are nobody to save.
    else if (save && !called.length && isOneChild(name, { told: own }) && (own || !saved.some((child) => sameName(spokenName(child.name), spokenName(name))))) id = (await row<{ id: string }>(supabase.from("child_profiles").insert({ user_id: user.id, name, age_group: asAge(story.age_group), updated_at: new Date().toISOString() }).select("id").single()))?.id ?? null;
  }
  return id && (await moveStory(person, storyId, { childId: id })).ok ? id : null;
}
