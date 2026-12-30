import { answer, notFound, refuse } from "@/lib/app/answers";
import { hasNoName, NEWEST, readChildren, readProfiles, storiesOfChild, withAnOwner } from "@/lib/app/children";
import { foundIn, wordToFind } from "@/lib/app/find";
import type { AppPerson } from "@/lib/app/guard";
import { isOneChild } from "@/lib/app/one-child";
import { howMany, row, rows, rowsAndCount } from "@/lib/app/reading";
import { leaderMarks, leftToCheck, listTitle, pageFrom, readLimit, readPlace, ROW_COLUMNS, sharedStories, SPARE, storyRows, TO_CHECK_COLUMNS, type Match, type ToCheck, type WholeRow } from "@/lib/app/story-rows";
import { fold } from "@/lib/child-names";
import { isStoryId } from "@/lib/following-on-server";
import { knownChildren } from "@/lib/known-children";

/** The Stories tab's lists (29 December 2026): every story, the ones that want something, one child's, or the ones with a word in them. All of them answer alike. */
type SearchedRow = WholeRow & { observations: string | null };
type FoundChild = { id: string | null; name: string; storyCount: number; lastStoryAt: string | null };

const lostPlace = () => refuse(400, "invalid", "Start again from the top of the list.");
const tooShort = () => refuse(400, "invalid", "Type two letters or more.");

const mine = ({ supabase, user }: AppPerson, columns: string) =>
  supabase.from("stories").select(columns, { count: "exact" }).eq("user_id", user.id).order("created_at", { ascending: false }).order("id", { ascending: false });

const answerWith = (stories: Awaited<ReturnType<typeof storyRows>>, more: { nextCursor: string | null; total: number; children?: FoundChild[]; searchedAll: boolean; counts?: Record<string, number> }) =>
  answer({ stories, nextCursor: more.nextCursor, total: more.total, children: more.children ?? [], searchedAll: more.searchedAll, ...(more.counts ? { counts: more.counts } : {}) });

// ---- The lists that are chosen by what a row says about itself. ----

type Marked = ToCheck & Pick<WholeRow, "id" | "child_id" | "child_name" | "created_at">;
const SHOWS = ["check", "leader", "family", "noname"] as const;
type Show = (typeof SHOWS)[number];

/** Which of the newest thousand stories is in which list. */
async function readLists(person: AppPerson): Promise<{ lists: Record<Show, Marked[]>; counts: Record<string, number>; searchedAll: boolean }> {
  const [{ rows: saved, count }, marks, shared] = await Promise.all([
    rowsAndCount<Marked>(mine(person, `id, child_id, child_name, created_at, ${TO_CHECK_COLUMNS}`).limit(NEWEST)), leaderMarks(person), sharedStories(person),
  ]);
  const lists = { check: saved.filter((one) => leftToCheck(one) > 0), leader: saved.filter((one) => marks.get(one.id)), family: saved.filter((one) => shared.has(one.id)), noname: saved.filter(hasNoName) };
  return { lists, counts: { check: lists.check.length, leader: lists.leader.length, family: lists.family.length }, searchedAll: count <= NEWEST };
}

/** The whole rows of one page of stories that have been chosen already. */
async function pageRows(person: AppPerson, page: Array<{ id: string }>): Promise<WholeRow[]> {
  return page.length ? pageFrom(await rows<WholeRow>(mine(person, ROW_COLUMNS).in("id", page.map((one) => one.id))), null, page.length).page : [];
}

async function oneList(person: AppPerson, show: Show, limit: number, cursor: unknown): Promise<Response> {
  const place = readPlace(cursor);
  if (place === "bad") return lostPlace();
  const { lists, counts, searchedAll } = await readLists(person);
  const { page, nextCursor } = pageFrom(lists[show], place, limit);
  return answerWith(await storyRows(person, await pageRows(person, page)), { nextCursor, total: lists[show].length, searchedAll, ...(place ? {} : { counts }) });
}

