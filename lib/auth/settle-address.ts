import type { User, UserIdentity } from "@supabase/supabase-js";
import { hasLiveStripeSubscription } from "@/lib/admin-guards";
import { counted } from "@/lib/app/count";
import { LIST_COLUMNS, listTitle, type ListRow } from "@/lib/app/story-rows";
import { vouchesForAddress } from "@/lib/auth/apple-identity";
import { endWhatCameBefore, PROVED_AT, stamp, stamped, unguessable } from "@/lib/auth/prove-address";
import { EMAIL_REPLY_TO } from "@/lib/email/config";
import { sendPlainEmail } from "@/lib/email/plain";
import { isAppStorePlan } from "@/lib/plan-source";
import { normalizePlanKey } from "@/lib/plans";
import { createAdminSupabase, logAdminAction } from "@/lib/supabase/admin";
import { getOrCreateProfile } from "@/lib/supabase/profiles";

/**
 * Whose account is it? (29 Dec 2026)
 *
 * Joining by email asks for no proof (app/api/auth/signup), so a stranger can make
 * an account with another person's address and wait. When its owner taps Continue
 * with Google or Apple, Supabase joins them to it, and the stranger still knows
 * the password: they could read every story the owner then writes. A code from the
 * address's own inbox lets its owner in the same way.
 *
 * Nearly always it is one and the same person, who made it on the website and now
 * opens the app. Ending their password without asking would lock them out of the
 * website, and those are the people who write and pay. So, once in an account's
 * life, when its address is proved for the first time:
 *
 *   somebody pays for it     it is theirs. Nothing changes
 *   something is in it       they are asked. They know their own stories at a glance. A child, a caught moment,
 *                            what they sent their leader or a centre they lead counts as well (30 Dec 2026)
 *   nothing is in it         every way in that was there before is ended
 *
 * An account can hold two sign ins of one kind, and Supabase does not say which
 * was pressed. Then it is not sure that this is the owner: with nothing in it
 * everybody is signed out and presses once more, and with something in it only a
 * letter to the inbox can tell.
 *
 * "No, that wasn't me" locks it for everybody at once and destroys nothing: if it
 * was pressed by mistake the owner of StoryLoop opens it again.
 */
export type Whose = { madeAt: string; stories: number; /** So that somebody with no story yet can still tell. */ children: number; lastTitle: string | null; lastAt: string | null };
export type Settled =
  /** `inbox`: whoever this is has to read a letter sent to the address first (lib/app/proved.ts). */
  | { kind: "nothing" | "kept" | "locked" | "failed" | "inbox" }
  /** `password`: ended just now, so they can be told. `again`: this session went with it. */
  | { kind: "ended"; password: boolean; again: boolean }
  | { kind: "ask"; whose: Whose };

/** Nobody pays for a trap. A free week, or a payment page left half done, says nothing. */
const PAYS = new Set(["active", "past_due"]);

export async function settleAddress({ user, proof, sure = true, accessToken, mine, asks }: {
  user: User;
  /** The sign in they have just used, or "inbox": a code sent to the address was typed. */
  proof: UserIdentity | "inbox";
  /** False when somebody else's sign in of the same kind is on the account too, and it may be the one that was pressed. */
  sure?: boolean;
  accessToken: string | null | undefined;
  /** What they said, once they have been asked. */
  mine?: boolean;
  /** Whether whoever is calling can ask. The website cannot yet: there an account with something in it stays as it was. */
  asks: boolean;
}): Promise<Settled> {
  if (stamped(user, PROVED_AT) || (proof !== "inbox" && !vouchesForAddress(proof, user.email))) return { kind: "nothing" };
  try {
    const profile = await getOrCreateProfile(user);
    if ((hasLiveStripeSubscription(profile) || isAppStorePlan(profile)) && PAYS.has(profile.subscription_status ?? "")) return await keep(user);
    const whose = await whatIsInIt(user);
    if (whose.stories > 0 || whose.children > 0 || normalizePlanKey(profile.plan) !== "free" || (await holdsMore(user.id))) {
      if (!sure) return { kind: asks ? "inbox" : "nothing" };
      if (mine === true) return await keep(user);
      if (mine === false) return await lock(user, whose);
      return asks ? { kind: "ask", whose } : { kind: "nothing" };
    }
    const { password, again, failed } = await endWhatCameBefore(user, accessToken, { everybody: !sure });
    return failed ? { kind: "failed" } : { kind: "ended", password, again };
  } catch (error) {
    console.error("Whose account this is could not be settled:", error instanceof Error ? error.message : "unknown");
    return { kind: "failed" };
  }
}

