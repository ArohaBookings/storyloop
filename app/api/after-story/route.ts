import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getAccessProfile } from "@/lib/supabase/profiles";
import { loadCare, saveCare } from "@/lib/care-server";
import { whatIsDue } from "@/lib/after-story-server";
import { THANKS_MARKS } from "@/lib/thanks";

export const dynamic = "force-dynamic";

/** GET: what may stand under the story just finished (lib/after-story.ts). POST: one of them was shown, or closed. */
export async function GET() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Sign in" }, { status: 401 });
  const { answer } = await whatIsDue(user.id, await getAccessProfile(user));
  return NextResponse.json(answer, { headers: { "Cache-Control": "private, no-store" } });
}

export async function POST(request: NextRequest) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Sign in" }, { status: 401 });
  const body = await request.json().catch(() => ({}));
  const today = new Date().toISOString().slice(0, 10);
  if (body?.shown === "regular") return NextResponse.json({ ok: await saveCare(user.id, { regular_asked_on: today }) });
  if (body?.closed === "writing_day") return NextResponse.json({ ok: await saveCare(user.id, { writing_waved_at: new Date().toISOString() }) });
  if (body?.shown === "thanks" && (THANKS_MARKS as readonly number[]).includes(body.mark)) {
    const care = await loadCare(user.id);
    // Every smaller mark is behind them too, so none of those is ever said late.
    const said = Object.fromEntries(THANKS_MARKS.filter((mark) => mark <= body.mark).map((mark) => [String(mark), today]));
    return NextResponse.json({ ok: Boolean(care) && (await saveCare(user.id, { thanks: { ...said, ...care!.thanks } })) });
  }
  return NextResponse.json({ error: "Unknown action" }, { status: 400 });
}
