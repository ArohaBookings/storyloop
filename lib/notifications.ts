/**
 * In-app notifications: the bell.
 *
 * THE RULE: a notification has to be something the educator would be glad to
 * have been told. Things that happened while they were away (a referral paid
 * out, a family opened a wall card, a centre invited them) and things coming up
 * that they can still act on (a trial ending, a term ending). Nothing that only
 * exists to bring them back, because by the time they see the bell they are
 * already here.
 *
 * THE RATE: roughly one or two a week at most, by construction rather than by
 * a throttle. Each notification has a stable id, and ids that repeat are
 * bucketed: the quiet-children note can appear at most once a fortnight, the
 * allowance note once a month, a term note once a term, a wall-card note only
 * when a milestone is crossed. Everything else is a real one-off event.
 *
 * THE PRIVACY LINE: no child's name ever appears in a notification. Counts
 * only. A bell is glanced at over a shoulder, on a shared room tablet, in a
 * screenshot sent to a colleague.
 *
 * Pure: no database, no clock. The route gathers the facts and passes `now`, so
 * every rule is tested exactly.
 */

import { hasFeatureAccess, type PlanKey } from "@/lib/plans";
import { billingDay } from "@/lib/billing-dates";
import { APP_STORE_TRIAL_LINE, appStoreNote } from "@/lib/plan-source";

export type NotificationKind = "billing" | "trial" | "referral" | "quiet" | "wall" | "term" | "allowance" | "invite" | "family" | "team" | "leader";

export type AppNotification = {
  /** Stable. Read state is keyed on it, so the same fact is never "new" twice. */
  id: string;
  kind: NotificationKind;
  title: string;
  body: string;
  href: string;
  /** When it became true. Used for ordering and "3 days ago". */
  date: string;
  urgent?: boolean;
};

/**
 * The invitation's own token, or null when this account must open it from the email instead.
 *
 * An email signup is not asked to prove its address (app/api/auth/signup), so anyone who knows an
 * invited address could make an account with it and take the seat, a leader's one included, from the
 * bell. The token is handed over only to an account that was here before the invitation was sent, or
 * one whose own address Google or Apple vouches for (23 Dec 2026, review 1): verifiedEmail is
 * lib/leader-join.ts verifiedEmailOf(). That a Google or Apple button is on the account says nothing
 * by itself: since the iPhone app one with any address can be joined to it (29 Dec 2026). Pure.
 */
export function inviteTokenFor(invite: { token: string; createdAt: string }, account: { createdAt: string | null | undefined; providers: readonly unknown[]; verifiedEmail?: string | null }): string | null {
  if (account.verifiedEmail) return invite.token;
  const made = Date.parse(account.createdAt ?? "");
  return Number.isFinite(made) && made < Date.parse(invite.createdAt) ? invite.token : null;
}

export type NotificationFacts = {
  now: Date;
  plan: PlanKey;
  subscriptionStatus: string | null;
  /** The plan is paid for through the App Store (lib/plan-source.ts): there is no card or Cancel button of ours to send them to. */
  appStore?: boolean;
  trialEndsAt: string | null;
  /**
   * For a centre's free month, which asks for no card up front: whether one
   * is on file now (null when Stripe could not say). Undefined otherwise.
   */
  trialCardOnFile?: boolean | null;
  /**
   * The trial's currency ("nzd", "aud"), so its end is named in the customer's
   * part of the world (lib/billing-dates.ts). Unknown names it in Perth time,
   * which is never later than the charge.
   */
  billingCurrency?: string | null;
  storiesThisMonth: number;
  /**
   * When the monthly count was last reset (profiles.last_reset_at). The reset
   * is a monthly job, so for the first hours of a month the count can still be
   * last month's; a count from before this month is not this month's.
   */
  usageResetAt: string | null;
  /** Null when the plan is unlimited. */
  monthlyLimit: number | null;
  referrals: Array<{ id: string; status: string; qualifiedAt: string | null; creditedAt: string | null }>;
  /** Children worth noticing on the quiet radar. Null when not computed. */
  quiet: { count: number; onHoliday: boolean } | null;
  /** Total wall-card opens across the educator's cards, and when the last was. */
  wall: { scans: number; lastScannedAt: string | null } | null;
  /** Only passed when the term calendar is known to be the educator's own. */
  term: { number: number; end: string; childrenWithNoMomentThisTerm: number | null } | null;
  /** token null: this account has not shown the address is theirs (inviteTokenFor), so the bell says where the invitation is, not what it holds. */
  invites: Array<{ id: string; centreName: string; token: string | null; createdAt: string }>;
  /**
   * Centres she was added to by her own tick when she sent her leader a check
   * (centre_members.joined_via = 'leader_tick', MERGE2 2c). She never accepted
   * an invitation, so the bell tells her once where she is and how to leave.
   */
  tickJoins?: Array<{ centreId: string; centreName: string; joinedAt: string }>;
  /** What families wrote back through a Family link and the educator has not read yet (lib/family-link.ts). */
  familyReplies?: Array<{ id: string; storyId: string | null; childName: string; at: string }>;
  /** What a leader answered in the last 30 days: a story sent by link, or a team story they read. Asked for by the iPhone app only. */
  leaderAnswers?: Array<{ id: string; storyId: string | null; at: string; /** The statements of a class, not a story. */ statements?: boolean }>;
};

