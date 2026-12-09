import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import Navbar from "@/components/landing/Navbar";
import PageTracker from "@/components/analytics/PageTracker";
import Footer from "@/components/landing/Footer";
import { resourceShelves, type ResourceCard } from "@/lib/resources-hub";

export const metadata: Metadata = {
  title: "Educator Resources",
  description:
    "Source-linked practical guides for EYLF, Te Whāriki, learning stories, planning cycles, educator reflection, and responsible AI in ECE.",
  alternates: { canonical: "/resources" },
  // 9 Dec 2026: without its own, the page shared the home page's preview and address.
  openGraph: {
    title: "Educator Resources | StoryLoop",
    description: "Source-linked practical guides for EYLF, Te Whāriki, learning stories, planning cycles, educator reflection, and responsible AI in ECE.",
    url: "https://storyloop.space/resources",
    siteName: "StoryLoop",
    type: "website",
    locale: "en_AU",
  },
};

function Card({ card, track }: { card: ResourceCard; track?: string }) {
  const { href, kicker, title, description, icon: Icon, cta = "Read guide" } = card;
  return (
    <article className="card flex flex-col p-6">
      <div className="mb-5 flex h-11 w-11 items-center justify-center rounded-2xl border border-clay-200 bg-cream-100">
        <Icon className="h-5 w-5 text-clay-700" />
      </div>
      <p className="section-title mb-2">{kicker}</p>
      <h3 className="font-display text-2xl font-bold text-ink-900">{title}</h3>
      <p className="mt-3 flex-1 text-sm leading-relaxed text-ink-600">{description}</p>
      <Link href={href} className="mt-6 inline-flex min-h-[44px] items-center gap-1 text-sm font-bold text-clay-700" data-track={track}>
        {cta}
        <span className="sr-only">: {title}</span> <ArrowRight className="h-4 w-4" aria-hidden="true" />
      </Link>
    </article>
  );
}

export default function ResourcesPage() {
  const { leaders, educators } = resourceShelves();
  return (
    <div className="min-h-screen bg-paper">
      <PageTracker />
      <Navbar />
      <main className="pt-28">
        <section className="paper-texture pb-16">
          <div className="wide-shell">
            <p className="section-title mb-4">StoryLoop practice library</p>
            <h1 className="max-w-5xl font-display text-4xl font-bold tracking-tight text-ink-900 sm:text-5xl md:text-6xl">
              Practical ECE documentation guides, grounded in official sources.
            </h1>
            <p className="mt-6 max-w-3xl text-lg leading-relaxed text-ink-600">
              Built for educators who want clearer assessment, stronger curriculum links, and responsible AI support
              without generic theory or search-engine filler.
            </p>
          </div>
        </section>
        {/* B3 (9 Dec 2026): leaders and owners first, so a leader from a post lands on her shelf (#leaders). */}
        <section id="leaders" aria-labelledby="leaders-title" className="scroll-mt-24 pt-16" data-testid="resources-leaders">
          <div className="wide-shell">
            <h2 id="leaders-title" className="font-display text-3xl font-bold text-ink-900">For leaders and owners</h2>
            <p className="mt-2 max-w-3xl text-base leading-relaxed text-ink-600">
              The policy your team follows, how to check a story, what to have ready for a review, and how to look at StoryLoop for a whole centre.
            </p>
            <div className="mt-8 grid gap-5 md:grid-cols-3">
              {leaders.map((card) => (
                <Card key={card.href} card={card} track={`resources_leaders_${card.href.slice(1).replace(/-/g, "_")}`} />
              ))}
            </div>
          </div>
        </section>
        <section id="educators" aria-labelledby="educators-title" className="scroll-mt-24 py-16" data-testid="resources-educators">
          <div className="wide-shell">
            <h2 id="educators-title" className="font-display text-3xl font-bold text-ink-900">For educators who write</h2>
            <div className="mt-8 grid gap-5 md:grid-cols-3">
              {educators.map((card) => (
                <Card key={card.href} card={card} />
              ))}
            </div>
          </div>
        </section>
      </main>
      <Footer />
    </div>
  );
}
