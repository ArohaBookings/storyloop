import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminSupabase } from "@/lib/supabase/admin";
import { stopInvitesFrom } from "@/lib/centre-invites";
import { canRemoveMember, getMembership } from "@/lib/centres";

/**
 * A leader takes a person off the team (23 December 2026). Until now the only
 * way out was the person's own "Leave this team", so somebody who left the
 * centre kept a seat and the centre's plan. Exactly what leaving does: their
 * place goes; their account, their stories and their children stay theirs, and
 * the leader stops seeing anything of theirs at once.
 */
export async function DELETE(request: NextRequest) {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
    const body = await request.json().catch(() => ({}));
    const targetId = typeof body.userId === "string" && /^[0-9a-f-]{36}$/i.test(body.userId) ? body.userId : "";
    const [viewer, target] = await Promise.all([getMembership(user.id), targetId ? getMembership(targetId) : null]);
    const verdict = canRemoveMember(viewer, target);
    if (!verdict.ok) return NextResponse.json({ error: verdict.error }, { status: verdict.status });
    await stopInvitesFrom(viewer!.centreId, targetId);
    // Named by centre and role again, so a change made a moment ago can never remove the wrong place.
    const { data, error } = await createAdminSupabase()
      .from("centre_members")
      .delete()
      .eq("centre_id", viewer!.centreId)
      .eq("user_id", targetId)
      .eq("role", target!.role)
      .neq("role", "owner")
      .select("user_id");
    if (error) throw error;
    if (!data?.length) return NextResponse.json({ error: "They are not in your team any more." }, { status: 409 });
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Take off the team failed:", error);
    return NextResponse.json({ error: "That did not work. Try again." }, { status: 500 });
  }
}
