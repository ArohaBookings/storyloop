import { NextRequest, NextResponse, after } from "next/server";
import { isAdminEmail } from "@/lib/admin-session";
import { createAdminSupabase } from "@/lib/supabase/admin";
import { getOrCreateReferralCode, recordReferralSignup } from "@/lib/referrals";
import { appPlatform } from "@/lib/supabase/app-token";
import { createClient } from "@/lib/supabase/server";
import { getOrCreateProfile } from "@/lib/supabase/profiles";
import { incrementAccessCodeRedemption, resolveAccessCode } from "@/lib/access-codes";
import { mergeStoryPreferences } from "@/lib/story-options";
import { consumeRateLimit } from "@/lib/rate-limit";
import { sendLifecycleEmail } from "@/lib/email/send";
import { fbcFromClick, metaConfigured, sendMetaEvent } from "@/lib/meta-capi";
import { SITE_URL } from "@/lib/email/config";
import { PWNED_PASSWORD_MESSAGE, pwnedCount, shouldRefusePassword } from "@/lib/pwned-passwords";
import { verifyPass } from "@/lib/auth/human-pass";
import { DISPOSABLE_EMAIL_MESSAGE, isDisposableEmail } from "@/lib/auth/disposable-email";

const ALLOWED_PLANS = new Set(["free", "educator", "centre"]);
/**
 * A leader invites the team, and in the staff room they all open the app: one wifi is one address, and the largest
 * plan is 25 people (30 Dec 2026). Counted apart from the website's eight. The quiet check below stands before each.
 */
const APP_JOINS_AN_HOUR = 25;

