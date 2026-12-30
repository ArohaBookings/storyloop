import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminSupabase } from "@/lib/supabase/admin";
import { recordServerEvent } from "@/lib/analytics/server";
import { saveCare } from "@/lib/care-server";
import { cleanHour, cleanZone, isWritingDay } from "@/lib/writing-day";

const PLACES = new Set(["story", "dashboard"]);

/**
 * Only the iPhone app asks here for now: the phone does the reminding. The email on that
 * morning comes with the January website, so no yes to it is kept before there is one.
 */
/** Choose or change the writing day (POST), or stop it (DELETE). Their own account only. */
export async function POST(request: NextRequest) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const body = await request.json().catch(() => ({}));
  const zone = cleanZone(body.zone);
  if (!isWritingDay(body.day) || !zone) return NextResponse.json({ error: "Pick a day." }, { status: 400 });
  const ok = await saveCare(user.id, {
    writing_day: body.day, writing_hour: cleanHour(body.hour), writing_zone: zone, writing_email: false,
    writing_set_at: new Date().toISOString(), writing_unanswered: 0, writing_rested_at: null, writing_waved_at: null,
  });
  if (!ok) return NextResponse.json({ error: "That didn't save. Try again." }, { status: 500 });
  await recordServerEvent(createAdminSupabase(), { event: "writing_day_set", userId: user.id, path: "/dashboard", metadata: { day: body.day, from: PLACES.has(body.from) ? body.from : "dashboard" } });
  return NextResponse.json({ ok: true });
}

export async function DELETE() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  if (!(await saveCare(user.id, { writing_day: null, writing_email: false }))) return NextResponse.json({ error: "That didn't save. Try again." }, { status: 500 });
  await recordServerEvent(createAdminSupabase(), { event: "writing_day_off", userId: user.id, path: "/dashboard", metadata: { from: "app" } });
  return NextResponse.json({ ok: true });
}
