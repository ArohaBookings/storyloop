import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { FileText } from "lucide-react";
import Navbar from "@/components/landing/Navbar";
import Footer from "@/components/landing/Footer";
import PageTracker from "@/components/analytics/PageTracker";
import { heldPageOn } from "@/lib/held-pages";
import { CONTACT_LINE, NOT_A_CONTRACT, TRUST_DOCUMENTS } from "@/lib/trust-pack";

/**
 * /trust (F8, 3 Dec 2026, held page "trust", OFF until Leo has read the four
 * documents): one page for a centre owner with four print-ready documents
 * (lib/trust-pack.ts). Off: 404, not in the sitemap or llms.txt, nothing links
 * to it.
 */
export const metadata: Metadata = {
  title: { absolute: "StoryLoop for centre owners: privacy, security and a letter to families" },
  description: "Four short documents for a centre's records: how StoryLoop handles information, a privacy summary, a security summary and a letter to families.",
  alternates: { canonical: "/trust" },
  robots: { index: true, follow: true },
};

export default function TrustPage() {
  if (!heldPageOn("trust")) notFound();
  return (
    <div className="min-h-screen bg-paper">
      <PageTracker />
      <Navbar />
      <main className="pt-[68px] sm:pt-28 pb-20" data-testid="trust-page">
        <div className="reading-shell">
          <p className="text-xs font-bold uppercase tracking-wider text-clay-700">For centre owners, managers and boards</p>
          <h1 className="mt-2 font-display text-3xl font-bold text-ink-900 sm:text-5xl">The paperwork, ready to print</h1>
          <p className="mt-3 text-base leading-relaxed text-ink-600">
            Four short documents for your centre&apos;s records. Open one, then print it or save it as a PDF from your browser.
          </p>
          <div className="mt-8 grid gap-4 sm:grid-cols-2">
            {TRUST_DOCUMENTS.map((document) => (
              <Link key={document.doc} href={`/trust/${document.slug}`} className="card block p-5 hover:border-clay-300" data-testid="trust-card">
                <FileText className="h-5 w-5 text-clay-700" aria-hidden="true" />
                <h2 className="mt-2 font-display text-lg font-bold text-ink-900">{document.title}</h2>
                <ul className="mt-2 space-y-1 text-sm leading-relaxed text-ink-600">
                  {document.summary.map((line) => <li key={line}>{line}</li>)}
                </ul>
                <span className="mt-3 inline-block text-sm font-semibold text-clay-700 underline underline-offset-2">Open and print</span>
              </Link>
            ))}
          </div>
          <p className="mt-8 text-sm leading-relaxed text-ink-600">{NOT_A_CONTRACT}</p>
          <p className="mt-2 text-sm text-ink-600">{CONTACT_LINE} The full <Link href="/privacy" className="underline">privacy policy</Link> and the <Link href="/data-sheet" className="underline">one-page data sheet</Link> are here too.</p>
        </div>
      </main>
      <Footer />
    </div>
  );
}
