import type { createClient } from "@/lib/supabase/server";
import { appPlatform, appToken } from "@/lib/supabase/app-token";

/**
 * Who sent an event to /api/track, and on what. Shared by a browser and the
 * iPhone app (29 Dec 2026). For counting only, never for access.
 */

/** The app is a phone or a tablet whatever its User-Agent says; anything else is what it calls itself. */
export function eventDevice(headers: Pick<Headers, "get">): "mobile" | "tablet" | "desktop" | "unknown" {
  const device = deviceFrom(headers.get("user-agent"));
  return appPlatform(headers) && device !== "tablet" ? "mobile" : device;
}

function deviceFrom(userAgent: string | null) {
  if (!userAgent) return "unknown";
  if (/iPad|Tablet/i.test(userAgent)) return "tablet";
  if (/Mobi|Android|iPhone/i.test(userAgent)) return "mobile";
  return "desktop";
}

/**
 * The account, or null. A browser's own session cookie is read with no network
 * call. The app's token arrives in a header, which anybody can write, so Supabase
 * is asked whose it is.
 */
export async function eventPerson(supabase: Awaited<ReturnType<typeof createClient>>, headers: Pick<Headers, "get">): Promise<string | null> {
  if (appToken(headers)) return (await supabase.auth.getUser()).data.user?.id ?? null;
  return (await supabase.auth.getSession()).data.session?.user?.id ?? null;
}
