import { randomBytes } from "node:crypto";
import { createAdminSupabase } from "@/lib/supabase/admin";
import { sendCentreInviteEmail } from "@/lib/email/centre-invite";
import { cleanInviteeName, teamKitOn } from "@/lib/team-kit";

export const INVITE_DAYS = 14;
/** From one leader in a day: more than twice the largest plan, so a whole team can be invited and sent again. */
export const INVITES_A_DAY = 60;

/**
 * Stops every invitation somebody sent out for a centre that nobody has used
 * yet (30 Dec 2026). For when they leave it, are taken off, or lead it no
 * longer: an invitation asks for no matching address, so one they had sent to a
 * second address of their own was a way back in for 14 days. Called before their
 * place changes, and throws when it could not: pressed again, it all happens.
 */
export async function stopInvitesFrom(centreId: string, userId: string): Promise<void> {
  const { error } = await createAdminSupabase()
    .from("centre_invites")
    .update({ revoked_at: new Date().toISOString() })
    .eq("centre_id", centreId)
    .eq("invited_by", userId)
    .is("accepted_at", null)
    .is("revoked_at", null);
  if (error) throw new Error(`Their invitations were not stopped: ${error.message}`);
}

/**
 * Make a centre invitation and email it. The one way an invitation is made,
 * whether a leader typed the address (app/api/centres/invites) or tapped
 * "Invite Sam" from the story Sam sent them (lib/leader-offer-server.ts).
 *
 * The caller has already checked who may invite and that a seat is free.
 * Any outstanding invitation to the same address for the same centre is
 * replaced rather than stacked. A failed email never loses the invitation: the
 * educator's bell (lib/notifications.ts) finds it by address either way.
 */
export async function createCentreInvite(input: {
  centre: { id: string; name: string };
  email: string;
  role: "admin" | "educator";
  invitedBy: string;
  fromLeaderOffer?: boolean;
  /** The first name the leader typed beside the address (the first-team kit). */
  inviteeName?: unknown;
}): Promise<{ ok: true; invite: { id: string; email: string; role: string; expires_at: string }; token: string; emailSent: boolean } | { ok: false }> {
  const admin = createAdminSupabase();
  await admin
    .from("centre_invites")
    .update({ revoked_at: new Date().toISOString() })
    .eq("centre_id", input.centre.id)
    .eq("email", input.email)
    .is("accepted_at", null)
    .is("revoked_at", null);

  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + INVITE_DAYS * 24 * 60 * 60 * 1000).toISOString();
  const { data: invite, error } = await admin
    .from("centre_invites")
    .insert({
      centre_id: input.centre.id,
      email: input.email,
      role: input.role,
      token,
      invited_by: input.invitedBy,
      expires_at: expiresAt,
      ...(input.fromLeaderOffer ? { from_leader_offer: true } : {}),
    })
    .select("id, email, role, expires_at")
    .single();
  if (error || !invite) {
    console.error("Invite create failed:", error?.message);
    return { ok: false };
  }

  // For the leader's own list only. On its own and never fatal: the invitation is what matters.
  const inviteeName = teamKitOn() ? cleanInviteeName(input.inviteeName) : null;
  if (inviteeName) {
    const { error: nameError } = await admin.from("centre_invites").update({ invitee_name: inviteeName }).eq("id", invite.id);
    if (nameError) console.error("Invited name not kept (the invitation is fine):", nameError.message);
  }

  const { data: inviterProfile } = await admin.from("profiles").select("full_name").eq("id", input.invitedBy).maybeSingle();
  const mail = await sendCentreInviteEmail({
    to: input.email,
    centreName: input.centre.name,
    inviterName: inviterProfile?.full_name ?? null,
    token,
  });
  return { ok: true, invite, token, emailSent: mail.sent };
}
