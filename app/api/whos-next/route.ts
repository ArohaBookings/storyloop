import { type NextRequest, NextResponse } from "next/server";
import { isOneChild } from "@/lib/app/one-child";
import { appPlatform } from "@/lib/supabase/app-token";
import { createClient } from "@/lib/supabase/server";
import { knownChildren } from "@/lib/known-children";

/**
 * The children this educator already has, with the date of each one's last
 * story (22 December 2026): saved profiles, and the names in their own stories.
 * It feeds two things on the writer: the name reader looks for these first
 * (lib/whole-room.ts), and "Who's next?" offers the ones who have waited
 * longest (lib/whos-next.ts). Names and dates only: never a note, never a story.
 */
export async function GET(request: NextRequest) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Sign in to see your children" }, { status: 401 });
  const [profiles, stories] = await Promise.all([
    supabase.from("child_profiles").select("id, name, age_group, created_at").eq("user_id", user.id).order("name").limit(200),
    supabase.from("stories").select("child_id, child_name, created_at").eq("user_id", user.id).order("created_at", { ascending: false }).limit(1000),
  ]);
  if (profiles.error || stories.error) return NextResponse.json({ error: "Could not load your children" }, { status: 500 });
  return NextResponse.json({ children: knownChildren(profiles.data ?? [], stories.data ?? [], appPlatform(request.headers) === "ios" ? isOneChild : undefined) });
}
