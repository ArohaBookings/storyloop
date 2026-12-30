import { NextRequest, NextResponse } from "next/server";
import { appPlatform } from "@/lib/supabase/app-token";
import { createClient } from "@/lib/supabase/server";
import { createAdminSupabase } from "@/lib/supabase/admin";
import { getMembership, getCentre, countActiveMembers, canManageTeam, seatsRemaining } from "@/lib/centres";
import { getPlanByKey } from "@/lib/plans";
import { isCentrePlan } from "@/lib/centre-offer";
import { maskOfferMembers, offerJoinedIds, tickJoinedIds } from "@/lib/centre-roster-privacy";
import { showsOnBoardCard } from "@/lib/work-role";
import { workRoleFacts } from "@/lib/work-role-server";
import { getTeamContext, loadTeamQueue, readTicks } from "@/lib/centre-team-server";
import { waitingCount } from "@/lib/team-queue";
import { createCentreForOwner } from "@/lib/centre-create";
import { joinFromLeaderOffer } from "@/lib/leader-offer-server";
import { CENTRE_START_NO_CHECKOUT } from "@/lib/build-switches";

/**
 * A centre, and who is in it.
 *
 * GET returns the caller's centre with its roster. The roster is ACTIVITY only
 * (counts and recency) and never story text, because a centre plan does not buy
 * the right to read an educator's drafts. Content sharing is per educator and
 * opt in; see lib/centres.ts.
 *
 * Every response is safe for a caller with no centre: `{ centre: null }`, which
 * is what every existing account gets and why this route changes nothing for
 * them.
 */

export async function GET(request: NextRequest) {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const membership = await getMembership(user.id);
    if (!membership) return NextResponse.json({ centre: null, membership: null, members: [], onBoard: await onBoardFor(user.id) });

    const centre = await getCentre(membership.centreId);
    if (!centre) return NextResponse.json({ centre: null, membership: null, members: [] });

    const activeMembers = await countActiveMembers(centre.id);

    // Only leadership sees the roster. An educator sees their own membership
    // and the seat count, which is all they need and all they are owed.
    let members: unknown[] = [];
    if (canManageTeam(membership)) {
      const admin = createAdminSupabase();
      const [{ data }, fromOffer] = await Promise.all([
        admin.rpc("centre_activity", { p_centre_id: centre.id }),
        admin.from("centre_invites").select("accepted_by").eq("centre_id", centre.id).eq("from_leader_offer", true).not("accepted_by", "is", null),
      ]);
      const rows: { user_id: string; full_name: string | null; email: string | null; shares_stories?: boolean | null }[] = Array.isArray(data) ? data : [];
      const memberIds = rows.map((member) => member.user_id);
      // Somebody who joined from a leader check or a statement set (the one-tap
      // invitation, or the tick beside Send) is shown as the leader first met
      // them: a first name, never an address (lib/centre-roster-privacy.ts).
      if (fromOffer.error) throw new Error(`Who took an invitation could not be read: ${fromOffer.error.message}`);
      const ticks = await readTicks(centre.id, memberIds);
      const viaOffer = offerJoinedIds({ memberIds, acceptedOfferInvites: (fromOffer.data ?? []) as { accepted_by: string | null }[], ...ticks });
      members = maskOfferMembers(rows, viaOffer, tickJoinedIds({ memberIds, ...ticks }));
    }

    return NextResponse.json({
      centre: {
        id: centre.id,
        name: centre.name,
        plan: centre.plan,
        seatLimit: centre.seatLimit,
        seatsUsed: activeMembers,
        seatsRemaining: seatsRemaining(centre.seatLimit, activeMembers),
      },
      membership: {
        role: membership.role,
        sharesStories: membership.sharesStories,
      },
      members,
      team: canManageTeam(membership) ? await teamSummary(user.id) : null,
      // The last of a leader's first steps on the iPhone app's team page. The website asks for it from the January release on.
      ...(appPlatform(request.headers) === "ios" && canManageTeam(membership) ? { storyChecked: await anyStoryChecked(centre.id, user.id) } : {}),
    });
  } catch (error) {
    console.error("Centre fetch error:", error);
    return NextResponse.json({ error: "Could not load centre" }, { status: 500 });
  }
}

/**
 * Has a leader here answered one story yet (the last of the first steps
 * on the app's team page)? Either way of checking counts: Team stories, or
 * the private link an educator in this team sent. A yes or no, never a story.
 */
