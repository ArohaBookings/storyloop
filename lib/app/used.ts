import { createHash, randomUUID } from "node:crypto";
import { connection } from "@/lib/app/connection";
import { jsonBody } from "@/lib/app/json-body";
import { asRecord } from "@/lib/app/reading";
import { isStoryId } from "@/lib/following-on-server";
import { consumeRateLimit } from "@/lib/rate-limit";
import { createAdminSupabase } from "@/lib/supabase/admin";
import { appToken } from "@/lib/supabase/app-token";
import { createClient } from "@/lib/supabase/server";

/**
 * What is used in the app, counted by us and nobody else (29 December 2026).
 *
 * A name on this list, when it happened, and for four of them one word from a
 * list of its own. Anything else that is sent is dropped, so no note, no
 * child's name and nothing anybody searched for can be kept here, whatever a
 * phone sends. The words beside each name are what the owner reads
 * (lib/app/owner-page.ts), so nothing can be counted that cannot be read there.
 */
export const USED = {
  first_page: "Saw the first page", first_story_begun: "Began a first story", first_story_done: "Finished a first story", joined: "Made an account",
  say_used: "Said a note out loud", type_used: "Typed a note", photo_used: "Took a photo of their notes", room_used: "Did the whole room at once",
  statement_begun: "Began a statement", statement_done: "Finished a statement",
  story_done: "Wrote a story", story_opened: "Opened a story", story_copied: "Copied a story out", story_shared: "Shared a story", story_listened: "Listened to a story",
  story_edited: "Changed the words of a story", story_again: "Asked for another version", story_helped: "Changed a story with Quill",
  family_sent: "Sent a story to a family", leader_sent: "Sent a story to a leader",
  child_opened: "Opened a child's page", children_opened: "Opened Children", stories_opened: "Opened Stories", me_opened: "Opened Me", owner_opened: "Opened the owner's page", tool_opened: "Opened a tool",
  plan_seen: "Saw the plans", plan_begun: "Began to take a plan", plan_open: "Took a plan", centre_begun: "Began a centre", invited: "Invited somebody", team_joined: "Joined a team",
  news_opened: "Read what is new", error_shown: "Met an error", given_up: "Left with something half done",
} as const;
export type Used = keyof typeof USED;

const list = (words: string) => words.trim().split(/\s+/);
/** The tools, by the names the phone has for them and by the names of what a plan opens (lib/app/tools.ts). */
const TOOLS = list(`statement threads words year pickup reliever planning practice team evidence centre value radar passport term transition wall family translation layouts room quill
  learningThreads pickupBrief practiceSignals learningPassport transitionPack termWeather planningBoard relieverBrief evidencePack directorRoiDashboard`);
/** Every code a route of ours can refuse with, the ones of the website's routes the app calls, and the phone's own. A test reads the code for new ones. */
export const CODES = list(`
  account_off address_stopped already app_plan app_store_plan apple_unreachable bad_email bad_name bad_setting billing_failed busy card_saved centre_has_people child_limit failed first_used human_check invalid leader_only moment_limit needs_tips no_children no_day no_message
  no_name not_allowed not_closed not_confirmed not_empty not_found not_free not_in_team not_proved not_settled not_verified nothing_heard nothing_read nothing_sent other_account owner_account owner_only plan_required rate_limited
  save_failed saved_child signed_out test_shop_full too_large too_long too_many too_short unavailable unclear which_child
  bot_check daily_limit disposable_email email_exists email_typo empty error free_limit free_used human_check_failed human_check_reused incomplete invalid_email limit limit_reached missing_email missing_name missing_password
  need_more_stories network pwned_password server_error session_failed short_password unauthenticated website_plan
  email_not_confirmed identity_already_exists invalid_credentials otp_expired over_email_send_rate_limit over_request_rate_limit same_password user_banned weak_password
  apple_failed google_failed google_slow microphone offline phone_locked speech_failed store_failed timeout`);
