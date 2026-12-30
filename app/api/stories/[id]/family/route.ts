import { NextRequest, NextResponse } from "next/server";
import { appPerson } from "@/lib/app/guard";
import { whoseStory } from "@/lib/app/whose";
import { appPlatform } from "@/lib/supabase/app-token";
import { createClient } from "@/lib/supabase/server";
import { consumeRateLimit } from "@/lib/rate-limit";
import { familyStateForStory, markFamilyRepliesSeen, shareStoryWithFamily, unshareStory } from "@/lib/family-link-server";
import { tellCentreByLink } from "@/lib/family-tell-centre-server";
import { TELL_CENTRE_ON } from "@/lib/family-tell-centre";

/**
 * The family state, with the Tell your centre switch on each link
 * (lib/family-tell-centre.ts). Held off: the state exactly as before, nothing read.
 */
async function withTellCentre<T extends { child: { id: string } | null }>(userId: string, state: T) {
  if (!TELL_CENTRE_ON) return state;
  return { ...state, tellCentre: state.child ? await tellCentreByLink(userId, state.child.id) : {} };
}

export const maxDuration = 60;

type RouteContext = { params: Promise<{ id: string }> };

async function signedIn() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  return user;
}

/** Whether this story is shared with its child's family, the family's links, and what they wrote back. */
export async function GET(request: NextRequest, context: RouteContext) {
  try {
    const user = await signedIn();
    if (!user) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
    const { id } = await context.params;
    // In the app a story from before the child was saved is still theirs, so their family's links are here (lib/app/whose.ts).
    if (appPlatform(request.headers) === "ios") {
      const person = await appPerson();
      if (person instanceof Response) return person;
      await whoseStory(person, id, { save: false });
    }
    const state = await familyStateForStory(user.id, id);
    if (!state) return NextResponse.json({ error: "Story not found." }, { status: 404 });
    return NextResponse.json(await withTellCentre(user.id, state));
  } catch (error) {
    console.error("Family state error:", error);
    return NextResponse.json({ error: "Could not load that." }, { status: 500 });
  }
}

/**
 * Share this story with its child's family (the educator's own decision, one
 * story at a time), or mark the family's replies as read. Sharing prepares a
 * translation for each language the family's links ask for, on plans that
 * include translation; a translation that fails its checks is simply not shown.
 */
export async function POST(request: NextRequest, context: RouteContext) {
  try {
    const user = await signedIn();
    if (!user) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
    const { id } = await context.params;
    const body = await request.json().catch(() => ({}));

    if (body?.action === "seen") {
      await markFamilyRepliesSeen(user.id, id);
      return NextResponse.json({ ok: true });
    }

    const allowed = await consumeRateLimit({ scope: "family-share", key: user.id, limit: 120, windowSeconds: 24 * 60 * 60 });
    if (!allowed) return NextResponse.json({ error: "That is a lot of sharing for one day. Try again tomorrow." }, { status: 429 });

    let childId = typeof body?.childId === "string" ? body.childId : undefined;
    if (appPlatform(request.headers) === "ios") {
      const person = await appPerson();
      if (person instanceof Response) return person;
      const now = await familyStateForStory(user.id, id);
      if (!now) return NextResponse.json({ error: "Story not found." }, { status: 404 });
      // The whole name or nobody: never another child's family. One that is shared already is only made new again, for whoever
      // reads it now: that moves nobody, and without it their translation would be gone after a change.
      childId = (await whoseStory(person, id, { picked: childId, save: true, own: body?.own === true })) ?? (now.shared ? now.child?.id : undefined);
      if (!childId) return NextResponse.json({ error: "Which child is this story about?", needsChild: true }, { status: 400 });
    }
    const result = await shareStoryWithFamily(user.id, id, childId);
    if (!result) return NextResponse.json({ error: "Story not found." }, { status: 404 });
    if ("needsChild" in result) {
      return NextResponse.json({ error: "Add this child under Children first, or put their first name on the story, then share it.", needsChild: true }, { status: 400 });
    }
    if ("failed" in result) return NextResponse.json({ error: "Could not share that. Try again." }, { status: 500 });
    const state = await familyStateForStory(user.id, id);
    return NextResponse.json({ ...(state ? await withTellCentre(user.id, state) : state), translated: result.translated });
  } catch (error) {
    console.error("Family share error:", error);
    return NextResponse.json({ error: "Could not share that. Try again." }, { status: 500 });
  }
}

/** Stop sharing this story. It disappears from every family link straight away. */
export async function DELETE(_request: NextRequest, context: RouteContext) {
  try {
    const user = await signedIn();
    if (!user) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
    const { id } = await context.params;
    if (!(await unshareStory(user.id, id))) return NextResponse.json({ error: "Could not stop sharing. Try again." }, { status: 500 });
    const state = await familyStateForStory(user.id, id);
    if (!state) return NextResponse.json({ error: "Story not found." }, { status: 404 });
    return NextResponse.json(await withTellCentre(user.id, state));
  } catch (error) {
    console.error("Family unshare error:", error);
    return NextResponse.json({ error: "Could not stop sharing. Try again." }, { status: 500 });
  }
}
