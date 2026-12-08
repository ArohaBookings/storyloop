import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminSupabase } from "@/lib/supabase/admin";
import { consumeRateLimit } from "@/lib/rate-limit";
import { getMembership } from "@/lib/centres";
import { isCentrePlan } from "@/lib/centre-offer";
import { workRoleFacts } from "@/lib/work-role-server";
import { billingCentreLine, LEADER_CARD_DISMISSED_EVENT, LEADER_CARD_OFFERED_EVENT, LEADER_RULE_NO, readLeaderCardRequest, showsLeaderCard } from "@/lib/leader-card";

const NO_STORE = { "Cache-Control": "no-store" };
/**
 * A fresh "no card" answer each time: a response body can be read only once. hide() is for a
 * failure (a read or insert that failed, an unknown role, the rate limit): no card, but NOT a rule
 * "no", so a card already on her screen stays (R3, 9 Dec 2026). ruleNo() is only for one of the
 * card's own rules saying no (lib/leader-card.ts LEADER_RULE_NO, leaderServerAnswer).
 */
const hide = () => NextResponse.json({ show: false }, { headers: NO_STORE });
const ruleNo = () => NextResponse.json(LEADER_RULE_NO, { headers: NO_STORE });

/**
 * "Send this to my leader" (lib/leader-card.ts). After a copy, or when a story
 * from her third on is saved (F5, 3 Dec 2026, LEADER_PUSH_ON; 9 Dec repair), the story page asks
 * whether to show the card; a "show" is kept here (it is offered once
 * ever) and so is "No thanks". Every answer is worked out on the server from
 * her own account, and any failure answers "no card": a card that should not
 * show is worse than one missed.
 *
 * "eligible" (RR-1, 9 Dec 2026): asked while a saved story is still being
 * written, so the card can arrive in the same paint as the story instead of
 * pushing it down a round trip later. The same rule as "check", with the story
 * being written counted, and it RECORDS NOTHING: the once-ever row is written
 * only by "check", sent when the card is really on her screen.
 */
export async function POST(request: NextRequest) {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: "Sign in first." }, { status: 401, headers: NO_STORE });

    const ask = readLeaderCardRequest(await request.json().catch(() => ({})));
    if (!ask) return NextResponse.json({ error: "Not a request this answers." }, { status: 400, headers: NO_STORE });

    const allowed = await consumeRateLimit({ scope: "leader-card", key: user.id, limit: 200, windowSeconds: 24 * 60 * 60 });
    const admin = createAdminSupabase();

    if (ask.action === "dismiss") {
      if (!allowed) return NextResponse.json({ ok: true }, { headers: NO_STORE });
      const { error } = await admin.from("page_events").insert({
        event_type: LEADER_CARD_DISMISSED_EVENT,
        session_id: `app-${user.id}`,
        user_id: user.id,
        path: "/generate",
        metadata: {},
      });
      if (error) {
        console.error("Leader card dismiss failed:", error.message);
        return NextResponse.json({ error: "Could not save that." }, { status: 500, headers: NO_STORE });
      }
      return NextResponse.json({ ok: true }, { headers: NO_STORE });
    }

    if (!allowed) return hide();

    // Billing's quiet centre line (F5, LEADER_PUSH_ON): same people as the card,
    // and the newest story of hers to send. Nothing is recorded.
    if (ask.action === "billing") {
      const [newest, membership, profile, role] = await Promise.all([
        admin.from("stories").select("id").eq("user_id", user.id).order("created_at", { ascending: false }).limit(1).maybeSingle(),
        getMembership(user.id),
        admin.from("profiles").select("plan").eq("id", user.id).maybeSingle(),
        workRoleFacts(user.id).then((facts) => facts.role).catch(() => "unknown" as const),
      ]);
      if (newest.error || profile.error || role === "unknown") return hide();
      const line = billingCentreLine({
        role,
        inCentre: Boolean(membership),
        centrePlan: isCentrePlan(profile.data?.plan),
        newestStoryId: typeof newest.data?.id === "string" ? newest.data.id : null,
      });
      return NextResponse.json(line ? { show: true, href: line.href } : { show: false }, { headers: NO_STORE });
    }

    // "eligible" has no story yet (it is being written): no story lookup, and her count includes it.
    const eligible = ask.action === "eligible";
    const [story, count, membership, profile, role, dismissed, sent, offered] = await Promise.all([
      eligible ? null : admin.from("stories").select("id").eq("id", ask.storyId).eq("user_id", user.id).maybeSingle(),
      admin.from("stories").select("id", { count: "exact", head: true }).eq("user_id", user.id),
      getMembership(user.id),
      admin.from("profiles").select("plan").eq("id", user.id).maybeSingle(),
      workRoleFacts(user.id).then((facts) => facts.role).catch(() => "unknown" as const),
      admin.from("page_events").select("id").eq("user_id", user.id).eq("event_type", LEADER_CARD_DISMISSED_EVENT).limit(1),
      admin.from("story_checks").select("id").eq("user_id", user.id).limit(1),
      admin.from("page_events").select("id", { count: "exact", head: true }).eq("user_id", user.id).eq("event_type", LEADER_CARD_OFFERED_EVENT),
    ]);
    if (story?.error || count.error || profile.error || dismissed.error || sent.error || offered.error || role === "unknown") return hide();

    const show = showsLeaderCard({
      storyIsHers: eligible || Boolean(story?.data),
      stories: (count.count ?? 0) + (eligible ? 1 : 0),
      inCentre: Boolean(membership),
      centrePlan: isCentrePlan(profile.data?.plan),
      role,
      dismissed: (dismissed.data ?? []).length > 0,
      sentBefore: (sent.data ?? []).length > 0,
      offeredBefore: offered.count ?? 0,
      trigger: ask.trigger,
    });
    if (!show) return ruleNo();
    // "eligible" answers here, before anything is written: it never uses up the offer.
    if (eligible) return NextResponse.json({ show: true }, { headers: NO_STORE });
    // Once (lib/leader-card.ts): kept before answering, so no later copy, page or device offers it again.
    const { error: keepError } = await admin.from("page_events").insert({
      event_type: LEADER_CARD_OFFERED_EVENT,
      session_id: `app-${user.id}`,
      user_id: user.id,
      path: null,
      metadata: { story_id: ask.storyId, trigger: ask.trigger },
    });
    if (keepError) {
      console.error("Leader card offer not kept:", keepError.message);
      return hide();
    }
    return NextResponse.json({ show: true }, { headers: NO_STORE });
  } catch (error) {
    console.error("Leader card error:", error instanceof Error ? error.message : "unknown");
    return hide();
  }
}
