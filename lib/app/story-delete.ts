import type { AppPerson } from "@/lib/app/guard";
import { NEWEST } from "@/lib/app/children";
import { asRecord, row, rows } from "@/lib/app/reading";
import { nameList, spokenName } from "@/lib/child-names";
import { CHECK_COLUMNS } from "@/lib/story-check-server";
import { checkState, type CheckRow } from "@/lib/story-check";
import { getMonthlyStoryLimit } from "@/lib/story-limits";
import { createAdminSupabase } from "@/lib/supabase/admin";

/**
 * Taking a story away (29 December 2026). The website has no way to, and an
 * educator will look for one. The question says exactly what goes, before it
 * goes, because none of it comes back.
 *
 * With the story the database drops its share with the family, the links sent
 * to a leader with their answers, and the centre's answer. We take its wall
 * card down first, or a printed code would go on showing it, and then the
 * family's replies to it: they were shown nowhere but under the story, so
 * keeping them would be keeping words nobody could see or ask us to remove.
 * What the child said about their own work stays with the child.
 *
 * The question also says the note goes. When it was caught earlier it is a row
 * of its own, on no screen once it is written up, and still read out by the
 * pickup and reliever pages. So it goes first, with what an edit kept of the
 * words. If either cannot, the story is still there to try again.
 */
type Around = { childName: string | null; note: string; momentId: unknown; shared: boolean; replies: string[]; checks: CheckRow[]; centre: { status: string } | null; card: { status: string; expires_at: string } | null };

/** Everything a story would take with it. Null when it is not there, or not theirs. */
async function readAround({ supabase, user }: AppPerson, id: string): Promise<Around | null> {
  const story = await row<{ child_name: string | null; observations: string | null; metadata: unknown }>(supabase.from("stories").select("child_name, observations, metadata").eq("id", id).eq("user_id", user.id).maybeSingle());
  if (!story) return null;
  const admin = createAdminSupabase();
  const [share, replies, checks, centre, card] = await Promise.all([
    row(admin.from("family_shares").select("id").eq("story_id", id).eq("user_id", user.id).maybeSingle()),
    rows<{ id: string }>(admin.from("family_replies").select("id").eq("story_id", id).eq("user_id", user.id).limit(200)),
    rows<CheckRow>(admin.from("story_checks").select(CHECK_COLUMNS).eq("story_id", id).eq("user_id", user.id).order("created_at", { ascending: false }).limit(100)),
    row<{ status: string }>(admin.from("centre_story_reviews").select("status").eq("story_id", id).eq("author_id", user.id).order("updated_at", { ascending: false }).limit(1).maybeSingle()),
    row<{ status: string; expires_at: string }>(supabase.from("wall_cards").select("status, expires_at").eq("source_story_id", id).eq("user_id", user.id).eq("status", "published").order("expires_at", { ascending: false }).limit(1).maybeSingle()),
  ]);
  return { childName: story.child_name, note: (story.observations ?? "").trim(), momentId: asRecord(story.metadata).momentId, shared: Boolean(share), replies: replies.map((reply) => reply.id), checks, centre, card };
}

/** The question before a story goes. */
export async function askBeforeDeleting(person: AppPerson, id: string) {
  const around = await readAround(person, id);
  if (!around) return null;
  const replies = around.replies.length;
  const answered = around.checks.find((check) => check.status === "approved" || check.status === "changes");
  const waiting = around.checks.some((check) => checkState(check) === "open");
  const wallCard = Boolean(around.card && Date.parse(around.card.expires_at) > Date.now());
  const things = [
    replies > 0 ? `${replies} ${replies === 1 ? "reply" : "replies"} from the family` : "",
    answered ? (answered.comment?.trim() ? "your leader's note" : "your leader's answer") : "",
    around.centre ? (around.centre.status === "note" ? "the note from your centre" : "your centre's answer") : "",
  ].filter(Boolean);
  const name = spokenName(around.childName ?? "");
  const also = [
    around.shared ? `${name ? `${name}'s` : "The"} family will not see it any more.` : "",
    things.length ? `${things.length === 1 && replies < 2 ? "This goes" : "These go"} too: ${nameList(things)}.` : "",
    waiting ? "The link you sent your leader stops working." : "",
    wallCard ? "Its wall card stops working, everywhere it is printed." : "",
  ].filter(Boolean);
  return {
    title: "Delete this story?",
    body: [
      "The story goes for good, and so does the note you wrote it from.",
      ...(also.length ? also : ["Nothing else changes."]),
      ...(getMonthlyStoryLimit(person.profile) === null ? [] : ["It does not give you a free story back."]),
    ].join(" "),
    goes: { familyShare: around.shared, familyReplies: replies, leaderLink: waiting || Boolean(answered), leaderNote: Boolean(answered), centreNote: Boolean(around.centre), wallCard },
    buttons: { go: "Delete the story", keep: "Keep it" },
  };
}

/** The caught note a story came from: by the number kept with it, or by its very words for one written on the website. Compared here, so no note is ever in an address. */
export async function noteBehind({ supabase, user }: AppPerson, { note, momentId }: Pick<Around, "note" | "momentId">): Promise<string[]> {
  const caught = await rows<{ id: string; note: string; status: string }>(supabase.from("daily_captures").select("id, note, status").eq("user_id", user.id).order("updated_at", { ascending: false }).limit(NEWEST));
  return caught.filter((one) => one.id === momentId || (one.status === "story_ready" && note && one.note.trim() === note)).map((one) => one.id);
}
async function forgetNote(person: AppPerson, around: Around) {
  const same = await noteBehind(person, around);
  if (same.length) await rows(person.supabase.from("daily_captures").delete().in("id", same).eq("user_id", person.user.id).select("id"));
}

/** What an edit kept of the words. That one was used this month stays: the count is the plan's. */
const forgetEdits = ({ user }: AppPerson, id: string) =>
  rows(createAdminSupabase().from("assistant_edits").update({ instruction: "", before_text: null, after_text: null, change_summary: null, feedback_note: null }).eq("story_id", id).eq("user_id", user.id).select("id"));

/** False when it is not there, or not theirs. Throws, with the story still whole, if its wall card or its note cannot be taken away. */
export async function deleteStory(person: AppPerson, id: string): Promise<boolean> {
  const { supabase, user } = person;
  const around = await readAround(person, id);
  if (!around) return false;
  await rows(supabase.from("wall_cards").update({ status: "revoked", revoked_at: new Date().toISOString() }).eq("source_story_id", id).eq("user_id", user.id).neq("status", "revoked").select("id"));
  await forgetNote(person, around);
  await forgetEdits(person, id);
  const gone = await rows(supabase.from("stories").delete().eq("id", id).eq("user_id", user.id).select("id"));
  if (gone.length && around.replies.length) {
    const { error } = await createAdminSupabase().from("family_replies").delete().in("id", around.replies).eq("user_id", user.id);
    if (error) console.error("App story: the replies to a deleted story were not removed:", error.message);
  }
  return gone.length > 0;
}
