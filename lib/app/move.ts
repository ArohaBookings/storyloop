import { take } from "@/lib/app/allowance";
import { answer, notFound, refuse } from "@/lib/app/answers";
import { hasNoName, nameFrom, NEWEST, readProfiles, whichChild } from "@/lib/app/children";
import type { AppPerson } from "@/lib/app/guard";
import { asAge, asRecord, row, rows, type Loose } from "@/lib/app/reading";
import { noteBehind } from "@/lib/app/story-delete";
import { sameName } from "@/lib/child-names";
import { isStoryId } from "@/lib/following-on-server";
import { consumeRateLimit } from "@/lib/rate-limit";
import { createAdminSupabase } from "@/lib/supabase/admin";

/**
 * Whose a story is, put right (29 December 2026): one story to another child,
 * and two names that are one child. The website has no way to do either.
 *
 * A story that was with the first child's family leaves them before anything
 * else happens, and the story itself is saved last. So when a part of it fails
 * nobody reads what they should not, and trying again finishes the rest.
 *
 * What was made from it: the share goes, with its translations. What the
 * family wrote back stays with their own child. What a model wrote for that
 * family goes, because it has the first child's name in it and one press makes
 * it again. What a person wrote stays. A wall card stays up: nobody's name is
 * on one. The passport and the reports are made when they are asked for, so
 * they follow. "Following on" is cut where it would join two children.
 */
type Child = { id: string | null; name: string; age: string | null };
type Kept = { id: string; child_id: string | null; child_name: string | null; age_group: string | null; observations: string | null; metadata: unknown; updated_at: string | null };
const KEPT_COLUMNS = "id, child_id, child_name, age_group, observations, metadata, updated_at";

/** Written by a model for one family, with their child's name in it. */
const FOR_THE_FAMILY = ["familyConnectionPack", "familyConnectionPackGeneratedAt", "familyTranslationPack", "familyTranslationGeneratedAt", "parentFriendlyVersion", "parentFriendlyGeneratedAt"];
/** So many at a time, or their numbers do not fit in one address. */
const AT_ONCE = 100;
const inParts = <T>(all: T[]): T[][] => Array.from({ length: Math.ceil(all.length / AT_ONCE) }, (_, n) => all.slice(n * AT_ONCE, (n + 1) * AT_ONCE));

/** The child by the number on it, else by the name on it. Pure. */
const isAbout = (story: Pick<Kept, "child_id" | "child_name">, child: Child) => (story.child_id ? story.child_id === child.id : sameName(story.child_name ?? "", child.name));

/** Out of every other child's family. Theirs to keep: what they wrote back, without the story. */
async function leaveOtherFamilies({ user }: AppPerson, ids: string[], stays: string | null) {
  const admin = createAdminSupabase();
  const shares = admin.from("family_shares").delete().eq("user_id", user.id).in("story_id", ids);
  await rows((stays ? shares.neq("child_id", stays) : shares).select("id"));
  const replies = admin.from("family_replies").update({ story_id: null }).eq("user_id", user.id).in("story_id", ids);
  await rows((stays ? replies.neq("child_id", stays) : replies).select("id"));
}

/**
 * Changes one story, only if it is still as it was read. A story's details are
 * read and written back whole, so without this the later of two saves would
 * undo the other. Null when it is not there, or not theirs.
 */
async function changeStory({ supabase, user }: AppPerson, id: string, work: (story: Kept) => Promise<Loose | null>): Promise<Kept | null> {
  for (let look = 0; look < 5; look += 1) {
    const story = await row<Kept>(supabase.from("stories").select(KEPT_COLUMNS).eq("id", id).eq("user_id", user.id).maybeSingle());
    const change = story && (await work(story));
    if (!story || !change) return story;
    const asked = supabase.from("stories").update({ updated_at: new Date().toISOString(), ...change }).eq("id", id).eq("user_id", user.id);
    if (await row((story.updated_at ? asked.eq("updated_at", story.updated_at) : asked.is("updated_at", null)).select("id").maybeSingle())) return story;
  }
  throw new Error("the story kept changing");
}

const without = (more: Loose, keys: string[]) => Object.fromEntries(Object.entries(more).filter(([key]) => !keys.includes(key)));

