import type { Metadata } from "next";
import TermsPage from "@/app/terms/page";
import PlainCopy from "@/components/legal/PlainCopy";

/** The website's page is the one for search; this is the same words for the iPhone app. */
export const metadata: Metadata = { title: "Terms of Service", alternates: { canonical: "/terms" }, robots: { index: false, follow: false } };

export default function TermsForTheApp() {
  return (
    <PlainCopy page={TermsPage()}>
      <p>If you start a plan in the app, Apple takes the payment through your Apple account. It renews every month until you stop it in Settings on your iPhone: tap your name, then Subscriptions. Stop it at least a day before it renews. If it began with a free week, stop it at least a day before that ends and you will not be charged.</p>
      <p>Only Apple can change, stop or refund a payment Apple took. You ask Apple for a refund at reportaproblem.apple.com. A plan you pay for on our website is separate, and the part about subscriptions above is about that one.</p>
      <p>You can delete your account in the app: open Me, then Delete my account. It happens at once and cannot be undone. It does not stop a plan you pay Apple for, so stop that as well.</p>
      <p className="text-sm text-ink-500">This part was added on 29 December 2026.</p>
    </PlainCopy>
  );
}
