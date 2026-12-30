import type { Metadata } from "next";
import AppWords from "@/components/legal/AppWords";

/** The iPhone app's own words. The website's page (/terms) is the one for search. */
export const metadata: Metadata = { title: "Terms for the StoryLoop app", alternates: { canonical: "/app/terms" }, robots: { index: false, follow: false } };

export default function TermsForTheApp() {
  return <AppWords page="terms" />;
}
