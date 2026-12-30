import { NextResponse } from "next/server";
import { recordJobRun } from "@/lib/job-runs";

import { runLifecycleAutomation } from "@/lib/email/automation";
import { settleAllFoundingDiscounts } from "@/lib/centre-offer";
import { createStripe } from "@/lib/stripe-client";
import { sendLeaderReminders } from "@/lib/email/leader-check";
import { purgeExpiredSets } from "@/lib/leader-sets-server";
import { endLapsedAppStorePlans } from "@/lib/app-store-plan-writer";
import { createAdminSupabase } from "@/lib/supabase/admin";

// The run now also asks Resend about recent emails (lib/email/delivery-sync.ts, about 10s).
export const maxDuration = 60;

export async function GET(request: Request) {
  try {
    const auth = request.headers.get("authorization");
    if (auth !== `Bearer ${process.env.CRON_SECRET}`) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    // The leader path (25 Nov 2026): the one reminder to a leader who has not
    // opened, then wiping whole-room sets 7 days after their links ended. Each
    // in its own try, and BEFORE the lifecycle run, so a throw there can never
    // skip the wipe the privacy page promises (R2-3).
    let leader: { reminded: number; forgotten: number; purged: number } | { error: string } = { reminded: 0, forgotten: 0, purged: 0 };
    try {
      const reminders = await sendLeaderReminders();
      leader = { reminded: reminders.reminded, forgotten: reminders.forgotten, purged: 0 };
    } catch (error) {
      leader = { error: error instanceof Error ? error.message : "leader reminders failed" };
    }
    try {
      const purged = await purgeExpiredSets();
      if (!("error" in leader)) leader.purged = purged;
    } catch (error) {
      console.error("Leader set purge failed:", error);
    }

    // An App Store plan whose end Apple never managed to tell us (29 Dec 2026).
    // Before the emails, which read who is paying.
    let appStoreEnded: number | string = 0;
    try {
      appStoreEnded = await endLapsedAppStorePlans(createAdminSupabase(), () => createStripe(), new Date());
    } catch (error) {
      appStoreEnded = error instanceof Error ? error.message : "App Store plans were not looked at";
      console.error("App Store plans past their end:", error);
    }

    const result = await runLifecycleAutomation();

    // Backstop for the invoice.paid webhook: a founding centre's discount comes
    // off after exactly three paid months even if that webhook was missed.
    // Separate from the emails, and never allowed to fail them.
    let founding: Awaited<ReturnType<typeof settleAllFoundingDiscounts>> | { error: string } | null = null;
    if (process.env.STRIPE_SECRET_KEY) {
      try {
        founding = await settleAllFoundingDiscounts(createStripe());
      } catch (error) {
        founding = { error: error instanceof Error ? error.message : "founding settle failed" };
      }
    }

    const ranAt = new Date().toISOString();
    // One line per run, so a quiet day (nothing worth sending, or every send
    // held by the frequency cap) can be told apart from a run that never
    // happened (P15, Nov 2026). Counts by outcome only: no address, no name.
    console.log(`[email-cron] ran ${ranAt} ${JSON.stringify({ summary: result.summary, errors: result.errors.length, founding: founding && "error" in founding ? "error" : founding ? founding.checked : null, leader, appStoreEnded })}`);

    await recordJobRun("email-automation", true);
    return NextResponse.json({ ...result, founding, leader, appStoreEnded, ran_at: ranAt });
  } catch (error) {
    console.error("Email automation error:", error);
    await recordJobRun("email-automation", false, "it stopped part way");
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Email automation failed" },
      { status: 500 }
    );
  }
}
