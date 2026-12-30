import { answer, refuse } from "@/lib/app/answers";
import type { AppPerson } from "@/lib/app/guard";
import { row, rows, type Loose } from "@/lib/app/reading";
import { LEADER_MONDAY_ON, WRITING_DAY_ON } from "@/lib/build-switches";
import { EMAIL_REPLY_TO } from "@/lib/email/config";
import { consumeRateLimit } from "@/lib/rate-limit";
import { createAdminSupabase } from "@/lib/supabase/admin";
import { cleanZone, dayLabel, isWritingDay } from "@/lib/writing-day";

/**
 * Which emails somebody gets (29 December 2026): tips and offers, the writing
 * day they asked for, and a leader's Monday. The website has a link under each
 * email and no page for it, so this keeps to what its senders look at, and says
 * what will really happen:
 *
 *   tips         stopped by an address on email_unsubscribes, and by
 *                profiles.marketing_unsubscribed_at. The emails that go straight
 *                after a story look only at the first, so off is always both.
 *   writing_day  educator_care.writing_email, unless they stopped our emails
 *                after they asked for it (lib/email/asked-for.ts, mayWrite).
 *   monday       on for whoever leads a team until monday_off_at, and never to
 *                an address on the list. So it stops with the tips.
 *
 * Receipts and sign-in codes are not a choice, and are not in here.
 */
type Care = { writing_day: string | null; writing_zone: string | null; writing_email: boolean; writing_set_at: string | null; monday_off_at: string | null };
type Stop = { reason: string | null; unsubscribed_at: string };
type Key = "tips" | "writing_day" | "monday";
type Email = { key: Key; title: string; words: string; on: boolean; needs: "day" | "tips" | null };

/** Why an address gets nothing from us at all. Not a choice somebody made in their settings, so not theirs to undo from the phone. */
const FINAL: Record<string, string> = {
  bounced: "Our emails to this address came back, so we stopped sending them.",
  complained: "One of our emails was marked as spam, so we stopped sending them.",
  leader_stop: "Somebody at this address asked us to stop emailing it.",
};
const isFinal = (stop: Stop) => Object.hasOwn(FINAL, stop.reason ?? "");
const NOT_THERE_YET = ["PGRST205", "42P01"];

async function standing({ user }: AppPerson) {
  const admin = createAdminSupabase();
  // Newer than the oldest databases this can meet: until it is there nobody can have a day, and no Monday email goes.
  const asked = admin.from("educator_care").select("writing_day, writing_zone, writing_email, writing_set_at, monday_off_at").eq("user_id", user.id).maybeSingle();
  let careIsThere = true;
  const cared = asked.then((said) => { careIsThere = !(said.error && NOT_THERE_YET.includes(said.error.code)); return careIsThere ? said : { data: null, error: null }; });
  // The address they sign in with. The one on their profile could once be written by themselves, and what is stopped or started here goes by address alone.
  const address = (user.email ?? "").trim().toLowerCase();
  const [own, care, stops, member] = await Promise.all([
    row<{ marketing_unsubscribed_at: string | null }>(admin.from("profiles").select("marketing_unsubscribed_at").eq("id", user.id).maybeSingle()),
    row<Care>(cared),
    rows<Stop>(admin.from("email_unsubscribes").select("reason, unsubscribed_at").eq("email", address)),
    row<{ role: string }>(admin.from("centre_members").select("role").eq("user_id", user.id).eq("status", "active").maybeSingle()),
  ]);
  const final = stops.find(isFinal);
  const day = isWritingDay(care?.writing_day) && cleanZone(care.writing_zone) ? care.writing_day : null;
  const askedAt = Date.parse(care?.writing_set_at ?? "");
  const leads = member?.role === "owner" || member?.role === "admin";
  return {
    address,
    stopped: final ? `${FINAL[final.reason!]} Write to ${EMAIL_REPLY_TO} and we will sort it out.` : null,
    tips: !own?.marketing_unsubscribed_at && !stops.length,
    day,
    writing: WRITING_DAY_ON && careIsThere ? Boolean(care?.writing_email && day) && !stops.some((stop) => isFinal(stop) || !(Date.parse(stop.unsubscribed_at) <= askedAt)) : null,
    monday: LEADER_MONDAY_ON && careIsThere && leads ? !care?.monday_off_at && !stops.length : null,
    listed: stops.length > 0,
  };
}
type Standing = Awaited<ReturnType<typeof standing>>;

