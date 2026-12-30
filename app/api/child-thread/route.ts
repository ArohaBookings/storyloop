import { NextRequest, NextResponse } from "next/server";
import { CHILD_THREAD_ON } from "@/lib/build-switches";
import { isStoryId, readLastTime, readLoop } from "@/lib/following-on-server";
import { createClient } from "@/lib/supabase/server";

/**
 * What a child was doing last time ({ childId, name }), or the loop a story
 * closes ({ loop: storyId }), from this educator's own stories (23 December
 * 2026). A POST so a child's name is never in an address or a server log.
 * Reads only. No model is asked.
 */
export async function POST(request: NextRequest) {
  if (!CHILD_THREAD_ON) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Sign in to see your stories" }, { status: 401 });
  const body = (await request.json().catch(() => null)) as { childId?: unknown; name?: unknown; loop?: unknown } | null;
  try {
    if (isStoryId(body?.loop)) return NextResponse.json(await readLoop(supabase, user.id, body.loop));
    const child = { id: isStoryId(body?.childId) ? body.childId : null, name: typeof body?.name === "string" ? body.name.trim().slice(0, 80) : "" };
    if (!child.id && !child.name) return NextResponse.json({ error: "Which child?" }, { status: 400 });
    return NextResponse.json({ last: await readLastTime(supabase, user.id, child) });
  } catch (error) {
    console.error("Last time could not be read:", error instanceof Error ? error.message : "unknown");
    return NextResponse.json({ error: "Could not read your stories" }, { status: 500 });
  }
}
