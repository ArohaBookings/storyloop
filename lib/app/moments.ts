import { answer, notFound, refuse } from "@/lib/app/answers";
import { NEWEST } from "@/lib/app/children";
import type { AppPerson } from "@/lib/app/guard";
import { asRecord, cut, howMany, row, rowsAndCount, type Loose } from "@/lib/app/reading";
import { isStoryId } from "@/lib/following-on-server";
import { monthStartIso, todayCaptureAllowance, type DailyCapture, type DailyCaptureStatus } from "@/lib/today-loop";

/**
 * Caught moments (29 December 2026): a few words or a sound kept on the phone
 * now, and sent when there is a line. The website stamps its own time and has
 * no way to send one twice safely, so the phone gives the id and the time.
 */
const COLUMNS = "id, child_id, child_name, note, status, observed_at, created_at, updated_at";
const NOTE_MAX = 2000;
/** The table takes ten characters or more, and counts an emoji as one where JavaScript counts two. */
const isEnough = (note: string) => [...note].length >= 10;
const noteFrom = (value: unknown) => (typeof value === "string" ? cut(value.trim(), NOTE_MAX) : "");
const STATUSES: DailyCaptureStatus[] = ["captured", "planned", "story_ready", "archived"];

const tooShort = () => refuse(400, "too_short", "Add a few more words about what happened.");
const invalid = () => refuse(400, "invalid", "That did not send properly. Your moment is still on this phone.");