export const WALL_MILESTONES = [1, 10, 25, 50, 100, 250, 500, 1000, 2500, 5000];
/** Days before a trial ends that the note appears. */
export const TRIAL_NOTICE_DAYS = 3;
/** Days before a term ends that the note appears. */
export const TERM_NOTICE_DAYS = 10;
/** How long the "you are in the team" note stays in the bell after her tick added her. */
export const TICK_JOIN_NOTICE_DAYS = 30;
/** How long "your leader answered" stays in the bell. */
export const LEADER_ANSWER_DAYS = 30;
/** The bell never shows more than this many; older ones drop off. */
export const MAX_NOTIFICATIONS = 8;

const DAY = 86_400_000;

function isoDate(date: Date) {
  return date.toISOString().slice(0, 10);
}

/** A key that changes once a fortnight, so a repeating note repeats at most that often. */
export function fortnightKey(now: Date) {
  // Fortnights counted from a fixed Monday, so the boundary is stable.
  const epoch = Date.UTC(2026, 0, 5);
  const index = Math.floor((now.getTime() - epoch) / (14 * DAY));
  return `f${index}`;
}

function startOfFortnight(now: Date) {
  const epoch = Date.UTC(2026, 0, 5);
  const index = Math.floor((now.getTime() - epoch) / (14 * DAY));
  return new Date(epoch + index * 14 * DAY);
}

function monthKey(now: Date) {
  return now.toISOString().slice(0, 7);
}

function nextMonthFirst(now: Date) {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1));
}

export function formatDay(value: string | Date, timeZone = "UTC") {
  const date = typeof value === "string" ? new Date(value.length === 10 ? `${value}T12:00:00Z` : value) : value;
  // "Friday 25 September": built from parts because en-NZ puts a comma after
  // the weekday, which reads like a list in the middle of a sentence.
  // UTC suits the date-only values; a moment (a trial's end) is read in New Zealand time.
  const parts = new Intl.DateTimeFormat("en-NZ", { weekday: "long", day: "numeric", month: "long", timeZone }).formatToParts(date);
  const part = (type: string) => parts.find((item) => item.type === type)?.value ?? "";
  return `${part("weekday")} ${part("day")} ${part("month")}`;
}

function plural(count: number, one: string, many: string) {
  return `${count} ${count === 1 ? one : many}`;
}