/** If it cannot be written down they are asked once more another day, which is no reason to keep them out. */
async function keep(user: User): Promise<Settled> {
  await stamp(user, PROVED_AT).catch((error) => console.error("A proved address was not written down:", error instanceof Error ? error.message : "unknown"));
  return { kind: "kept" };
}

async function whatIsInIt(user: User): Promise<Whose> {
  const admin = createAdminSupabase();
  const [stories, children, last] = await Promise.all([
    counted(admin.from("stories").select("id", { count: "exact", head: true }).eq("user_id", user.id)),
    counted(admin.from("child_profiles").select("id", { count: "exact", head: true }).eq("user_id", user.id)),
    admin.from("stories").select(LIST_COLUMNS).eq("user_id", user.id).order("created_at", { ascending: false }).limit(1),
  ]);
  if (last.error) throw new Error(last.error.message);
  const story = (last.data as unknown as ListRow[] | null)?.[0];
  return { madeAt: new Date(user.created_at).toISOString(), stories, children, lastTitle: story ? listTitle(story) : null, lastAt: story ? new Date(story.created_at).toISOString() : null };
}

/**
 * Anything else they would miss although no story is saved: somebody who only drafts statements has a set their leader is
 * reading, and a leader often writes nothing. A place in a team as an educator does not count, because whoever
 * made the account can have put it there.
 */
async function holdsMore(userId: string): Promise<boolean> {
  const admin = createAdminSupabase();
  const mine = (table: string) => counted(admin.from(table).select("id", { count: "exact", head: true }).eq("user_id", userId));
  const found = await Promise.all([
    mine("daily_captures"), mine("leader_sets"),
    counted(admin.from("centre_members").select("user_id", { count: "exact", head: true }).eq("user_id", userId).eq("status", "active").in("role", ["owner", "admin"])),
  ]);
  return found.some((count) => count > 0);
}

async function lock(user: User, whose: Whose): Promise<Settled> {
  const admin = createAdminSupabase();
  // Closed first: from here no page and no route opens for it. Then the password, which as the admin signs out every device.
  const { error: open } = await admin.from("profiles").update({ is_active: false }).eq("id", user.id);
  if (open) throw new Error(open.message);
  const { error } = await admin.auth.admin.updateUserById(user.id, { password: unguessable() });
  if (error) throw error;
  await logAdminAction("account_not_theirs", "user", user.id);
  const made = new Intl.DateTimeFormat("en-NZ", { day: "numeric", month: "long", year: "numeric", timeZone: "Pacific/Auckland" }).format(new Date(whose.madeAt));
  const letters = [
    sendPlainEmail({
      to: user.email!,
      type: "account_locked",
      subject: "We have locked the StoryLoop account made with your address",
      title: "It is locked",
      preview: "You told us that you did not make it.",
      lines: [
        `You told us that the StoryLoop account made with this address on ${made} is not yours.`,
        "It is locked. Nobody can read what is in it or write in it. We will write to you here, usually within a day.",
        "If you pressed that by mistake, answer this email and we will open it again. Nothing in it was deleted.",
      ],
    }),
    sendPlainEmail({
      to: process.env.ADMIN_EMAIL?.trim() || EMAIL_REPLY_TO,
      type: "account_not_theirs",
      subject: "Somebody says a StoryLoop account made with their address is not theirs",
      title: "An account is locked",
      preview: "They have been told that you will write within a day.",
      lines: [
        `Account ${user.id}, made on ${made}, with ${whose.stories} ${whose.stories === 1 ? "story" : "stories"} in it. They have just proved that the address is theirs, and said that they did not make the account.`,
        "It is locked for everybody. They have been told that you will write to them, usually within a day.",
        "If it was a mistake, open it again under Users. If it was not, delete it, and they can start with an account of their own.",
      ],
    }),
  ];
  for (const sent of await Promise.allSettled(letters)) if (sent.status === "rejected") console.error("A locked account: a letter was not sent:", sent.reason instanceof Error ? sent.reason.message : "unknown");
  return { kind: "locked" };
}
