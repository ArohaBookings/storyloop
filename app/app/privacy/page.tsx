import type { Metadata } from "next";
import AppWords from "@/components/legal/AppWords";

/** The iPhone app's own words. The website's page (/privacy) is the one for search. */
export const metadata: Metadata = { title: "Privacy for the StoryLoop app", alternates: { canonical: "/app/privacy" }, robots: { index: false, follow: false } };

export default function PrivacyForTheApp() {
  return <AppWords page="privacy" />;
}