/** What each may say beside its name, and under which word. */
const BESIDE: Partial<Record<Used, { word: string; from: readonly string[] }>> = {
  tool_opened: { word: "tool", from: TOOLS },
  // Why the plans came up: the free stories are used, a story is waiting for one, or what needs a plan.
  plan_seen: { word: "why", from: [...list("limit hold statement moments centre first_used me settings"), ...TOOLS] },
  error_shown: { word: "code", from: CODES },
  // The page they left within ten seconds, with something half done.
  given_up: { word: "where", from: [...list("first_page first_story join sign_in keep say type photo note writing room statement story child children stories search tools plan share leader report me settings story_settings curriculum writing_day invite help delete_account"), ...TOOLS] },
};

const AT_ONCE = 50;
const HOUR = 3600;
/** Calls an hour. A phone's number is whatever the caller says it is, so without an account the address counts as well. */
const EACH = 100;
const PLACE = 200;
/** A phone that was away for the holidays still says when. Before this the clock is wrong, and the owner's first day would be too. */
const LONG_AGO_MS = 60 * 86_400_000;

type Kept = { id: string; event_type: string; session_id: string; user_id: string | null; path: "app"; metadata: Record<string, string>; created_at: string };

const hash = (text: string) => createHash("sha256").update(text).digest("hex");
/** The same thing at the same moment by the same person has the same id, so a list that is sent again is counted once. */
const idOf = (text: string) => { const all = hash(text); return [all.slice(0, 8), all.slice(8, 12), all.slice(12, 16), all.slice(16, 20), all.slice(20, 32)].join("-"); };

function toKeep(sent: unknown, session: string, userId: string | null, now: number): Kept | null {
  const { e, at, ...rest } = asRecord(sent);
  if (typeof e !== "string" || !Object.hasOwn(USED, e)) return null;
  const beside = BESIDE[e as Used];
  const word = beside && rest[beside.word];
  const said = typeof at === "string" ? Date.parse(at) : NaN;
  return {
    id: Number.isNaN(said) ? randomUUID() : idOf([session, e, said, typeof word === "string" ? word : ""].join("|")),
    event_type: `app_${e}`, session_id: session, user_id: userId, path: "app",
    metadata: { app: "ios", ...(beside && typeof word === "string" && beside.from.includes(word) ? { [beside.word]: word } : {}) },
    created_at: new Date(said <= now && said > now - LONG_AGO_MS ? said : now).toISOString(),
  };
}

async function keep(request: Request): Promise<void> {
  const body = await jsonBody(request);
  if (!Array.isArray(body?.events)) return;
  // Whose it is comes from the sign in, checked. One that has run out is still that phone.
  const user = appToken(request.headers) ? (await (await createClient()).auth.getUser()).data.user : null;
  const session = user ? `app-${user.id}` : isStoryId(body.installId) ? hash(`app-used|${body.installId.toLowerCase()}`) : null;
  if (!session) return;
  const now = Date.now();
  const kept = body.events.slice(0, AT_ONCE).flatMap((sent) => toKeep(sent, session, user?.id ?? null, now) ?? []);
  if (!kept.length) return;
  if (!(await consumeRateLimit({ scope: "app-used", key: session, limit: EACH, windowSeconds: HOUR }))) return;
  if (!user && !(await consumeRateLimit({ scope: "app-used-address", key: connection(request), limit: PLACE, windowSeconds: HOUR }))) return;
  const { error } = await createAdminSupabase().from("page_events").upsert(kept, { onConflict: "id", ignoreDuplicates: true });
  if (error) throw new Error(`${error.code ?? "write"}: ${error.message}`);
}

/** POST /api/app/used. It says 204 whatever comes of it: counting never stands in anybody's way. */
export async function keepUsed(request: Request): Promise<Response> {
  await keep(request).catch((error) => console.error("App used was not kept:", error instanceof Error ? error.message : "unknown"));
  return new Response(null, { status: 204, headers: { "Cache-Control": "private, no-store" } });
}
