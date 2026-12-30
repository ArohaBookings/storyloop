import { createAdminSupabase } from "@/lib/supabase/admin";
import { loadCare, type Care } from "@/lib/care-server";
import { childrenIn, regularFree, type RegularStory } from "@/lib/regular-free";
import { thanksDue, thanksLine } from "@/lib/thanks";
import { getMonthlyStoryLimit } from "@/lib/story-limits";
import { normalizePlanKey } from "@/lib/plans";
import { formatDay } from "@/lib/notifications";
import { EDUCATOR_THANKS_ON, WRITING_DAY_ON } from "@/lib/build-switches";
import { NOTHING_AFTER, WAVED_FOR_DAYS, type AfterStoryAnswer } from "@/lib/after-story";

export type AfterProfile = {
  plan?: string | null;
  subscription_status?: string | null;
  stories_this_month?: number | null;
  monthly_story_limit_override?: number | null;
  applied_access_code?: string | null;
  last_reset_at?: string | null;
  /** Set when the plan comes from their centre. */
  plan_via_centre?: unknown;
};

/** The first of next month, when the free stories come back. */
export function freeAgain(now: Date): string {
  return formatDay(new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1))).replace(/^\w+ /, "");
}

/** Everything due for this educator now. Never throws: nothing due is the safe answer. */
export async function whatIsDue(userId: string, profile: AfterProfile, now = new Date()): Promise<{ answer: AfterStoryAnswer; care: Care | null }> {
  try {
    const [care, { data, error }] = await Promise.all([
      loadCare(userId),
      createAdminSupabase().from("stories").select("created_at, child_id, child_name").eq("user_id", userId).order("created_at", { ascending: false }).limit(1000),
    ]);
    if (!care || error) return { answer: NOTHING_AFTER, care };
    const stories = (data ?? []) as RegularStory[];
    const plan = normalizePlanKey(profile.plan);
    const limit = getMonthlyStoryLimit(profile);
    const ordinaryFree = EDUCATOR_THANKS_ON && plan === "free" && !profile.plan_via_centre && !profile.applied_access_code && limit !== null && !profile.monthly_story_limit_override;
    // The month's count can still be last month's for the first hours of a month (lib/notifications.ts usageResetAt).
    const monthStart = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1);
    const used = profile.last_reset_at && Date.parse(profile.last_reset_at) < monthStart ? 0 : profile.stories_this_month ?? 0;
    const regular = regularFree({ stories, ordinaryFree, monthlyLimit: limit ?? 0, storiesThisMonth: used, askedOn: care.regular_asked_on, now });
    const mark = EDUCATOR_THANKS_ON ? thanksDue(stories.length, care.thanks) : null;
    const waved = care.writing_waved_at ? now.getTime() - Date.parse(care.writing_waved_at) < WAVED_FOR_DAYS * 86_400_000 : false;
    return {
      care,
      answer: {
        regular: regular && { ...regular, again: freeAgain(now) },
        atFreeLimit: ordinaryFree && used >= (limit ?? Infinity),
        ordinaryFree,
        // Paying educators first (plan/DECISIONS.md): everyone else finds it on the dashboard.
        offerWritingDay: WRITING_DAY_ON && plan !== "free" && !care.writing_day && !waved && stories.length > 0,
        thanks: mark ? { mark, line: thanksLine(stories.length, childrenIn(stories)) } : null,
      },
    };
  } catch (error) {
    console.error("After-story facts skipped:", error instanceof Error ? error.message : "unknown");
    return { answer: NOTHING_AFTER, care: null };
  }
}
