import { NextRequest, NextResponse } from "next/server";
import { createAdminSupabase } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { consumeRateLimit } from "@/lib/rate-limit";
import { effectiveConsent, parseRegion, REGION_COOKIE } from "@/lib/analytics/consent-region";
import { CONSENT_REQUIRED_EVENTS, EVENTS, EVENT_NAMES, NEW_EVENT_NAMES, sanitizeEventMetadata } from "@/lib/analytics/events";

// Anonymous funnel tracking. This is deliberately minimal and privacy-safe:
// we store an ephemeral browser-generated session id, the page, the traffic
// source, and coarse device/country. No IP, no fingerprint, no personal data.
//
// It exists because without it the top of the funnel is invisible: we cannot
// tell a paid click from an organic visit, or see how many people try the demo
// and leave without signing up.

const ALLOWED_EVENTS = new Set([
  "page_view",
  // Leader check (lib/story-check.ts): the first measured contact with the people who decide for a centre.
  "leader_check_sent",
  "leader_check_opened",
  "leader_check_answered",
  "leader_check_centre_click",
  // 10 Nov 2026: the homepage demo's button pressed on an empty box (it now plays the example), and the in-app centre month.
  "demo_empty_tap",
  "centre_month_click",
  // The story page, measured (counts only, no text).
  "app_generate_click",
  "app_story_shown",
  "app_story_error",
  "app_clarification",
  "app_welcome_choice",
  "app_note_english",
  // Family link (lib/family-link.ts). No key, no child's name, filed under /family.
  "family_story_shared",
  "family_link_made",
  "family_link_opened",
  "family_reply_sent",
  // The signed-in statement page, the row beside Copy, and the homepage film (11 Nov 2026).
  "app_statement_started",
  "app_statement_completed",
  "app_statement_error",
  "app_row_family",
  "app_row_leader",
  "film_play",
  "film_complete",
  // Room mode (lib/room-mode.ts): one long voice note, counted once when its transcript is ready.
  "room_session",
  "demo_started",
  "demo_completed",
  "demo_clarification",
  "demo_error",
  "demo_limit",
  "signup_view",
  "signup_submitted",
  // Why a signup was refused (a reason code and HTTP status, never the email
  // or password). Until Oct 2026 refusals were invisible: people reached the
  // form and left, and nobody could say whether the form stopped them.
  "signup_error",
  "signup_completed",
  // "Continue with Google" (20 Oct 2026): started, failed (a stage, never an
  // email), an existing account signed in or newly linked, and a new Google
  // email that turned out to be the wrong account. Funnel steps.
  "oauth_started",
  "oauth_error",
  "oauth_signed_in",
  "oauth_linked",
  "oauth_new_declined",
  "cta_click",
  // A printable PDF was opened (metadata.which). A funnel step, so it is
  // counted without the analytics cookie: until Oct 2026 downloads were only
  // visible for the third of visitors who allowed it, and people who took the
  // PDF and left looked like bounces.
  "printable_download",
  // "Photo of my notes" on the story page (10 Nov 2026): whether a photo was
  // read (metadata.ok) and how many words came back marked [unclear]. Never the
  // photo or its text.
  "notes_photo",
  // The TLDS / transition / end-of-year draft on three guides (19 Oct 2026),
  // named apart from demo_* so the learning-story demo's figures stay its own.
  "transition_demo_started",
  "transition_demo_completed",
  "transition_demo_error",
  // What people do on a page, from EngagementTracker.
  "click",
  "scroll_depth",
  "section_view",
  "page_exit",
  // The paid funnel, from the browser's side.
  "checkout_click",
  "checkout_cancelled",
  "checkout_success_view",
  "pricing_view",
  "offer_view",
  "offer_click",
  "demo_example_played",
  "demo_evidence_opened",
  // The cookie banner answer itself, so the admin can see the allow rate.
  "consent_choice",
  // In-app offer of a hand to quiet paying educators (components/app/QuietPayerNudge.tsx).
  "quiet_nudge_view",
  "quiet_nudge_write",
  "quiet_nudge_help",
  "quiet_nudge_dismiss",
  // 3 Nov 2026: keep the demo story when signing up (lib/keep-story.ts), the
  // one-tap "why not today?" (lib/exit-feedback.ts) and a child's statement
  // drafted from their saved stories (lib/child-statement.ts).
  "keep_story_clicked",
  "keep_story_saved",
  "exit_feedback",
  "statement_drafted",
  "statement_error",
  "demo_example_panel",
  // Only with consent (see BEHAVIOUR_EVENTS below).
  "rage_click",
  "copy",
  "form_abandon",
  "js_error",
  // The December 2026 release's events (lib/analytics/events.ts): one list for
  // the browser helper, this endpoint and the ops notes.
  ...EVENT_NAMES,
]);

