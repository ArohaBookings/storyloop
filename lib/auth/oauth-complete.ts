import type { UserIdentity } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminSupabase } from "@/lib/supabase/admin";
import { getOrCreateProfile } from "@/lib/supabase/profiles";
import { getOrCreateReferralCode, recordReferralSignup } from "@/lib/referrals";
import { incrementAccessCodeRedemption, resolveAccessCode } from "@/lib/access-codes";
import { mergeStoryPreferences } from "@/lib/story-options";
import { sendLifecycleEmail } from "@/lib/email/send";
import { SIGNUP_EMAIL_LINK_ON } from "@/lib/auth/signup-link";
import { cleanName } from "@/lib/app/person-name";
import { hasHiddenEmail, vouchesForAddress } from "@/lib/auth/apple-identity";
import { settleAddress } from "@/lib/auth/settle-address";
import { appToken } from "@/lib/supabase/app-token";

/**
 * Finishes a "Continue with Google" sign-in (20 Oct 2026), and since 29 Dec 2026
 * "Continue with Apple" in the iPhone app.
 *
 * An email signup gets its profile, referral credit, access code, source and
 * welcome email in /api/auth/signup. A Google signup arrives through the OAuth
 * callback instead, so the browser calls this once it has a session, passing
 * what it remembered from before the redirect (the plan, a referral or access
 * code, where the visit came from).
 *
 * Three cases:
 * - New: the account has only a Google identity and has not been through
 *   here before (app_metadata.storyloop_onboarded_at). Set it up like an
 *   email signup. Only if it came from the sign-in page, ask first
 *   (needsConfirm): someone who meant to open an account under another email
 *   should not be dropped into an empty one without a word.
 * - Linked: an account that signed up with email and password, which
 *   Supabase has just joined to this Google login because the emails match.
 *   Nothing is set up again; the page says Google is now connected.
 * - Returning: anyone else. Nothing is stamped or sent.
 *
 * "Has an email identity" rather than "created in the last half hour": an
 * educator who signed up by email ten minutes ago and then tapped Google must
 * not get a second welcome or have their signup source overwritten.
 *
 * The iPhone app says which button was pressed (`provider`), sends the name Apple
 * gives once (`name`), and gets two answers more: `provider`, and `hiddenEmail`,
 * for an address Apple made up. A hidden address is always asked about first
 * (needsConfirm): nobody can tell from it whether they have an account already.
 * The website sends neither, and its answers are what they were.
 */
const LINKED_WINDOW_MS = 15 * 60 * 1000;
const LINK_SIGNUP_WINDOW_MS = 24 * 60 * 60 * 1000;
/** Since when it is settled whose an account is (lib/auth/settle-address.ts). Google joined before that: nothing changes for them. */
const SETTLED_SINCE = Date.parse("2026-12-29T00:00:00Z");

const usedAt = (identity: UserIdentity) => Math.max(...[identity.last_sign_in_at, identity.created_at].map((at) => Date.parse(at ?? "") || 0));
const lastUsed = (list: UserIdentity[]): UserIdentity | undefined => [...list].sort((a, b) => usedAt(b) - usedAt(a))[0];

const str = (value: unknown, max = 120) => (typeof value === "string" && value.trim() ? value.trim().slice(0, max) : null);