export function buildNotifications(facts: NotificationFacts): AppNotification[] {
  const { now } = facts;
  const out: AppNotification[] = [];

  // Billing first: the only kind that can stop someone working.
  if (facts.appStore && (facts.subscriptionStatus === "past_due" || facts.subscriptionStatus === "payment_required")) {
    const { title, body } = appStoreNote(facts.subscriptionStatus);
    out.push({
      id: `billing:${facts.subscriptionStatus === "past_due" ? "past_due" : "blocked"}:${monthKey(now)}`,
      kind: "billing",
      title: title.replace(/\.$/, ""),
      body,
      href: "/billing",
      date: now.toISOString(),
      urgent: true,
    });
  } else if (facts.subscriptionStatus === "past_due") {
    out.push({
      id: `billing:past_due:${monthKey(now)}`,
      kind: "billing",
      title: "Your last payment did not go through",
      body: "Stripe is retrying it and nothing is switched off yet. Updating your card in Billing sorts it.",
      href: "/billing",
      date: now.toISOString(),
      urgent: true,
    });
  } else if (facts.subscriptionStatus === "payment_required") {
    out.push({
      id: `billing:blocked:${monthKey(now)}`,
      kind: "billing",
      title: "Payment is needed to keep writing",
      body: "Your stories are all still here. Add a payment method in Billing to carry on.",
      href: "/billing",
      date: now.toISOString(),
      urgent: true,
    });
  }

  if (facts.subscriptionStatus === "trialing" && facts.trialEndsAt) {
    const ends = new Date(facts.trialEndsAt);
    const daysLeft = (ends.getTime() - now.getTime()) / DAY;
    if (daysLeft > 0 && daysLeft <= TRIAL_NOTICE_DAYS) {
      const noCard = facts.trialCardOnFile === false || facts.trialCardOnFile === null;
      out.push({
        id: `trial:${isoDate(ends)}`,
        kind: "trial",
        // In the customer's part of the world, as checkout, the emails and Billing name it.
        title: noCard ? `Your centre's free period ends ${billingDay(ends, facts.billingCurrency)}` : `Your free trial ends ${billingDay(ends, facts.billingCurrency)}`,
        body: noCard
          ? "Add a card from Billing to keep your team going. Otherwise it simply ends, nothing is charged, and everything stays yours."
          : facts.appStore
            ? APP_STORE_TRIAL_LINE
            : "Nothing to do if you want to keep going. If not, you can cancel from Billing before then and you will not be charged.",
        href: "/billing",
        date: new Date(ends.getTime() - TRIAL_NOTICE_DAYS * DAY).toISOString(),
      });
    }
  }

  for (const invite of facts.invites) {
    out.push({
      id: `invite:${invite.id}`,
      kind: "invite",
      title: `${invite.centreName} has invited you to their team`,
      body: invite.token
        ? "Joining shares who is writing and when, never what you wrote, unless you turn sharing on yourself."
        : "Open the invitation in your email and tap Join. If you cannot find it, ask them to send it again.",
      href: invite.token ? `/join?token=${encodeURIComponent(invite.token)}` : "/centre",
      date: invite.createdAt,
    });
  }

  for (const join of facts.tickJoins ?? []) {
    const joined = Date.parse(join.joinedAt);
    if (!Number.isFinite(joined) || now.getTime() - joined > TICK_JOIN_NOTICE_DAYS * DAY) continue;
    out.push({
      id: `team:${join.centreId}`,
      kind: "team",
      title: `You are in ${join.centreName}'s team on StoryLoop`,
      body: "You ticked the box when you asked your leader to check your work. Your drafts stay private until you share them. To leave, open My centre and tap Leave this team.",
      href: "/centre",
      date: join.joinedAt,
    });
  }

  for (const referral of facts.referrals) {
    if (referral.status === "credited" && referral.creditedAt) {
      out.push({
        id: `referral:${referral.id}:credited`,
        kind: "referral",
        title: "Someone you invited has subscribed",
        body: "Your free time has been added to your account and comes off your next bills.",
        href: "/support",
        date: referral.creditedAt,
      });
    } else if (referral.status === "earned" && referral.qualifiedAt) {
      out.push({
        id: `referral:${referral.id}:earned`,
        kind: "referral",
        title: "Someone you invited has subscribed",
        body: "Your free time is being held for you. It is applied the moment you start a plan.",
        href: "/billing",
        date: referral.qualifiedAt,
      });
    }
  }

  // One note for each answer, whatever the answer was: the words are beside the story.
  for (const answer of facts.leaderAnswers ?? []) {
    const at = Date.parse(answer.at);
    if (!Number.isFinite(at) || now.getTime() - at > LEADER_ANSWER_DAYS * DAY) continue;
    out.push({
      id: `leader:${answer.id}`,
      kind: "leader",
      title: "Your leader answered",
      body: `Their answer is beside the ${answer.statements ? "statements" : "story"} you sent.`,
      href: answer.statements ? "/statement" : answer.storyId ? `/history#${answer.storyId}` : "/history",
      date: answer.at,
    });
  }

  // A family wrote back. One note per story, newest reply first, leading to the story it answers.
  const seenStories = new Set<string>();
  for (const reply of facts.familyReplies ?? []) {
    const key = reply.storyId ?? reply.id;
    if (seenStories.has(key)) continue;
    seenStories.add(key);
    const child = reply.childName.trim().split(/\s+/)[0] || "A child";
    out.push({
      id: `family:${reply.id}`,
      kind: "family",
      title: `${child}'s family wrote back`,
      body: "They answered a story you shared. It is beside the story, with an English reading if they wrote in another language.",
      href: reply.storyId ? `/history#${reply.storyId}` : "/history",
      date: reply.at,
    });
  }

  if (facts.wall && facts.wall.scans > 0) {
    const reached = WALL_MILESTONES.filter((milestone) => facts.wall!.scans >= milestone).pop();
    if (reached) {
      out.push({
        id: `wall:${reached}`,
        kind: "wall",
        title: reached === 1 ? "A family opened one of your wall cards" : `Your wall cards have been opened ${reached} times`,
        body: "Only a count is kept. Nobody is tracked, and the page shows no names or photographs.",
        href: "/wall",
        date: facts.wall.lastScannedAt ?? now.toISOString(),
      });
    }
  }

  // Quiet children: only for plans that include the radar, so the note always
  // leads somewhere that shows which children. Never during a school holiday
  // the educator has told us they follow.
  if (facts.quiet && facts.quiet.count > 0 && !facts.quiet.onHoliday && hasFeatureAccess(facts.plan, "quietChildRadar")) {
    out.push({
      id: `quiet:${fortnightKey(now)}`,
      kind: "quiet",
      title: `${plural(facts.quiet.count, "child has", "children have")} had no moments in a while`,
      body: "Maybe a quiet week, maybe worth a look. The radar on Child profiles shows who, with no ranking.",
      href: "/children",
      date: startOfFortnight(now).toISOString(),
    });
  }

  if (facts.term) {
    const end = new Date(`${facts.term.end}T12:00:00Z`);
    const daysLeft = Math.ceil((end.getTime() - now.getTime()) / DAY);
    if (daysLeft >= 0 && daysLeft <= TERM_NOTICE_DAYS) {
      const missing = facts.term.childrenWithNoMomentThisTerm;
      out.push({
        id: `term:${facts.term.end}`,
        kind: "term",
        title: `Term ${facts.term.number} ends ${formatDay(facts.term.end)}`,
        body:
          missing && missing > 0
            ? `${plural(missing, "child has", "children have")} no moment recorded this term yet.`
            : "A good week to finish any stories you have been meaning to write.",
        href: missing && missing > 0 ? "/children" : "/today",
        date: new Date(end.getTime() - TERM_NOTICE_DAYS * DAY).toISOString(),
      });
    }
  }

  const monthStart = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1);
  const countIsThisMonths = !facts.usageResetAt || new Date(facts.usageResetAt).getTime() >= monthStart;
  if (
    facts.monthlyLimit !== null &&
    facts.monthlyLimit > 0 &&
    countIsThisMonths &&
    facts.storiesThisMonth >= facts.monthlyLimit
  ) {
    out.push({
      id: `allowance:${monthKey(now)}`,
      kind: "allowance",
      title: `You have used this month's ${facts.monthlyLimit} free stories`,
      body: `They come back on ${formatDay(nextMonthFirst(now))}. Everything you wrote is saved, and unlimited stories are on the Educator plan.`,
      href: "/billing",
      date: now.toISOString(),
    });
  }

  return out
    .sort((a, b) => Number(Boolean(b.urgent)) - Number(Boolean(a.urgent)) || b.date.localeCompare(a.date))
    .slice(0, MAX_NOTIFICATIONS);
}

/** How many of these the educator has not opened the bell to see. */
export function unseenCount(items: AppNotification[], seen: Iterable<string>) {
  const seenSet = new Set(seen);
  return items.filter((item) => !seenSet.has(item.id)).length;
}

/** The ids remembered as seen, bounded so the stored list cannot grow forever. */
export function mergeSeen(previous: unknown, ids: string[], limit = 100): string[] {
  const earlier = Array.isArray(previous) ? previous.filter((value): value is string => typeof value === "string") : [];
  const merged = [...earlier.filter((id) => !ids.includes(id)), ...ids.filter((id) => typeof id === "string" && id.length <= 200)];
  return merged.slice(-limit);
}
