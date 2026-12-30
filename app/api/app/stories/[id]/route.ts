import type { NextRequest } from "next/server";
import { answer, notFound } from "@/lib/app/answers";
import { run } from "@/lib/app/run";
import { askBeforeDeleting, deleteStory } from "@/lib/app/story-delete";
import { readStoryPage } from "@/lib/app/story-page";
import { isStoryId } from "@/lib/following-on-server";
import { createAdminSupabase } from "@/lib/supabase/admin";

type Context = { params: Promise<{ id: string }> };

/** One story, everything on its screen. With ?deleting=1, only the question to ask before it is deleted. */
export async function GET(request: NextRequest, context: Context) {
  return run("story", async (person) => {
    const { id } = await context.params;
    if (!isStoryId(id)) return notFound("story");
    if (request.nextUrl.searchParams.get("deleting") === "1") {
      const question = await askBeforeDeleting(person, id);
      return question ? answer(question) : notFound("story");
    }
    const page = await readStoryPage(person, id);
    if (!page) return notFound("story");
    // Their centre's answer has now been on the screen. This one story only: the website's list marks them all.
    if (page.centreReview && !page.centreReview.seen) {
      const { error } = await createAdminSupabase().from("centre_story_reviews").update({ author_seen_at: new Date().toISOString() }).eq("story_id", id).eq("author_id", person.user.id).is("author_seen_at", null);
      if (error) console.error("App story: the centre's answer was not marked as read:", error.message);
    }
    return answer(page);
  });
}

/** Deletes the person's own story for good. Ask first with ?deleting=1: the words there say what goes with it. */
export async function DELETE(_request: NextRequest, context: Context) {
  return run("story delete", async (person) => {
    const { id } = await context.params;
    return isStoryId(id) && (await deleteStory(person, id)) ? answer({ ok: true }) : notFound("story");
  });
}
