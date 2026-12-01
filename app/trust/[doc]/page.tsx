import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import Navbar from "@/components/landing/Navbar";
import Footer from "@/components/landing/Footer";
import PageTracker from "@/components/analytics/PageTracker";
import PrintButton from "@/components/app/PrintButton";
import { TrustCopy, TrustDocOpened } from "@/components/trust/TrustParts";
import { heldPageOn } from "@/lib/held-pages";
import { CONTACT_LINE, NOT_A_CONTRACT, TRUST_DOCUMENTS, trustDocumentBySlug } from "@/lib/trust-pack";

/** One trust document (F8, held page "trust"): print-ready, nav and buttons hidden in print. */
export function generateStaticParams() {
  return TRUST_DOCUMENTS.map((document) => ({ doc: document.slug }));
}

export const dynamicParams = false;

export async function generateMetadata({ params }: { params: Promise<{ doc: string }> }): Promise<Metadata> {
  const document = trustDocumentBySlug((await params).doc);
  if (!document) return {};
  return {
    title: { absolute: `${document.title} | StoryLoop` },
    description: document.intro,
    alternates: { canonical: `/trust/${document.slug}` },
  };
}

export default async function TrustDocumentPage({ params }: { params: Promise<{ doc: string }> }) {
  if (!heldPageOn("trust")) notFound();
  const document = trustDocumentBySlug((await params).doc);
  if (!document) notFound();
  return (
    <div className="min-h-screen bg-paper print:bg-white">
      <PageTracker />
      <TrustDocOpened doc={document.doc} />
      <div className="print:hidden"><Navbar /></div>
      <main className="pt-[68px] sm:pt-28 pb-20 print:pt-0 print:pb-0" data-testid="trust-document" data-doc={document.doc}>
        <article className="reading-shell">
          <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
            <Link href="/trust" className="text-sm text-clay-700 hover:underline">← All four documents</Link>
            <PrintButton />
          </div>
          <p className="mt-6 text-xs font-bold uppercase tracking-wider text-clay-700">StoryLoop · for a centre&apos;s records</p>
          <h1 className="mt-1 font-display text-3xl font-bold text-ink-900 sm:text-4xl">{document.title}</h1>
          <p className="mt-3 text-base leading-relaxed text-ink-700">{document.intro}</p>
          <div className="mt-8 space-y-6">
            {document.sections.map((section) => (
              <section key={section.heading} className="break-inside-avoid">
                <h2 className="font-display text-xl font-bold text-ink-900">{section.heading}</h2>
                <ul className="mt-2 list-disc space-y-1.5 pl-5 text-ink-700">
                  {section.facts.map((fact) => <li key={fact} className="leading-relaxed">{fact}</li>)}
                </ul>
                {section.notes?.map((note) => <p key={note} className="mt-2 text-sm leading-relaxed text-ink-600">{note}</p>)}
              </section>
            ))}
          </div>
          {document.template && (
            <section className="mt-8">
              <h2 className="font-display text-xl font-bold text-ink-900">The letter</h2>
              <TrustCopy doc={document.doc} template={document.template} />
              <pre className="hidden whitespace-pre-wrap font-sans text-sm leading-relaxed print:block">{document.template}</pre>
            </section>
          )}
          <p className="mt-10 text-sm leading-relaxed text-ink-600">{NOT_A_CONTRACT}</p>
          <p className="mt-2 text-sm text-ink-600">{CONTACT_LINE} Full privacy policy: storyloop.space/privacy</p>
        </article>
      </main>
      <div className="print:hidden"><Footer /></div>
    </div>
  );
}