// Events only the server writes (their "where" in lib/analytics/events.ts starts
// with "server:", e.g. welcome_email_opened, leader_email_sent): refused from a
// browser, so a hand-made request cannot forge an open or a sent email (2 Dec 2026).
const SERVER_ONLY_EVENTS = new Set<string>(Object.entries(EVENTS).filter(([, event]) => event.where.startsWith("server:")).map(([name]) => name));

// The new events' metadata is cleaned here as well as in the browser: only
// listed keys, and only ids, numbers, yes/no and listed values.
const CLEANED_EVENTS = new Set<string>(NEW_EVENT_NAMES);

// Behaviour, as opposed to the funnel. The browser only sends these after the
// visitor chose "Allow" on the cookie banner; this is the server-side backstop
// so a stale tab or a hand-made request cannot record them without consent.
const BEHAVIOUR_EVENTS = new Set<string>(["click", "scroll_depth", "section_view", "page_exit", "rage_click", "copy", "form_abandon", "js_error", ...CONSENT_REQUIRED_EVENTS]);

// What a page view may carry with consent: screen, language, time zone,
// connection and returning-visit counts. Anything else is dropped.
const CONTEXT_KEYS = new Set(["vw", "vh", "dpr", "lang", "tz", "conn", "visit", "days_since_first"]);

function browserFrom(userAgent: string | null) {
  if (!userAgent) return undefined;
  const browser = /Edg\//.test(userAgent) ? "edge"
    : /OPR\/|Opera/.test(userAgent) ? "opera"
    : /SamsungBrowser/.test(userAgent) ? "samsung"
    : /FBAN|FBAV|FB_IAB/.test(userAgent) ? "facebook-app"
    : /Instagram/.test(userAgent) ? "instagram-app"
    : /CriOS|Chrome\//.test(userAgent) ? "chrome"
    : /FxiOS|Firefox\//.test(userAgent) ? "firefox"
    : /Safari\//.test(userAgent) ? "safari"
    : "other";
  const os = /iPhone|iPad|iPod/.test(userAgent) ? "ios"
    : /Android/.test(userAgent) ? "android"
    : /Windows/.test(userAgent) ? "windows"
    : /Mac OS X|Macintosh/.test(userAgent) ? "macos"
    : /CrOS/.test(userAgent) ? "chromeos"
    : /Linux/.test(userAgent) ? "linux"
    : "other";
  return { browser, os };
}

function clean(value: unknown, max = 200) {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  return trimmed.slice(0, max);
}

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function uuidOrNull(value: unknown) {
  const raw = clean(value, 60);
  return raw && UUID_PATTERN.test(raw) ? raw : null;
}

function hostOf(value: unknown) {
  const raw = clean(value, 300);
  if (!raw) return null;
  try {
    return new URL(raw).hostname.replace(/^www\./, "").slice(0, 120);
  } catch {
    return raw.replace(/^www\./, "").slice(0, 120);
  }
}

function deviceFrom(userAgent: string | null) {
  if (!userAgent) return "unknown";
  if (/iPad|Tablet/i.test(userAgent)) return "tablet";
  if (/Mobi|Android|iPhone/i.test(userAgent)) return "mobile";
  return "desktop";
}

function metadataFor(eventType: string, raw: unknown, consent: "all" | "essential" | "unset", userAgent: string | null) {
  const given: Record<string, unknown> = raw && typeof raw === "object" && !Array.isArray(raw) ? { ...(raw as Record<string, unknown>) } : {};
  const metadata: Record<string, unknown> = CLEANED_EVENTS.has(eventType)
    // A scripted browser's mark (lib/analytics/client.ts) is kept, so reports can leave our own checks out.
    ? { ...sanitizeEventMetadata(eventType, given), ...(given.auto === true ? { auto: true } : {}) }
    : given;
  if (eventType === "page_view") {
    for (const key of Object.keys(metadata)) {
      // Screen and visit details only with consent.
      if (CONTEXT_KEYS.has(key) && consent !== "all") delete metadata[key];
    }
    if (consent === "all") Object.assign(metadata, browserFrom(userAgent) ?? {});
  }
  metadata.consent = consent;
  // One oversized payload should not bloat the table.
  return JSON.stringify(metadata).length > 4000 ? { consent, truncated: true } : metadata;
}