export async function completeOAuth(request: Request, { supabase: connect }: { supabase: typeof createClient } = { supabase: createClient }) {
  const supabase = await connect();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });

  let body: Record<string, unknown> = {};
  try {
    const parsed = await request.json();
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) body = parsed as Record<string, unknown>;
  } catch {
    /* an empty body still signs them in */
  }

  const identities = user.identities ?? [];
  const hasEmailIdentity = identities.some((identity) => identity.provider === "email");
  const pressed = body.provider === "google" || body.provider === "apple" ? body.provider : null;
  const ofThisKind = identities.filter((identity) => identity.provider === (pressed ?? "google"));
  // The one joined last. Supabase keeps no record of which was used: it writes the old time back at every later sign in.
  const social = lastUsed(ofThisKind) ?? lastUsed(identities.filter((identity) => identity.provider === "google" || identity.provider === "apple"));
  const hiddenEmail = hasHiddenEmail(user);
  const forApp = pressed ? { provider: pressed, hiddenEmail } : {};
  const alreadyOnboarded = Boolean(user.app_metadata?.storyloop_onboarded_at);
  // An account made by "Email me a link" (/api/auth/signup-link): only an
  // email identity, marked at creation, made in the last day and not yet set up.
  // signup_via is user_metadata, which an account can write itself, so it only
  // counts while the link signup is switched on, and never for a password
  // signup (/api/auth/signup stamps storyloop_onboarded_at in app_metadata).
  const createdAt = Date.parse(user.created_at ?? "");
  const viaLink =
    SIGNUP_EMAIL_LINK_ON &&
    !social &&
    user.user_metadata?.signup_via === "link" &&
    Number.isFinite(createdAt) &&
    Date.now() - createdAt < LINK_SIGNUP_WINDOW_MS;
  const isNew = !alreadyOnboarded && ((!hasEmailIdentity && Boolean(social)) || viaLink);
  const method = viaLink ? "link" : social?.provider ?? "google";
  const email = user.email ?? "";

  if (!isNew) {
    const linkedAt = social?.created_at ? Date.parse(social.created_at) : NaN;
    const linked = hasEmailIdentity && Number.isFinite(linkedAt) && Date.now() - linkedAt < LINKED_WINDOW_MS;
    // Somebody made this account by email, which asks for no proof, and now its address is proved (lib/auth/settle-address.ts).
    // Not only in the first quarter of an hour: what could not be done then is finished the next time they come back.
    // By the sign in that has this address, wherever it is listed: a stranger can join one of their own, before or after it.
    const proof = ofThisKind.find((identity) => vouchesForAddress(identity, user.email));
    const provedAt = Date.parse(proof?.created_at ?? "");
    const emailSince = Date.parse(identities.find((identity) => identity.provider === "email")?.created_at ?? "");
    const joinedToIt = emailSince < provedAt && provedAt >= SETTLED_SINCE;
    const settled = !joinedToIt || !proof ? null : await settleAddress({
      user,
      proof,
      sure: ofThisKind.length === 1,
      accessToken: appToken(request.headers) ?? (await supabase.auth.getSession()).data.session?.access_token,
      mine: pressed && typeof body.mine === "boolean" ? body.mine : undefined,
      asks: pressed !== null,
    });
    if (pressed && settled?.kind === "failed") return NextResponse.json({ error: "Sign-in didn't work just then. Please try again in a moment.", code: "not_settled" }, { status: 503 });
    if (settled?.kind === "locked") return NextResponse.json({ isNew: false, linked: false, email, ...forApp, locked: true });
    return NextResponse.json({
      isNew: false, linked, email, ...forApp,
      ...(settled?.kind === "ended" && settled.password ? { passwordEnded: true } : {}),
      ...(settled?.kind === "ended" && settled.again ? { again: true } : {}),
      ...(settled?.kind === "ask" ? { whose: settled.whose } : {}),
      ...(settled?.kind === "inbox" ? { checkInbox: true } : {}),
    });
  }

  // From the sign-in page, a Google email with no account yet: ask before
  // setting anything up (welcome email, referral, source).
  if ((body.intent === "login" || (pressed && hiddenEmail)) && body.confirm !== true) {
    return NextResponse.json({ isNew: true, needsConfirm: true, email, ...forApp });
  }

  const profile = await getOrCreateProfile(user);
  const admin = createAdminSupabase();
  // The app's name for them, or none at all: the database puts the start of the address where a name should be.
  // name_skipped keeps it from being filled in again (lib/supabase/profiles.ts).
  const given = pressed ? cleanName(body.name) : null;
  const nameless = Boolean(pressed) && !given && !user.user_metadata?.full_name;
  if (given || nameless) profile.full_name = given;
  // Mark it first, so a double call (two tabs, a refresh) cannot run this twice.
  await admin.auth.admin
    .updateUserById(user.id, {
      app_metadata: { storyloop_onboarded_at: new Date().toISOString(), signup_method: method },
      ...(given ? { user_metadata: { full_name: given } } : nameless ? { user_metadata: { name_skipped: true } } : {}),
    })
    .then(undefined, (error) => console.error("OAuth onboarding mark failed:", error));
  if (given || nameless) {
    const { error } = await admin.from("profiles").update({ full_name: given }).eq("id", user.id);
    if (error) console.error("The name from the app was not kept:", error.message);
  }

  try {
    await getOrCreateReferralCode(user.id);
    const referralCode = str(body.referralCode, 40);
    if (referralCode) await recordReferralSignup(user.id, referralCode);
  } catch (referralError) {
    console.error("Referral setup failed (Google signup unaffected):", referralError);
  }

  const attribution = body.attribution && typeof body.attribution === "object" ? (body.attribution as Record<string, unknown>) : null;
  if (attribution) {
    let referrerHost: string | null = null;
    const rawReferrer = str(attribution.referrer, 300);
    if (rawReferrer) {
      try {
        referrerHost = new URL(rawReferrer).hostname.replace(/^www\./, "").slice(0, 120);
      } catch {
        referrerHost = rawReferrer.replace(/^www\./, "").slice(0, 120);
      }
    }
    await admin
      .from("profiles")
      .update({
        signup_source: str(attribution.utmSource) ?? referrerHost,
        signup_campaign: str(attribution.utmCampaign),
        signup_referrer_host: referrerHost,
        signup_session_id: str(attribution.sessionId, 60),
      })
      .eq("id", user.id)
      .then(undefined, (error) => console.error("Google signup attribution failed:", error));
  }

  const plan = str(body.plan, 40) ?? "free";
  const accessCode = str(body.accessCode, 60);
  if (plan === "free" && accessCode) {
    const grant = await resolveAccessCode(accessCode, user.email);
    if (grant) {
      await admin
        .from("profiles")
        .update({
          monthly_story_limit_override: grant.monthlyStoryLimitOverride,
          applied_access_code: grant.code,
          story_preferences: mergeStoryPreferences(profile.story_preferences, grant.storyPreferences),
        })
        .eq("id", user.id);
      await incrementAccessCodeRedemption(grant.code);
    }
  }

  await sendLifecycleEmail({
    type: "welcome",
    userId: user.id,
    recipient: user.email ?? "",
    name: profile.full_name ?? "",
    metadata: { trigger: "signup", method },
  }).catch((emailError) => console.error("Welcome email error:", emailError));

  return NextResponse.json({ isNew: true, email, ...forApp });
}
