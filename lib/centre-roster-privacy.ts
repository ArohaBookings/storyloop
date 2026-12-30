import { educatorFirstName } from "@/lib/story-check";

export type TickedOffer = { user_id: string | null; offer_claimed_by: string | null; join_consent: boolean | null };

/**
 * Who on a centre's roster the leader first met through a leader check or a
 * statement set: shown as the leader met them, a first name and never an
 * address. Two ways in: the one-tap invitation (centre_invites.from_leader_offer,
 * accepted) and, since 25 Nov 2026, the tick beside Send that adds her when the
 * leader starts the centre (lib/leader-offer-server.ts joinFromLeaderOffer:
 * a story_checks or leader_sets row she ticked, claimed by someone in this centre).
 *
 * addedByTick is the lasting half of the second one: the mark on her membership
 * (centre_members.joined_via). The row she ticked goes when its story or its set
 * does, and without the mark that showed the leader her surname, her address and
 * what she writes (29 Dec 2026).
 */
export function offerJoinedIds(input: {
  memberIds: string[];
  acceptedOfferInvites: { accepted_by: string | null }[];
  tickedOffers: TickedOffer[];
  addedByTick: string[];
}): Set<string> {
  const members = new Set(input.memberIds);
  const ids = new Set<string>();
  for (const row of input.acceptedOfferInvites) if (row.accepted_by) ids.add(row.accepted_by);
  for (const id of input.addedByTick) if (members.has(id)) ids.add(id);
  for (const row of input.tickedOffers) {
    if (row.join_consent === true && row.user_id && row.offer_claimed_by && members.has(row.offer_claimed_by) && row.user_id !== row.offer_claimed_by) ids.add(row.user_id);
  }
  return ids;
}

/** Members added by the tick beside Send only (not the one-tap invitation she accepted herself). */
export function tickJoinedIds(input: {
  memberIds: string[];
  tickedOffers: TickedOffer[];
  addedByTick: string[];
}): Set<string> {
  return offerJoinedIds({ ...input, acceptedOfferInvites: [] });
}

/**
 * First name and no address for anyone met through a check. Someone added by
 * the tick (activityHidden) also shows no activity numbers until she turns
 * sharing on herself: the leader sees only what she sent (R2-4).
 */
export function maskOfferMembers<T extends { user_id: string; full_name: string | null; email: string | null; shares_stories?: boolean | null }>(
  members: T[],
  viaOffer: Set<string>,
  activityHidden: Set<string> = new Set(),
): T[] {
  return members.map((member) => {
    const masked = viaOffer.has(member.user_id) ? { ...member, full_name: educatorFirstName(member.full_name), email: null } : member;
    if (!activityHidden.has(member.user_id) || member.shares_stories === true) return masked;
    return { ...masked, stories_total: null, stories_30d: null, last_story_at: null, activity_hidden: true };
  });
}
