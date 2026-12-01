import { NextRequest } from "next/server";
import { createAdminSupabase } from "@/lib/supabase/admin";
import { recordServerEvent } from "@/lib/analytics/server";
import { isEventId, TRACK_OPENS, verifyLink } from "@/lib/email/tracking";
import type { LifecycleEmailType } from "@/lib/email/templates";
import { WELCOME_OPENS_ON } from "@/lib/build-switches";

// A transparent 1x1 GIF.
const PIXEL = Buffer.from("R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7", "base64");

/**
 * The open marker in a tracked email (lib/email/tracking.ts): marketing mail,
 * and since 3 Dec 2026 the welcome email (F2c, WELCOME_OPENS_ON). Apple Mail
 * and others load it on the reader's behalf, so an open is a weak signal; the
 * email brain leans on clicks. Always answers with the image.
 *
 * For a welcome email it also writes welcome_email_opened {first} to
 * page_events, from the server only, after the signature check, keyed to the
 * account (never the address), once per email: only the load that set
 * opened_at writes it, so first is always true. Count these rows with
 * metadata.source = "server". Since 2 Dec 2026 the browser endpoint refuses
 * this name outright (server-only events), and it never kept a "source" key.
 */
export async function GET(request: NextRequest) {
  const eventId = request.nextUrl.searchParams.get("e");
  const signature = request.nextUrl.searchParams.get("s") ?? "";
  if (isEventId(eventId) && verifyLink(eventId, "open", signature)) {
    try {
      const admin = createAdminSupabase();
      const { data: firstRows } = await admin
        .from("email_events")
        .update({ opened_at: new Date().toISOString() })
        .eq("id", eventId)
        .is("opened_at", null)
        .select("email_type, user_id");
      // Only the first load writes a row: a forwarded pixel URL loaded again and
      // again cannot fill page_events (cso review, 2 Dec 2026).
      const row = Array.isArray(firstRows) ? firstRows[0] : null;
      if (WELCOME_OPENS_ON && row && isOpenCounted(row.email_type)) {
        await recordServerEvent(admin, {
          event: "welcome_email_opened",
          userId: typeof row.user_id === "string" ? row.user_id : null,
          path: "/api/email/o",
          metadata: { first: true },
        });
      }
    } catch (error) {
      console.error("Email open not recorded:", error);
    }
  }
  return new Response(PIXEL, {
    headers: { "Content-Type": "image/gif", "Content-Length": String(PIXEL.length), "Cache-Control": "no-store, max-age=0" },
  });
}

/** A welcome-type email (TRACK_OPENS) whose open is written as welcome_email_opened. Marketing opens stay in email_events only. */
function isOpenCounted(type: unknown): boolean {
  return typeof type === "string" && TRACK_OPENS.has(type as LifecycleEmailType);
}
