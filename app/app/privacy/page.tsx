import type { Metadata } from "next";
import PrivacyPage from "@/app/privacy/page";
import PlainCopy from "@/components/legal/PlainCopy";

/** The website's page is the one for search; this is the same words for the iPhone app. */
export const metadata: Metadata = { title: "Privacy Policy", alternates: { canonical: "/privacy" }, robots: { index: false, follow: false } };

export default function PrivacyForTheApp() {
  return (
    <PlainCopy page={PrivacyPage()}>
      <p>If you start a plan in the app, Apple takes the payment. Apple tells us which plan it is, the price, the country of your App Store, when it began and when it ends or renews, and a number for the purchase. We never see your card.</p>
      <p>If you sign in with Apple, Apple gives us your email address, or a private one that forwards to you if you choose to hide yours, and your name the first time, if you let it.</p>
      <p>If you report a problem, we keep what you write, with your account if you are signed in. Without an account we do not know who wrote it.</p>
      <p>You can delete your account in the app: open Me, then Delete my account. Your stories, the children you added, everything else you saved and your sign in are deleted straight away. If you set up a centre, its team closes too. We keep the amounts that were paid, without your name, and Stripe keeps its own record of payments made on our website, because tax law asks for it. If you had asked us not to email you, your address stays on that list, so that we never do.</p>
      <p className="text-sm text-ink-500">This part was added on 29 December 2026.</p>
    </PlainCopy>
  );
}