function inWords({ address, stopped, tips, day, writing, monday, listed }: Standing) {
  const emails: Email[] = [{ key: "tips", title: "Tips and offers", words: "How to get more from StoryLoop, and an offer now and then. Two a month at most.", on: tips, needs: null }];
  if (writing !== null) emails.push({ key: "writing_day", title: "Your writing day", words: day ? `${dayLabel(day)} mornings, the day you picked.` : "A note on the morning you like to write. Pick your day first.", on: writing, needs: day ? null : "day" });
  if (monday !== null) emails.push({ key: "monday", title: "Your team's week", words: listed && !stopped ? "Comes back when tips and offers are on." : "Monday mornings: what your team wrote, and what is waiting for you.", on: monday, needs: listed && !stopped ? "tips" : null });
  return { to: address, stopped, emails, always: "Receipts and sign-in codes always come." };
}

/** GET /api/app/emails */
export const readEmails = async (person: AppPerson): Promise<Response> => answer(inWords(await standing(person)));

/** PATCH /api/app/emails: any of { tips, writing_day, monday }, each true or false. */
export async function changeEmails(person: AppPerson, body: Loose | null): Promise<Response> {
  const wish = body ?? {};
  const keys = Object.keys(wish);
  if (!keys.length || keys.some((key) => !["tips", "writing_day", "monday"].includes(key) || typeof wish[key] !== "boolean")) return refuse(400, "invalid", "That did not send properly. Try again.");
  const { user } = person;
  if (!(await consumeRateLimit({ scope: "app-emails", key: user.id, limit: 60, windowSeconds: 3600 }))) return refuse(429, "too_many", "That is a lot at once. Wait a little and try again.");

  // Everything that would refuse it comes first, so nothing is ever changed by half.
  const now = await standing(person);
  const { tips, writing_day: writing, monday } = wish as Partial<Record<Key, boolean>>;
  if (now.stopped && (tips || writing || monday)) return refuse(409, "address_stopped", now.stopped);
  if (monday !== undefined && now.monday === null) return refuse(403, "leader_only", "This one is for whoever leads a team.");
  if (writing && (!now.day || now.writing === null)) return refuse(409, "no_day", "Pick your writing day first.");
  if (monday && !(tips ?? !now.listed)) return refuse(409, "needs_tips", "This one only comes while tips and offers are on.");

  const admin = createAdminSupabase();
  const at = new Date().toISOString();
  const care = {
    ...(writing === false && now.writing !== null ? { writing_email: false } : {}),
    // As when they pick it again: one that was resting starts afresh.
    ...(writing ? { writing_email: true, writing_set_at: at, writing_unanswered: 0, writing_rested_at: null } : {}),
    // Stopping the tips would stop the writing day with them. They did not ask for that, so it is asked for once more, as of now.
    ...(tips === false && writing === undefined && now.writing ? { writing_set_at: at } : {}),
    ...(monday === undefined ? {} : { monday_off_at: monday ? null : at }),
  };
  if (Object.keys(care).length) await rows(admin.from("educator_care").upsert({ user_id: user.id, ...care, updated_at: at }, { onConflict: "user_id" }));
  if (tips === false) {
    // One that is there already stays as it is, with why and since when.
    await rows(admin.from("email_unsubscribes").upsert({ user_id: user.id, email: now.address, reason: "app", unsubscribed_at: at, metadata: { source: "app" } }, { onConflict: "email", ignoreDuplicates: true }));
    await rows(admin.from("profiles").update({ marketing_unsubscribed_at: at }).eq("id", user.id).is("marketing_unsubscribed_at", null));
  }
  if (tips) {
    // The list first: if the second of these fails they are still off, and never on by accident.
    await rows(admin.from("email_unsubscribes").delete().eq("email", now.address));
    await rows(admin.from("profiles").update({ marketing_unsubscribed_at: null }).eq("id", user.id));
  }
  return answer(inWords(await standing(person)));
}