/** Every story. */
async function every(person: AppPerson, limit: number, cursor: unknown): Promise<Response> {
  const place = readPlace(cursor);
  if (place === "bad") return lostPlace();
  const { supabase, user } = person;
  const query = mine(person, ROW_COLUMNS);
  const [saved, total, first] = await Promise.all([
    rows<WholeRow>((place ? query.lte("created_at", place.at) : query).limit(limit + SPARE)),
    howMany(supabase.from("stories").select("id", { count: "exact", head: true }).eq("user_id", user.id)),
    place ? null : readLists(person),
  ]);
  const { page, nextCursor } = pageFrom(saved, place, limit);
  return answerWith(await storyRows(person, page), { nextCursor, total, searchedAll: true, counts: first?.counts });
}

/** One child's stories: by the saved child, or by a name with no profile. */
async function about(person: AppPerson, child: { id: string | null; name: string }, limit: number, cursor: unknown): Promise<Response> {
  const place = readPlace(cursor);
  if (place === "bad") return lostPlace();
  const everyone = await readChildren(person);
  const theirs = storiesOfChild(everyone, child);
  const { page, nextCursor } = pageFrom(theirs, place, limit);
  return answerWith(await storyRows(person, await pageRows(person, page)), { nextCursor, total: theirs.length, searchedAll: !everyone.partial });
}

export async function listStories(person: AppPerson, asked: URLSearchParams): Promise<Response> {
  const limit = readLimit(asked.get("limit"));
  const childId = asked.get("childId");
  const show = asked.get("show");
  if (show !== null) {
    const known = SHOWS.find((one) => one === show);
    return known && childId === null ? oneList(person, known, limit, asked.get("cursor")) : refuse(400, "invalid", "That is not one of the lists.");
  }
  if (childId === null) return every(person, limit, asked.get("cursor"));
  const child = isStoryId(childId) ? await row<{ id: string; name: string }>(person.supabase.from("child_profiles").select("id, name").eq("id", childId).eq("user_id", person.user.id).maybeSingle()) : null;
  return child ? about(person, child, limit, asked.get("cursor")) : notFound("child");
}

/** Where the word is, in the order a person would look. */
function matchIn(saved: SearchedRow, word: string): Match | null {
  const places: Array<[Match["in"], string | null]> = [["child", saved.child_name], ["title", listTitle(saved)], ["note", saved.observations], ["story", saved.story_text]];
  for (const [place, text] of places) { const found = foundIn(text, word); if (found) return { in: place, text: found }; }
  return null;
}

export async function searchStories(person: AppPerson, body: unknown): Promise<Response> {
  const asked = (body && typeof body === "object" ? body : {}) as { q?: unknown; name?: unknown; limit?: unknown; cursor?: unknown };
  const limit = readLimit(asked.limit);
  const typed = typeof asked.q === "string" ? asked.q.trim() : "";
  const name = typeof asked.name === "string" ? asked.name.trim().slice(0, 80) : "";
  if (!typed && name) return about(person, { id: null, name }, limit, asked.cursor);
  const word = wordToFind(typed);
  if (word.length < 2) return tooShort();
  const place = readPlace(asked.cursor);
  if (place === "bad") return lostPlace();

  const [profiles, { rows: saved, count }] = await Promise.all([readProfiles(person), rowsAndCount<SearchedRow>(mine(person, `${ROW_COLUMNS}, observations`).limit(NEWEST))]);
  const matches = new Map(saved.flatMap((one): Array<[string, Match]> => { const match = matchIn(one, word); return match ? [[one.id, match]] : []; }));
  const { page, nextCursor } = pageFrom(saved.filter((one) => matches.has(one.id)), place, limit);
  const children = knownChildren(profiles, withAnOwner(saved, profiles), isOneChild).filter((child) => fold(child.name).startsWith(word)).map((child) => ({ id: child.childId, name: child.name, storyCount: child.stories, lastStoryAt: child.lastAt }));
  return answerWith(await storyRows(person, page, matches), { nextCursor, total: matches.size, children, searchedAll: count <= NEWEST });
}