/** Stories that follow on from this one and are not about this child stop doing so: a page made of both would show one family the other's child. */
async function cutWhatFollows(person: AppPerson, id: string, child: Child) {
  const after = await rows<Kept>(person.supabase.from("stories").select(KEPT_COLUMNS).eq("user_id", person.user.id).eq("metadata->>sourceStoryId", id).limit(50));
  for (const one of after) await changeStory(person, one.id, async (story) => (isAbout(story, child) || asRecord(story.metadata).sourceStoryId !== id ? null : { metadata: without(asRecord(story.metadata), ["sourceStoryId"]) }));
}

/** Who they mean: a saved child of theirs, or a name. A name one saved child has is that child. */
async function whoIsMeant(person: AppPerson, sent: Loose): Promise<Child | Response> {
  const { supabase, user } = person;
  let id = sent.childId;
  if (id === undefined || id === null) {
    const name = nameFrom(sent.name);
    if (!name) return refuse(400, "invalid", "Which child?");
    const [one, another] = (await readProfiles(person)).filter((child) => sameName(child.name, name));
    if (another) return whichChild(name);
    if (!one) return { id: null, name, age: null };
    id = one.id;
  }
  const child = isStoryId(id) ? await row<{ id: string; name: string; age_group: string | null }>(supabase.from("child_profiles").select("id, name, age_group").eq("id", id).eq("user_id", user.id).maybeSingle()) : null;
  return child ? { id: child.id, name: child.name, age: asAge(child.age_group) } : notFound("child");
}

/** PATCH /api/app/stories/[id]/child: { childId } or { name }. */
export async function moveStory(person: AppPerson, id: string, body: Loose | null): Promise<Response> {
  if (!isStoryId(id)) return notFound("story");
  const child = await whoIsMeant(person, asRecord(body));
  if (child instanceof Response) return child;
  const { supabase, user } = person;

  const moved = await changeStory(person, id, async (story) => {
    if (story.child_id === child.id && story.child_name === child.name) return null;
    await leaveOtherFamilies(person, [id], child.id);
    const more = asRecord(story.metadata);
    const note = await noteBehind(person, { note: (story.observations ?? "").trim(), momentId: more.momentId });
    if (note.length) await rows(supabase.from("daily_captures").update({ child_id: child.id, child_name: child.name, updated_at: new Date().toISOString() }).in("id", note).eq("user_id", user.id).select("id"));
    // Saved at last, or spelled another way: nothing about the story was wrong.
    // The website says "Edited" with the day by this time, and nobody has edited anything.
    if (isAbout(story, child)) return { child_id: child.id, child_name: child.name, updated_at: story.updated_at };

    await cutWhatFollows(person, id, child);
    const before = isStoryId(more.sourceStoryId) ? await row<Kept>(supabase.from("stories").select(KEPT_COLUMNS).eq("id", more.sourceStoryId).eq("user_id", user.id).maybeSingle()) : null;
    const nobody = hasNoName(story);
    return {
      child_id: child.id, child_name: child.name, age_group: child.age ?? (nobody ? story.age_group : null),
      metadata: without(more, [...(before && isAbout(before, child) ? [] : ["sourceStoryId"]), ...(nobody ? [] : FOR_THE_FAMILY)]),
    };
  });
  return moved ? answer({ childId: child.id, childName: child.name }) : notFound("story");
}

// ---- Two names, one child. ----

const CHILDREN_MAX = 100; // the same as app/api/children/route.ts
const PLACE_MS = 30_000;
const LOOKS = 40;
const LOOK_AGAIN_MS = 250;

/** One joining at a time for each person: two presses at once would each save the child. The second waits for the first. */
async function oneAtATime(person: AppPerson, work: () => Promise<Response>): Promise<Response> {
  for (let look = 0; look < LOOKS; look += 1) {
    const place = await take({ scope: "app-same-child", key: person.user.id, windowMs: PLACE_MS, limit: 1 });
    if (place.state !== "full") {
      try { return await work(); } finally { if (place.state === "taken") await place.giveBack(); }
    }
    await new Promise((done) => setTimeout(done, LOOK_AGAIN_MS));
  }
  return refuse(409, "busy", "The last change is still being saved. Try again in a minute.");
}

