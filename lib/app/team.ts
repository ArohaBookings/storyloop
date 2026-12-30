import { answer, refuse } from "@/lib/app/answers";
import { counted } from "@/lib/app/count";
import { appPerson } from "@/lib/app/guard";
import { asList } from "@/lib/app/reading";
import { happenedAt, titleOf } from "@/lib/app/story-view";
import { countPrivateStories, getTeamContext, loadTeamQueue, type TeamContext } from "@/lib/centre-team-server";
import { childWordsOf } from "@/lib/check-my-story";
import { createAdminSupabase } from "@/lib/supabase/admin";
import { waitingCount } from "@/lib/team-queue";

/**
 * GET /api/app/team (29 Dec 2026): the Team tab. The same stories, by the same
 * rules, as the website's /team page (app/(app)/team/page.tsx): what may be read
 * is decided in lib/centre-team.ts and nowhere here. An answer is given with
 * POST /api/centres/team/reviews.
 *
 * Never the website's sample team: nothing on this tab says that Aroha and Sam are made up, and an answer to one of their
 * stories has nowhere to go. The app has a sample centre of its own, and says so on it.
 * Every quote that is not in the note is named, as on the story's own page: the website lists only those of four words and more.
 */
type Deps = { person: typeof appPerson; now: () => Date };
const LIVE: Deps = { person: appPerson, now: () => new Date() };

const MONTH_MS = 30 * 86_400_000;

export async function getTeam({ person: who, now }: Deps = LIVE): Promise<Response> {
  const person = await who();
  if (person instanceof Response) return person;
  const { user } = person;
  try {
    const ctx = await getTeamContext(user.id);
    const stories = await loadTeamQueue(ctx);
    if (!stories.length) await makeSureItIsEmpty(ctx);
    const saved = await readKept(stories.map((story) => story.id));
    return answer({
      access: ctx.access.kind,
      centre: ctx.centre && { id: ctx.centre.id, name: ctx.centre.name },
      isSample: false,
      waiting: waitingCount(stories),
      stories: stories.map((story) => ({
        ...story, check: { ...story.check, childWords: childWordsOf(story.storyText, wordsBehind(story.note, saved.get(story.id)), { everyQuote: true }) },
        happenedAt: happenedAt(saved.get(story.id)?.observed_at, story.createdAt),
        title: titleOf({ text: story.storyText, storedTitle: saved.get(story.id)?.stored_title, childName: story.childName }),
      })),
      private: { people: ctx.scope?.privateMemberIds.length ?? 0, storiesLast30Days: await countPrivateStories(ctx, new Date(now().getTime() - MONTH_MS).toISOString()) },
      // How many are in the team, and who has been asked, is for its leaders.
      others: ctx.isLeader ? ctx.otherMembers : 0,
      sharing: ctx.scope?.reviewAuthorIds.length ?? 0,
      invitesWaiting: ctx.isLeader ? ctx.pendingInvites : 0,
    });
  } catch (error) {
    console.error("App team could not be read:", error);
    return refuse(500, "failed", "Could not load your team's stories. Try again.");
  }
}

/**
 * The website's functions answer "nothing" when they fail, which is right for a
 * page and wrong for "Nothing waiting. You are up to date." So an empty answer is
 * asked about once more, and a fault is called one.
 */
async function makeSureItIsEmpty(ctx: TeamContext): Promise<void> {
  const admin = createAdminSupabase();
  const members = () => admin.from("centre_members").select("user_id", { count: "exact", head: true }).eq("status", "active");
  if (ctx.access.kind === "none" && (await counted(members().eq("user_id", ctx.viewerId)))) throw new Error("Their team was not read.");
  if (ctx.access.kind !== "team" || !ctx.centre) return;
  const authors = ctx.scope?.reviewAuthorIds ?? [];
  const sharing = await counted(members().eq("centre_id", ctx.centre.id).eq("shares_stories", true).neq("user_id", ctx.viewerId));
  if (sharing && !authors.length) throw new Error("Who shares their stories was not read.");
  if (authors.length) await counted(admin.from("stories").select("id", { count: "exact", head: true }).in("user_id", authors));
}

/** The three things the website's queue does not fetch, what they answered to the writer's question among them. Without them the first line and the child's name still make a title, and the day it was written is the day. */
type Kept = { id: string; stored_title: unknown; observed_at: unknown; answers: unknown };
const wordsBehind = (note: string | null, kept: Kept | undefined) => (note ? [note, ...asList(kept?.answers)].join("\n") : "");
async function readKept(ids: string[]): Promise<Map<string, Kept>> {
  if (!ids.length) return new Map();
  const { data } = await createAdminSupabase().from("stories").select("id, stored_title:metadata->>storyTitle, observed_at:metadata->>observedAt, answers:metadata->clarificationAnswers").in("id", ids);
  return new Map(((data ?? []) as Kept[]).map((row) => [row.id, row]));
}