export async function POST(request: NextRequest) {
  try {
    const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim()
      ?? request.headers.get("x-real-ip")
      ?? "unknown";
    const fromApp = appPlatform(request.headers) !== null;
    const allowed = await consumeRateLimit({
      scope: fromApp ? "signup-app" : "signup",
      key: ip,
      limit: fromApp ? APP_JOINS_AN_HOUR : 8,
      windowSeconds: 60 * 60,
    });
    if (!allowed) {
      return NextResponse.json({ error: "Too many signup attempts. Try again later.", code: "rate_limited" }, { status: 429 });
    }

    const body = await request.json();
    // The quiet check, part 1 (lib/auth/human-pass.ts): a field people never
    // see. Only a bot filling every input puts anything in it.
    if (typeof body.website === "string" && body.website.trim() !== "") {
      return NextResponse.json({ error: "Your account wasn't created. Please refresh the page and try again.", code: "bot_check" }, { status: 400 });
    }
    const name = typeof body.name === "string" ? body.name.trim() : "";
    const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    const password = typeof body.password === "string" ? body.password : "";
    const requestedPlan = typeof body.plan === "string" ? body.plan.trim().toLowerCase() : "free";
    const accessCode = typeof body.accessCode === "string" ? body.accessCode.trim() : "";
    const plan = ALLOWED_PLANS.has(requestedPlan) ? requestedPlan : "free";
    const accessCodeGrant = plan === "free" && accessCode ? await resolveAccessCode(accessCode, email) : null;

    // The name is asked again from 26 Nov 2026 (Leo): an account with no name helps nobody.
    if (!name) {
      return NextResponse.json({ error: "Please add your name", code: "missing_name" }, { status: 400 });
    }

    if (!email) {
      return NextResponse.json({ error: "Please add your email", code: "missing_email" }, { status: 400 });
    }

    // 6 is Supabase's own minimum (21 Oct 2026: simple for every age; the
    // commonly leaked passwords are still refused just below).
    if (password.length < 6) {
      return NextResponse.json({ error: "Password must be at least 6 characters", code: "short_password" }, { status: 400 });
    }

    if (isDisposableEmail(email)) {
      return NextResponse.json({ error: DISPOSABLE_EMAIL_MESSAGE, field: "email", code: "disposable_email" }, { status: 400 });
    }

    // The quiet check, part 2: a pass the signup page earned in the
    // background, signed here, with a small proof of work, used once.
    const pass = verifyPass(body.humanPass, body.humanProof);
    if (!pass.ok) {
      return NextResponse.json({ error: "Your account wasn't created. Please refresh the page and try again.", code: "human_check_failed", reason: pass.reason }, { status: 400 });
    }
    const passUnused = await consumeRateLimit({ scope: "human-pass-used", key: pass.nonce, limit: 1, windowSeconds: 3 * 60 * 60 });
    if (!passUnused) {
      return NextResponse.json({ error: "Your account wasn't created. Please refresh the page and try again.", code: "human_check_reused" }, { status: 400 });
    }

    // A commonly breached password is refused (see shouldRefusePassword); an
    // unreachable breach service is not a reason to refuse anyone (null).
    if (shouldRefusePassword(await pwnedCount(password))) {
      return NextResponse.json({ error: PWNED_PASSWORD_MESSAGE, field: "password", code: "pwned_password" }, { status: 400 });
    }

    if (accessCode && !accessCodeGrant) {
      return NextResponse.json({ error: "That access code is invalid, expired, or already used.", code: "bad_access_code" }, { status: 400 });
    }

    // Whoever has the owner's address has the owner's page, and a password asks for no proof that it is theirs
    // (30 Dec 2026). The answer is the one below for any address that is taken. Google, Apple or a code prove it.
    if (isAdminEmail(email)) {
      return NextResponse.json({ error: "That email already has an account. Sign in instead.", code: "email_exists" }, { status: 409 });
    }

    const admin = createAdminSupabase();
    const { data: createdUser, error: createError } = await admin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: {
        ...(name ? { full_name: name } : { name_skipped: true }),
        plan_intent: plan,
        access_code: accessCodeGrant?.code ?? null,
      },
      // Set up here, once (19 Nov 2026). app_metadata, unlike user_metadata,
      // cannot be changed by the account itself, so /api/auth/oauth-complete
      // can never be talked into setting this account up a second time.
      app_metadata: { storyloop_onboarded_at: new Date().toISOString(), signup_method: "email" },
    });

    if (createError) {
      const message = createError.message.toLowerCase();
      if (message.includes("already") || message.includes("registered")) {
        return NextResponse.json(
          { error: "That email already has an account. Sign in instead.", code: "email_exists" },
          { status: 409 }
        );
      }
      throw createError;
    }

    if (createdUser.user) {
      await getOrCreateProfile(createdUser.user);
      // No name given: none on the profile either (the database would otherwise
      // use the start of her email address), so every greeting says "there".
      if (!name) await admin.from("profiles").update({ full_name: null }).eq("id", createdUser.user.id);

      // Give every account its own share code, and attribute this signup to a
      // referrer if they arrived through one. Both are best-effort: a referral
      // problem must never stop someone creating an account.
      try {
        await getOrCreateReferralCode(createdUser.user.id);
        const referralCode = typeof body.referralCode === "string" ? body.referralCode.trim() : "";
        if (referralCode) await recordReferralSignup(createdUser.user.id, referralCode);
      } catch (referralError) {
        console.error("Referral setup failed (signup unaffected):", referralError);
      }

      // Stamp where this signup came from so paid campaigns can be measured.
      // Best-effort only: attribution must never block account creation.
      const attribution = body.attribution && typeof body.attribution === "object" ? body.attribution : null;
      if (attribution) {
        const str = (value: unknown, max = 120) =>
          typeof value === "string" && value.trim() ? value.trim().slice(0, max) : null;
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
          .eq("id", createdUser.user.id)
          .then(undefined, (error) => console.error("Signup attribution failed:", error));
      }

      // Meta measurement, only when it is switched on and only for somebody
      // who arrived from a Facebook or Instagram link. Nothing is stored or
      // sent otherwise. Runs after the response, so it can never slow or fail
      // a sign-up. See lib/meta-capi.ts for exactly what is sent.
      const fbc = attribution && metaConfigured() ? fbcFromClick(attribution.fbclid, attribution.fbclidAt) : null;
      if (fbc) {
        const newUser = createdUser.user;
        const userAgent = request.headers.get("user-agent");
        try {
          after(async () => {
            // Kept so the trial that may follow can be credited to the same click.
            await admin.auth.admin
              .updateUserById(newUser.id, { user_metadata: { ...(newUser.user_metadata ?? {}), meta_fbc: fbc } })
              .then(undefined, (error) => console.error("Could not keep the ad click:", error));
            await sendMetaEvent({
              eventName: "CompleteRegistration",
              eventId: `signup:${newUser.id}`,
              userId: newUser.id,
              fbc,
              userAgent,
              sourceUrl: `${SITE_URL}/signup`,
            });
          });
        } catch (metaError) {
          console.error("Meta sign-up report not scheduled:", metaError);
        }
      }
    }

    if (createdUser.user && accessCodeGrant) {
      const profile = await getOrCreateProfile(createdUser.user);
      await admin
        .from("profiles")
        .update({
          monthly_story_limit_override: accessCodeGrant.monthlyStoryLimitOverride,
          applied_access_code: accessCodeGrant.code,
          story_preferences: mergeStoryPreferences(profile.story_preferences, accessCodeGrant.storyPreferences),
        })
        .eq("id", createdUser.user.id);
      await incrementAccessCodeRedemption(accessCodeGrant.code);
    }

    const supabase = await createClient();
    const { error: signInError } = await supabase.auth.signInWithPassword({ email, password });
    if (signInError) {
      console.error("Post-signup sign-in error:", signInError);
      return NextResponse.json(
        {
          error: "Your account was created, but we could not start your session automatically. Please sign in.",
          code: "session_failed",
        },
        { status: 500 }
      );
    }

    if (createdUser.user) {
      await sendLifecycleEmail({
        type: "welcome",
        userId: createdUser.user.id,
        recipient: createdUser.user.email ?? email,
        name,
        metadata: { trigger: "signup" },
      }).catch((emailError) => {
        console.error("Welcome email error:", emailError);
      });
    }

    return NextResponse.json({
      success: true,
      userId: createdUser.user?.id,
    });
  } catch (error) {
    console.error("Signup error:", error);
    // Signup is public and on the conversion path. Internal messages are
    // meaningless to a visitor and expose our stack, so they stay in the logs.
    // Expected problems (email taken, weak password) are returned earlier with
    // their own specific messages and never reach here.
    return NextResponse.json(
      { error: "We could not create your account just then. Please try again.", code: "server_error" },
      { status: 500 }
    );
  }
}