type OnlyNamed = { id: string; child_name: string | null; age_group: string | null };
/** Every story with only a name on it, newest first, however many years there are: the names are compared here, so none is ever in an address. */
async function storiesNamed({ supabase, user }: AppPerson) {
  const found: OnlyNamed[] = [];
  for (let from = 0; ; from += NEWEST) {
    const page = await rows<OnlyNamed>(supabase.from("stories").select("id, child_name, age_group").eq("user_id", user.id).is("child_id", null).order("created_at", { ascending: false }).order("id", { ascending: false }).range(from, from + NEWEST - 1));
    found.push(...page);
    if (page.length < NEWEST) return found;
  }
}

/** Every one of these becomes the saved child's. One that has a saved child by now is left alone, so nothing moves twice. No new time on them: the website would call each of them edited today. */
async function giveStories(person: AppPerson, stories: OnlyNamed[], child: { id: string; name: string }): Promise<number> {
  let moved = 0;
  for (const part of inParts(stories.map((story) => story.id))) {
    await leaveOtherFamilies(person, part, child.id);
    moved += (await rows(person.supabase.from("stories").update({ child_id: child.id, child_name: child.name }).eq("user_id", person.user.id).in("id", part).is("child_id", null).select("id"))).length;
  }
  return moved;
}

async function giveNotes({ supabase, user }: AppPerson, isTheirs: (name: string | null) => boolean, child: { id: string; name: string }) {
  const caught = await rows<{ id: string; child_name: string | null }>(supabase.from("daily_captures").select("id, child_name").eq("user_id", user.id).is("child_id", null).order("created_at", { ascending: false }).limit(NEWEST));
  for (const part of inParts(caught.filter((one) => isTheirs(one.child_name)).map((one) => one.id))) await rows(supabase.from("daily_captures").update({ child_id: child.id, child_name: child.name, updated_at: new Date().toISOString() }).eq("user_id", user.id).in("id", part).select("id"));
}

/** POST /api/app/children/same: "Tama R" is the same child as "Tama". { keepId?, keepName?, otherName }. */
export async function joinNames(person: AppPerson, body: Loose | null): Promise<Response> {
  const { keepId, keepName: sentName, otherName } = asRecord(body);
  const other = nameFrom(otherName);
  const keepName = nameFrom(sentName);
  const byId = keepId !== undefined && keepId !== null;
  const { supabase, user } = person;
  if (!other || (!byId && !keepName)) return refuse(400, "invalid", "Which two names are the same child?");
  if (!(await consumeRateLimit({ scope: "app-same-child", key: user.id, limit: 60, windowSeconds: 3_600 }))) return refuse(429, "rate_limited", "That is a lot of changes in an hour. Try again a little later.");

  return oneAtATime(person, async () => {
    const saved = await readProfiles(person);
    const named = (name: string) => saved.filter((child) => sameName(child.name, name));
    let kept: { id: string; name: string } | undefined = byId ? saved.find((child) => child.id === keepId) : named(keepName)[0];
    if (byId && !kept) return notFound("child");
    if (sameName(kept?.name ?? keepName, other)) return refuse(400, "invalid", "Those two names are the same already.");
    if (named(other).length) return refuse(409, "saved_child", "That name is a saved child, so the two stay apart. You can still move one story at a time.");
    if (!byId && named(keepName).length > 1) return whichChild(keepName);

    const onlyNamed = await storiesNamed(person);
    const theirs = (name: string) => onlyNamed.filter((story) => sameName(story.child_name ?? "", name));
    const others = theirs(other);
    // By name, the stories that made the kept child a name in the list become theirs too.
    const own = byId ? [] : theirs(keepName);
    if (!kept) {
      if (!own.length && !others.length) return notFound("child");
      if (saved.length >= CHILDREN_MAX) return refuse(400, "child_limit", `You already have ${CHILDREN_MAX} children saved, which is the most one account can hold.`);
      const age = [...own, ...others].map((story) => asAge(story.age_group)).find(Boolean) ?? null;
      kept = (await row<{ id: string; name: string }>(supabase.from("child_profiles").insert({ user_id: user.id, name: keepName, age_group: age }).select("id, name").single())) ?? undefined;
      if (!kept) throw new Error("the child was not saved");
    }
    const moved = await giveStories(person, others, kept);
    await giveStories(person, own, kept);
    await giveNotes(person, (name) => sameName(name ?? "", other) || (!byId && sameName(name ?? "", keepName)), kept);
    return answer({ child: { id: kept.id, name: kept.name }, moved });
  });
}
