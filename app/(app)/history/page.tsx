import { createClient } from "@/lib/supabase/server";
import { redirectToLogin } from "@/lib/auth/login-redirect";
import Link from "next/link";
import { BookOpen, Sparkles } from "lucide-react";
import StoryHistoryItem from "@/components/app/StoryHistoryItem";
import DownloadEverything from "@/components/app/DownloadEverything";
import { getOrCreateProfile } from "@/lib/supabase/profiles";
import { latestChecksByStory } from "@/lib/story-check-server";
import { reviewsForAuthor } from "@/lib/centre-team-server";
import { getMembership } from "@/lib/centres";
import { showWhoIsWaiting, whoIsWaiting } from "@/lib/who-is-waiting";
import WhoIsWaiting from "@/components/app/WhoIsWaiting";
import RoomPartnerCard from "@/components/app/RoomPartnerCard";

export const metadata = { title: "Story history" };

export default async function HistoryPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  // A signed-out visit used to crash here (user was null). The layout's own redirect does not stop the page rendering.
  if (!user) return redirectToLogin();
  const profile = await getOrCreateProfile(user);
  const { data: stories } = await supabase
    .from("stories")
    .select("*")
    .eq("user_id", user.id)
    .order("created_at", { ascending: false });
  const checks = await latestChecksByStory(user.id);
  // What her centre's leaders said about her shared stories (18 Nov 2026). Empty for anyone not in a centre.
  const centreReviews = await reviewsForAuthor(user.id, { markSeen: true });
  const storyCount = stories?.length ?? 0;
  // 9 Dec 2026: who has not been written about lately (names and dates from her own stories only),
  // and the room-partner referral for educators who write (a centre's team is already covered).
  const waiting = whoIsWaiting(stories ?? []);
  const plan = String(profile.plan ?? "free");
  const roomPartner = storyCount >= 3 && !plan.startsWith("centre") && !(await getMembership(user.id));

  return (
    <div className="w-full max-w-none p-4 sm:p-6 md:p-8">
      <div className="flex items-center justify-between mb-7">
        <div>
          <h1 className="font-display text-3xl font-bold text-ink-900">Your stories</h1>
          <p className="text-ink-600 text-sm mt-1">{stories?.length ?? 0} stories saved · all yours to keep</p>
        </div>
        <Link href="/generate" className="btn-primary">
          <Sparkles className="w-4 h-4" /> New story
        </Link>
      </div>

      {showWhoIsWaiting(waiting, storyCount) && <WhoIsWaiting view={waiting} />}
      {roomPartner && <RoomPartnerCard />}

      <DownloadEverything count={stories?.length ?? 0} />

      {!stories?.length ? (
        <div className="card p-14 text-center">
          <BookOpen className="w-12 h-12 text-clay-300 mx-auto mb-4" />
          <p className="font-display text-lg font-bold text-ink-900 mb-1">No stories yet</p>
          <p className="text-sm text-ink-500 mb-5">Your generated stories will appear here.</p>
          <Link href="/generate" className="btn-primary">
            <Sparkles className="w-4 h-4" /> Write first story
          </Link>
        </div>
      ) : (
        <div className="space-y-4">
          {stories.map((story) => (
            <StoryHistoryItem key={story.id} story={story} plan={profile.plan ?? "free"} check={checks[story.id]} centreReview={centreReviews[story.id]} />
          ))}
        </div>
      )}
    </div>
  );
}
