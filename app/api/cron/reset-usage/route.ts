import { NextResponse } from "next/server";
import { recordJobRun } from "@/lib/job-runs";
import { createAdminSupabase } from "@/lib/supabase/admin";

export async function GET(request: Request) {
  try {
    const auth = request.headers.get("authorization");
    if (auth !== `Bearer ${process.env.CRON_SECRET}`) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const sb = createAdminSupabase();
    const { error } = await sb.rpc("reset_monthly_usage");
    if (error) throw error;
    await recordJobRun("reset-usage", true);
    return NextResponse.json({ success: true, reset_at: new Date().toISOString() });
  } catch (error) {
    console.error("Monthly reset error:", error);
    await recordJobRun("reset-usage", false, "free stories were not started again");
    return NextResponse.json({ error: error instanceof Error ? error.message : "Failed" }, { status: 500 });
  }
}
