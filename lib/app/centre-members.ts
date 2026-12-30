import { answer, refuse } from "@/lib/app/answers";
import type { AppPerson } from "@/lib/app/guard";
import { row, type Loose } from "@/lib/app/reading";
import { stopInvitesFrom } from "@/lib/centre-invites";
import { isStoryId } from "@/lib/following-on-server";
import { createAdminSupabase } from "@/lib/supabase/admin";

/**
 * Who helps to lead a team (29 December 2026). The website can take somebody
 * off a team and cannot make them a leader. The person who set up the centre
 * decides, for whoever is in it now. A leader reads the stories their
 * educators share, so this is never another leader's to give.
 */
const ROLES = ["admin", "educator"];

/** PATCH /api/app/centre/members: { userId, role }. */
export async function changeRole({ user }: AppPerson, body: Loose | null): Promise<Response> {
  const { userId, role } = body ?? {};
  if (!isStoryId(userId) || typeof role !== "string" || !ROLES.includes(role)) return refuse(400, "invalid", "That did not send properly. Try again.");
  const admin = createAdminSupabase();
  const owner = await row<{ centre_id: string; role: string }>(admin.from("centre_members").select("centre_id, role").eq("user_id", user.id).eq("status", "active").maybeSingle());
  if (owner?.role !== "owner") return refuse(403, "owner_only", "Only the person who set up the centre can change this.");
  if (userId === user.id) return refuse(400, "invalid", "You set up the centre, so your own place in it stays as it is.");
  // Whoever leads no longer has no invitations out either.
  if (role === "educator") await stopInvitesFrom(owner.centre_id, userId);
  // Named by centre, and never the owner's place, so a change made a moment ago cannot reach anybody else.
  const changed = await row<{ user_id: string }>(admin.from("centre_members").update({ role }).eq("centre_id", owner.centre_id).eq("user_id", userId).eq("status", "active").neq("role", "owner").select("user_id").maybeSingle());
  return changed ? answer({ userId, role }) : refuse(404, "not_in_team", "They are not in your team.");
}
