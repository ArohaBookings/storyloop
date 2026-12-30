import { createHash } from "node:crypto";
import { EncryptJWT, jwtDecrypt } from "jose";
import { NextResponse } from "next/server";
import { answer, refuse } from "@/lib/app/answers";
import { appPerson } from "@/lib/app/guard";
import { jsonBody } from "@/lib/app/json-body";
import { isOwner } from "@/lib/app/owner";
import { consumeRateLimit } from "@/lib/rate-limit";
import { createAdminSupabase } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

/**
 * A page of the website, opened from the iPhone app already signed in (29 Dec 2026).
 *
 * Whoever opens the address is signed in as the person who asked, so:
 *   once         Supabase's own link is inside it, and takes one use
 *   two minutes  its own end is inside too, and is checked before Supabase's
 *   one page     the page is inside, from the short list below
 *   one person   who asked is inside, and has to be who it signs in
 *
 * Everything inside is encrypted. Signed and readable would not do: Supabase's
 * link is good for an hour and for any page, to whoever can read it.
 */
const LIFE_SECONDS = 120;
const AUDIENCE = "storyloop-app-web-link";

/** Never /billing or /pricing: the app may not lead to a page that sells. */
const PAGES = "centre|centre-tools|children|dashboard|evidence|generate|group|history|insights|pickup|planning|practice|reliever|roi|room|statement|support|team|today|voices|wall|year";
/** One of those or a page below it, in plain letters: nothing that could be read as another page or another site. */
const ALLOWED = new RegExp(`^/(?:${PAGES})(?:/[\\w-]+)*(?:\\?[\\w=&-]+)?$`);
/** For the owner only: the website's own door from a sign in to its admin, which looks again at who it is. */
const ADMIN = { asked: "/admin", opens: "/api/admin/session" };

function key(): Uint8Array {
  const base = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() || process.env.ADMIN_JWT_SECRET?.trim();
  if (!base) throw new Error("No secret configured for web links.");
  return createHash("sha256").update(`${AUDIENCE}:${base}`).digest();
}

/** POST /api/app/web-link */
export async function makeWebLink(request: Request, { person: who, now }: { person: typeof appPerson; now: () => Date } = { person: appPerson, now: () => new Date() }): Promise<Response> {
  const person = await who();
  if (person instanceof Response) return person;
  const { user } = person;
  const to = (await jsonBody(request))?.to;
  const page = to === ADMIN.asked && isOwner(user) ? ADMIN.opens : typeof to === "string" && ALLOWED.test(to) ? to : null;
  if (!page) return refuse(400, "not_allowed", "That page can't be opened from here.");
  if (!(await consumeRateLimit({ scope: "app-web-link", key: user.id, limit: 30, windowSeconds: 600 }))) {
    return refuse(429, "too_many", "Too many pages in a short time. Wait a minute and try again.");
  }
  try {
    const { data, error } = await createAdminSupabase().auth.admin.generateLink({ type: "magiclink", email: user.email ?? "" });
    if (error) throw error;
    const ends = Math.floor(now().getTime() / 1000) + LIFE_SECONDS;
    const token = await new EncryptJWT({ to: page, link: data.properties.hashed_token })
      .setProtectedHeader({ alg: "dir", enc: "A256GCM" })
      .setSubject(user.id)
      .setAudience(AUDIENCE)
      .setExpirationTime(ends)
      .encrypt(key());
    return answer({ url: `${new URL(request.url).origin}/auth/app?t=${token}`, expiresAt: new Date(ends * 1000).toISOString() });
  } catch (error) {
    console.error("App: a web link was not made:", error instanceof Error ? error.message : "unknown");
    return refuse(500, "failed", "We couldn't open that page. Try again.");
  }
}

/** GET /auth/app: where that address lands. One that will not do goes to sign in with a note, as a spent emailed link does. */
export async function openWebLink(request: Request, { supabase: connect, now }: { supabase: typeof createClient; now: () => Date } = { supabase: createClient, now: () => new Date() }): Promise<Response> {
  const { searchParams, origin } = new URL(request.url);
  const go = (path: string) => NextResponse.redirect(new URL(path, origin), { headers: { "Cache-Control": "private, no-store", "Referrer-Policy": "no-referrer" } });
  const inside = await read(searchParams.get("t"), now());
  if (!inside) return go(`/login?link=expired&redirect=${encodeURIComponent("/dashboard")}`);
  const supabase = await connect();
  const { data, error } = await supabase.auth.verifyOtp({ token_hash: inside.link, type: "magiclink" });
  if (!error && data.user?.id === inside.person) return go(inside.to);
  if (!error) await supabase.auth.signOut({ scope: "local" });
  return go(`/login?link=expired&redirect=${encodeURIComponent(inside.to)}`);
}

async function read(token: string | null, now: Date): Promise<{ person: string; to: string; link: string } | null> {
  try {
    const { payload } = await jwtDecrypt(token ?? "", key(), { audience: AUDIENCE, currentDate: now, requiredClaims: ["exp", "sub", "to", "link"] });
    return { person: String(payload.sub), to: String(payload.to), link: String(payload.link) };
  } catch {
    return null;
  }
}