/** The account behind this request's session cookie, or null. Never throws. */
async function signedInUserId(): Promise<string | null> {
  try {
    const supabase = await createClient();
    const { data } = await supabase.auth.getSession();
    return uuidOrNull(data.session?.user?.id);
  } catch {
    return null;
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({}));
    const eventType = clean(body.event, 40);
    const sessionId = clean(body.sessionId, 60);
    if (!eventType || !ALLOWED_EVENTS.has(eventType) || SERVER_ONLY_EVENTS.has(eventType) || !sessionId) {
      // Never surface analytics problems to a visitor; just accept and drop.
      return NextResponse.json({ ok: true });
    }
    // The cookie choice: the browser's own answer, backed by the cookies (the
    // explicit choice, or the default for the visitor's region; see
    // lib/analytics/consent-region.ts). "all" needs both to agree.
    const savedChoice = request.cookies.get("sl_consent")?.value;
    const serverChoice = effectiveConsent({
      explicit: savedChoice === "all" || savedChoice === "essential" ? savedChoice : null,
      region: parseRegion(request.cookies.get(REGION_COOKIE)?.value),
      privacySignal: request.headers.get("sec-gpc") === "1",
    });
    const consent = body.consent === "all" && serverChoice === "all" ? "all"
      : body.consent === "essential" || serverChoice === "essential" ? "essential"
      : "unset";
    if (consent !== "all" && BEHAVIOUR_EVENTS.has(eventType)) return NextResponse.json({ ok: true });

    // Abuse guard. The session id comes from the browser, so limiting on it
    // alone is trivially bypassed by generating a new one per request. Limit on
    // the client IP as well, which a flooder cannot rotate as cheaply, and keep
    // the per-session limit so one tab cannot spam on a shared network.
    const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim()
      ?? request.headers.get("x-real-ip")
      ?? "unknown";
    const [sessionAllowed, ipAllowed] = await Promise.all([
      consumeRateLimit({ scope: "track", key: sessionId, limit: 150, windowSeconds: 60 * 10 }),
      consumeRateLimit({ scope: "track-ip", key: ip, limit: 600, windowSeconds: 60 * 10 }),
    ]);
    if (!sessionAllowed || !ipAllowed) return NextResponse.json({ ok: true });

    const admin = createAdminSupabase();
    const { error: insertError } = await admin.from("page_events").insert({
      event_type: eventType,
      session_id: sessionId,
      // The signed-in account, read from this browser's own session cookie (no
      // network call). Until 10 Nov 2026 nothing sent an id, so what an educator
      // did after signing up could not be tied to their account. Attribution
      // only, never a trust signal.
      user_id: (await signedInUserId()) ?? uuidOrNull(body.userId),
      path: clean(body.path, 200),
      referrer_host: hostOf(body.referrer),
      utm_source: clean(body.utmSource, 80),
      utm_medium: clean(body.utmMedium, 80),
      utm_campaign: clean(body.utmCampaign, 80),
      device: deviceFrom(request.headers.get("user-agent")),
      country: request.headers.get("x-vercel-ip-country")?.slice(0, 4) ?? null,
      metadata: metadataFor(eventType, body.metadata, consent, request.headers.get("user-agent")),
    });
    // A refused row used to vanish without a trace (P15, Nov 2026). One short,
    // readable line: the event name and the database's code, never the row.
    if (insertError) {
      console.warn(`[track] row not stored: event=${eventType} code=${insertError.code ?? "none"} message=${String(insertError.message ?? "").slice(0, 160)}`);
    }

    return NextResponse.json({ ok: true });
  } catch (error) {
    // Analytics must never break a page or block a visitor.
    console.warn(`[track] request dropped: ${error instanceof Error ? error.name : "unknown"}`);
    return NextResponse.json({ ok: true });
  }
}