async function anyStoryChecked(centreId: string, leaderId: string): Promise<boolean> {
  const admin = createAdminSupabase();
  const { data: reviewed } = await admin.from("centre_story_reviews").select("id").eq("centre_id", centreId).limit(1);
  if (reviewed?.length) return true;
  const { data: team } = await admin.from("centre_members").select("user_id, joined_at").eq("centre_id", centreId).eq("status", "active").neq("user_id", leaderId);
  if (!team?.length) return false;
  // Only answers since they joined: a check from before is between that educator and whoever they asked.
  const joined = new Map(team.map((member) => [member.user_id as string, Date.parse(String(member.joined_at ?? ""))]));
  const { data: checks } = await admin.from("story_checks").select("user_id, decided_at").in("user_id", [...joined.keys()]).in("status", ["approved", "changes"]).order("decided_at", { ascending: false }).limit(50);
  return (checks ?? []).some((check) => Date.parse(String(check.decided_at)) >= (joined.get(check.user_id as string) ?? Infinity));
}

/**
 * Team stories at a glance for a leader (18 Nov 2026): how many shared stories
 * wait for her, how many educators share and how many keep their stories
 * private (a count, never a story), and whether the sample team is offered or
 * open. Null on any failure: the page then shows what it showed before.
 */
async function teamSummary(userId: string) {
  try {
    const ctx = await getTeamContext(userId);
    if (!ctx.isLeader) return null;
    const items = ctx.access.kind === "team" ? await loadTeamQueue(ctx) : [];
    return {
      open: ctx.access.kind === "team",
      sharing: ctx.scope?.reviewAuthorIds.length ?? 0,
      private: ctx.scope?.privateMemberIds.length ?? 0,
      waiting: waitingCount(items),
      otherMembers: ctx.otherMembers,
      sample: ctx.sample,
    };
  } catch {
    return null;
  }
}

/**
 * "Get your centre on board" (13 Nov 2026), for an educator in no centre, not
 * on a centre plan, and not a leader or owner (lib/work-role.ts): where their newest saved story is, so the card's one
 * button opens its "Send this story to your leader" panel. Null for anyone
 * the card is not for.
 */
async function onBoardFor(userId: string): Promise<{ newestStoryId: string | null } | null> {
  try {
    const admin = createAdminSupabase();
    const [{ data: profile }, { data: newest }] = await Promise.all([
      admin.from("profiles").select("plan").eq("id", userId).maybeSingle(),
      admin.from("stories").select("id").eq("user_id", userId).order("created_at", { ascending: false }).limit(1).maybeSingle(),
    ]);
    // A leader or owner is shown her own centre's set-up, never "show your leader".
    const { role } = await workRoleFacts(userId);
    if (!showsOnBoardCard({ role, inCentre: false, centrePlan: isCentrePlan(profile?.plan) })) return null;
    return { newestStoryId: (newest?.id as string | undefined) ?? null };
  } catch {
    return null;
  }
}

/** Create a centre. The caller becomes its owner. */
export async function POST(request: NextRequest) {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    // One centre per educator, enforced in the database too. Checking here as
    // well turns a constraint violation into a sentence a person can read.
    const existing = await getMembership(user.id);
    if (existing) return NextResponse.json({ error: "You are already part of a centre." }, { status: 409 });

    const body = await request.json().catch(() => ({}));
    const name = typeof body.name === "string" ? body.name.trim().slice(0, 120) : "";
    if (name.length < 2) return NextResponse.json({ error: "Give the centre a name." }, { status: 400 });

    const made = await createCentreForOwner(user.id, name);
    if (!made.ok) return NextResponse.json({ error: "Could not create the centre." }, { status: 500 });
    const { centre, planKey } = made;
    // An educator who ticked "add me to the team" on the leader's page joins now (25 Nov 2026).
    if (CENTRE_START_NO_CHECKOUT) await joinFromLeaderOffer(user.id, centre.id);

    // Seats follow the owner's plan as it is now (lib/centres.ts liveSeatLimit),
    // so the answer here is read back rather than taken from the row just written.
    const live = await getCentre(centre.id);
    const liveSeats = live?.seatLimit ?? 1;
    return NextResponse.json({
      centre: {
        id: centre.id,
        name: centre.name,
        plan: live?.plan ?? null,
        seatLimit: liveSeats,
        seatsUsed: 1,
        seatsRemaining: seatsRemaining(liveSeats, 1),
        planLabel: getPlanByKey(planKey).name,
      },
    });
  } catch (error) {
    console.error("Centre create error:", error);
    return NextResponse.json({ error: "Could not create the centre." }, { status: 500 });
  }
}