/** The first thing they were at, near enough for a row. The phone makes the same name for its own (contract, 5.8). */
const AT = /\b(?:at|in|on|with|from|to|put|built|made|found|got|drew|painted|filled|carried)\s+(the|a|an|his|her|their|some)\s+([\p{L}\p{M}][\p{L}\p{M}'’-]*)/iu;

/** "Tama, sandpit" or "A moment, her shoes". Never for the Lock Screen: it can hold a child's name. Pure. */
export function momentLabel(note: string, childName: string | null): string {
  const [, whose, thing] = AT.exec(note) ?? [];
  const what = thing?.replace(/['’]s$/, "");
  return [childName?.trim() || "A moment", what ? (/^(his|her|their)$/i.test(whose) ? `${whose.toLowerCase()} ${what}` : what) : ""].filter(Boolean).join(", ");
}

const shown = (saved: DailyCapture) => ({
  id: saved.id, childId: saved.child_id, childName: saved.child_name, label: momentLabel(saved.note, saved.child_name), note: saved.note, status: saved.status,
  observedAt: saved.observed_at, createdAt: saved.created_at, updatedAt: saved.updated_at,
});

/** When it happened, by the phone's clock. A time still to come is now; anything that is not a time is null. */
function timeOf(value: unknown): string | null {
  const at = typeof value === "string" ? Date.parse(value) : NaN;
  return Number.isNaN(at) ? null : new Date(Math.min(at, Date.now())).toISOString();
}

const nameOf = (value: unknown) => (typeof value === "string" ? cut(value.replace(/\s+/g, " ").trim(), 80) || null : null);

/** Their own saved child, or null: a moment is never lost, and never attached to somebody else's child. */
const childOf = ({ supabase, user }: AppPerson, id: unknown) =>
  isStoryId(id) ? row<{ id: string; name: string }>(supabase.from("child_profiles").select("id, name").eq("id", id).eq("user_id", user.id).maybeSingle()) : Promise.resolve(null);

const usedThisMonth = ({ supabase, user }: AppPerson) =>
  howMany(supabase.from("daily_captures").select("id", { count: "exact", head: true }).eq("user_id", user.id).gte("created_at", monthStartIso()));

export async function listMoments(person: AppPerson): Promise<Response> {
  const { supabase, user, profile } = person;
  const [{ rows: saved, count }, used] = await Promise.all([
    rowsAndCount<DailyCapture>(supabase.from("daily_captures").select(COLUMNS, { count: "exact" }).eq("user_id", user.id).in("status", ["captured", "planned"]).order("observed_at", { ascending: false }).limit(NEWEST)),
    usedThisMonth(person),
  ]);
  return answer({ moments: saved.map(shown), waiting: count, allowance: todayCaptureAllowance(profile.plan, used) });
}

export async function saveMoment(person: AppPerson, body: unknown): Promise<Response> {
  const { supabase, user, profile } = person;
  const sent = asRecord(body);
  const note = noteFrom(sent.note);
  if (!isStoryId(sent.id)) return invalid();
  if (!isEnough(note)) return tooShort();
  const id = sent.id;
  const mine = () => row<DailyCapture>(supabase.from("daily_captures").select(COLUMNS).eq("id", id).eq("user_id", user.id).maybeSingle());

  const [there, used, child] = await Promise.all([mine(), usedThisMonth(person), childOf(person, sent.childId)]);
  const now = new Date().toISOString();
  const said = { note, child_id: child?.id ?? null, child_name: child?.name ?? nameOf(sent.childName), observed_at: timeOf(sent.observedAt) ?? there?.observed_at ?? now, updated_at: now };
  // Asked before the limit: one that is already here is not a new one.
  if (there) {
    // They changed it on the phone before our first answer came back. The phone holds the newer words, so those are kept.
    const same = there.note === said.note && there.child_id === said.child_id && there.child_name === said.child_name && Date.parse(there.observed_at) === Date.parse(said.observed_at);
    const kept = same ? there : (await row<DailyCapture>(supabase.from("daily_captures").update(said).eq("id", id).eq("user_id", user.id).select(COLUMNS).maybeSingle())) ?? there;
    return answer({ moment: shown(kept), already: true, allowance: todayCaptureAllowance(profile.plan, used) });
  }
  const allowance = todayCaptureAllowance(profile.plan, used);
  if (!allowance.allowed) return refuse(403, "moment_limit", `You have used this month's ${allowance.limit} free moments.`, { upgradeRequired: true, allowance });

  const { data, error } = await supabase.from("daily_captures").insert({ id, user_id: user.id, status: "captured", ...said }).select(COLUMNS).single();
  if (error?.code === "23505") {
    // The same moment sent twice at once: the other one got here first. Or the id is somebody else's, which says nothing but no.
    const first = await mine();
    return first ? answer({ moment: shown(first), already: true, allowance: todayCaptureAllowance(profile.plan, used + 1) }) : invalid();
  }
  if (error || !data) throw new Error(`the moment was not saved: ${error?.message ?? "no row came back"}`);
  return answer({ moment: shown(data as DailyCapture), already: false, allowance: todayCaptureAllowance(profile.plan, used + 1) }, 201);
}

export async function changeMoment(person: AppPerson, id: string, body: unknown): Promise<Response> {
  if (!isStoryId(id)) return notFound("moment");
  const sent = asRecord(body);
  const change: Loose = {};
  if ("note" in sent) {
    const note = noteFrom(sent.note);
    if (!isEnough(note)) return tooShort();
    change.note = note;
  }
  if ("status" in sent) {
    if (!STATUSES.includes(sent.status as DailyCaptureStatus)) return invalid();
    change.status = sent.status;
  }
  if ("observedAt" in sent) {
    const at = timeOf(sent.observedAt);
    if (!at) return invalid();
    change.observed_at = at;
  }
  if ("childId" in sent || "childName" in sent) {
    // A new name without a saved child clears the last one, or the moment would stay on that child's list.
    const child = await childOf(person, sent.childId);
    change.child_id = child?.id ?? null;
    if (child || "childName" in sent) change.child_name = child?.name ?? nameOf(sent.childName);
  }
  if (!Object.keys(change).length) return invalid();
  const saved = await row<DailyCapture>(person.supabase.from("daily_captures").update({ ...change, updated_at: new Date().toISOString() }).eq("id", id).eq("user_id", person.user.id).select(COLUMNS).maybeSingle());
  return saved ? answer({ moment: shown(saved) }) : notFound("moment");
}

/** Really deletes it, which gives its place back this month. "ok" too when it is not there: the phone may send this twice. */
export async function deleteMoment({ supabase, user }: AppPerson, id: string): Promise<Response> {
  if (isStoryId(id)) {
    const { error } = await supabase.from("daily_captures").delete().eq("id", id).eq("user_id", user.id);
    if (error) throw new Error(`the moment was not deleted: ${error.message}`);
  }
  return answer({ ok: true });
}
