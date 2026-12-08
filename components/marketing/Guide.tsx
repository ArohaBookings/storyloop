import Image from "next/image";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import Navbar from "@/components/landing/Navbar";
import Footer from "@/components/landing/Footer";
import PageTracker from "@/components/analytics/PageTracker";

/**
 * The shared frame for StoryLoop's guides and "who it is for" pages: a
 * question-shaped title, the direct answer straight underneath (what an answer
 * engine quotes and what a skimming reader needs), a visible "updated" date,
 * then sections, the real prices, and where to go next.
 */

export const GUIDE_UPDATED = "24 September 2026";

export function GuidePage({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen overflow-x-hidden bg-paper">
      <PageTracker />
      <Navbar />
      <main>{children}</main>
      <Footer />
    </div>
  );
}

export function GuideHero({
  kicker,
  title,
  answer,
  image,
  imageAlt,
  imagePosition = "center",
  updated = GUIDE_UPDATED,
  tryNote = false,
  children,
}: {
  kicker: string;
  title: React.ReactNode;
  answer: React.ReactNode;
  image?: string;
  imageAlt?: string;
  imagePosition?: string;
  /** A page whose facts were checked on a different day (prices, say) shows that date. */
  updated?: string;
  /**
   * Show "Try it on your own note" on the first screen, jumping to the page's
   * demo (#try). Only for pages that render GuideProof or InternationalTry.
   * These heroes had no button at all, and the demo sat several screens down.
   */
  tryNote?: boolean;
  children?: React.ReactNode;
}) {
  return (
    <section id="guide-hero" className="border-b border-clay-100 bg-cream-50 pb-12 pt-28 md:pb-16 md:pt-32">
      <div className={`wide-shell grid gap-10 ${image ? "lg:grid-cols-[1.05fr_0.95fr] lg:items-center" : ""}`}>
        <div className="min-w-0">
          <p className="section-title mb-3">{kicker}</p>
          <h1 className="max-w-4xl font-display text-4xl font-bold leading-[1.08] tracking-tight text-ink-900 text-balance md:text-5xl">
            {title}
          </h1>
          <div className="mt-5 max-w-3xl text-lg leading-relaxed text-ink-700">{answer}</div>
          {tryNote && (
            <a href="#try" className="btn-primary mt-6 inline-flex justify-center" data-track="guide_hero_try">
              Turn a note into a learning story, no signup
            </a>
          )}
          <p className="mt-4 text-sm text-ink-500">Updated {updated} · StoryLoop, Ōtautahi Christchurch</p>
          {children}
        </div>
        {image && (
          <div className="relative aspect-[3/2] overflow-hidden rounded-3xl border border-clay-100 shadow-[0_30px_60px_-35px_rgba(74,52,34,0.55)]">
            <Image src={image} alt={imageAlt ?? ""} fill priority sizes="(min-width: 1024px) 45vw, 100vw" className="object-cover" style={{ objectPosition: imagePosition }} />
          </div>
        )}
      </div>
    </section>
  );
}

export function GuideSection({
  id,
  title,
  kicker,
  tone = "plain",
  children,
}: {
  id: string;
  title: React.ReactNode;
  kicker?: string;
  tone?: "plain" | "white" | "cream";
  children: React.ReactNode;
}) {
  const ground = tone === "white" ? "border-y border-clay-100 bg-white" : tone === "cream" ? "border-y border-clay-100 bg-cream-50/70" : "";
  return (
    // scroll-mt: a link to a section (/for-families#tell-your-centre) lands below the fixed navbar, not under it.
    <section id={id} className={`${ground} scroll-mt-16 py-14 md:py-20`}>
      <div className="wide-shell grid gap-8 lg:grid-cols-[0.75fr_1.25fr] lg:gap-14">
        <div className="min-w-0">
          {kicker && <p className="section-title mb-3">{kicker}</p>}
          <h2 className="font-display text-3xl font-bold leading-tight text-ink-900 text-balance md:text-4xl">{title}</h2>
        </div>
        <div className="min-w-0 space-y-5 text-base leading-relaxed text-ink-700 [&_strong]:text-ink-900">{children}</div>
      </div>
    </section>
  );
}

export function GuideFigure({ src, alt, caption, position = "center" }: { src: string; alt: string; caption: React.ReactNode; position?: string }) {
  return (
    <figure className="overflow-hidden rounded-3xl border border-clay-100 bg-white">
      <div className="relative aspect-[3/2]">
        <Image src={src} alt={alt} fill sizes="(min-width: 1024px) 55vw, 100vw" className="object-cover" style={{ objectPosition: position }} />
      </div>
      <figcaption className="px-5 py-3 text-sm leading-relaxed text-ink-600">{caption}</figcaption>
    </figure>
  );
}

export function GuideFaq({ items }: { items: { q: string; a: React.ReactNode }[] }) {
  return (
    <div className="divide-y divide-clay-100 rounded-3xl border border-clay-100 bg-white">
      {items.map((item) => (
        <details key={item.q} className="group px-5 py-4 [&_summary::-webkit-details-marker]:hidden">
          <summary className="flex cursor-pointer list-none items-start justify-between gap-4 font-display text-lg font-bold text-ink-900">
            {item.q}
            <span className="mt-1 flex-none text-clay-600 transition-transform group-open:rotate-45" aria-hidden="true">+</span>
          </summary>
          <div className="mt-2 text-base leading-relaxed text-ink-700">{item.a}</div>
        </details>
      ))}
    </div>
  );
}

/** The real prices, on every guide: answer engines and people both want them. */
export function GuideCta({ heading = "Try it on your own note" }: { heading?: string }) {
  return (
    <section id="get-started" className="py-14 md:py-20">
      <div className="wide-shell">
        <div className="grid gap-8 rounded-[2rem] bg-ink-900 p-8 text-paper md:p-12 lg:grid-cols-[1.2fr_0.8fr] lg:items-center">
          <div>
            <h2 className="font-display text-3xl font-bold leading-tight text-balance md:text-4xl">{heading}</h2>
            <ul className="mt-5 space-y-2 text-base leading-relaxed text-cream-100">
              <li><strong className="text-paper">Free forever:</strong> 3 stories a month, no card.</li>
              <li><strong className="text-paper">Educator:</strong> unlimited stories, NZ$21 or A$19 a month, after a 7-day free trial.</li>
              <li><strong className="text-paper">Educator Pro:</strong> NZ$33 or A$29 a month, with child profiles, family translation and unlimited Quill.</li>
              <li><strong className="text-paper">Centres:</strong> one price for the team, from NZ$109 or A$99 a month for 10 educators.</li>
            </ul>
          </div>
          <div className="flex flex-col gap-3 sm:flex-row lg:flex-col">
            <Link href="/signup" className="inline-flex min-h-12 items-center justify-center gap-2 rounded-full bg-cream-100 px-6 text-base font-semibold text-ink-900 transition-colors hover:bg-paper">
              Start free <ArrowRight className="h-4 w-4" />
            </Link>
            <Link href="/examples" className="inline-flex min-h-12 items-center justify-center rounded-full border border-cream-200/40 px-6 text-base font-semibold text-paper transition-colors hover:border-cream-100">
              Read 12 real drafts first
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}

/** Official sources behind a guide, shown as links (answer engines weigh cited sources). */
export function GuideSources({ sources }: { sources: { label: string; url: string }[] }) {
  return (
    <section id="sources" className="py-10">
      <div className="wide-shell">
        <h2 className="text-sm font-bold uppercase tracking-wider text-ink-500">Sources</h2>
        <ul className="mt-3 space-y-1.5 text-base">
          {sources.map((source) => (
            <li key={source.url}>
              <a href={source.url} target="_blank" rel="noopener noreferrer" className="text-clay-700 underline decoration-clay-300 underline-offset-4 hover:text-clay-900">
                {source.label}
              </a>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

export function RelatedGuides({ links }: { links: { href: string; title: string; body: string }[] }) {
  return (
    <section id="related" className="border-t border-clay-100 bg-cream-50/60 py-14">
      <div className="wide-shell">
        <h2 className="font-display text-2xl font-bold text-ink-900">Keep reading</h2>
        <ul className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {links.map((link) => (
            <li key={link.href}>
              <Link href={link.href} className="group flex h-full flex-col rounded-3xl border border-clay-100 bg-paper p-5 transition-colors hover:border-clay-300">
                <span className="font-display text-lg font-bold text-ink-900 group-hover:text-clay-800">{link.title}</span>
                <span className="mt-1.5 text-sm leading-relaxed text-ink-600">{link.body}</span>
                <span className="mt-auto inline-flex items-center gap-1 pt-3 text-sm font-semibold text-clay-700">
                  Read <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

export const RELATED = {
  whatIs: { href: "/what-is-a-learning-story", title: "What is a learning story?", body: "Where they came from, the three parts, and how they differ from an observation." },
  eylf: { href: "/eylf-learning-outcomes", title: "The 5 EYLF learning outcomes", body: "All 20 V2.0 sub-outcomes in plain English, with what each looks like in play." },
  template: { href: "/learning-story-template", title: "Learning story template", body: "Te Whāriki and EYLF versions to print as a PDF or copy into Word or the app your centre uses." },
  examples: { href: "/examples", title: "Learning story examples", body: "12 real notes and the drafts StoryLoop wrote from them, unedited." },
  accuracy: { href: "/accuracy", title: "The accuracy report", body: "How every draft is tested, and what we are still improving." },
  safety: { href: "/safety", title: "Children's information and AI", body: "Where information goes, what the AI can and cannot do with it, and your choices." },
  generator: { href: "/learning-story-generator", title: "The learning story generator", body: "A quick note in, a full learning story out, with Te Whāriki or EYLF V2.0 links." },
  educators: { href: "/for-educators", title: "For educators", body: "From a quick note after play to a finished story, before you leave." },
  families: { href: "/for-families", title: "For families", body: "What you will see, in plain words and your own language." },
  centres: { href: "/for-centres", title: "For centres", body: "One price for the whole team, and consistent documentation." },
  eylfPrinciples: { href: "/eylf-principles-and-practices", title: "EYLF principles and practices", body: "All 8 principles and 7 practices of V2.0, in plain English." },
  eylfObservations: { href: "/eylf-observation-examples", title: "EYLF observation examples", body: "Six notes, the observations written from them and the V2.0 link for each." },
  auExamples: { href: "/learning-story-examples-eylf", title: "EYLF learning story examples", body: "Six stories from a baby to a four year old, each with the EYLF V2.0 outcome it shows." },
  nzExamples: { href: "/learning-story-examples-nz", title: "NZ learning story examples", body: "Six stories from an infant to a four year old, each with its Te Whāriki learning outcome." },
  observation: { href: "/observation-methods-early-childhood", title: "Observation methods", body: "Anecdotal and running records, jottings, learning stories: which to use when." },
  teWhPrinciples: { href: "/te-whariki-principles", title: "The 4 Te Whāriki principles", body: "Whakamana, Kotahitanga, Whānau tangata and Ngā hononga, in plain English." },
  teWhariki: { href: "/te-whariki-learning-outcomes-guide", title: "Te Whāriki learning outcomes", body: "All 20 learning outcomes by strand, and how a story links to them honestly." },
  eylfV2: { href: "/eylf-v2-changes", title: "What changed in EYLF V2.0", body: "Three new principles, seven practices, and the reworded sub-outcomes." },
  teWhPdf: { href: "/te-whariki-pdf", title: "The Te Whāriki PDF", body: "Where to download the official 2017 document, and what is on which page." },
  // Guides served by app/[slug], linked from each other so a reader (and a
  // crawler) can move through a topic instead of bouncing back to search.
  strands: { href: "/blog/te-whariki-strands-plain-english", title: "The 5 Te Whāriki strands", body: "Mana atua to Mana aotūroa, in plain English, with what each looks like in play." },
  teWhStories: { href: "/te-whariki-learning-stories", title: "Te Whāriki learning stories", body: "How a story links to strands and outcomes honestly, with a real example." },
  eylfStories: { href: "/eylf-learning-stories", title: "EYLF learning stories", body: "Writing V2.0 learning stories that link outcomes to what actually happened." },
  planning: { href: "/eylf-planning-cycle", title: "The EYLF planning cycle", body: "From observation to response, without more paperwork." },
  intentional: { href: "/intentional-teaching", title: "Intentional teaching", body: "Everyday strategies, with examples for babies, toddlers and preschoolers." },
  reflection: { href: "/critical-reflection-early-childhood", title: "Critical reflection", body: "Three examples, a filled-in template and the NQS 1.3.2 evidence list." },
  nqs13: { href: "/nqs-standard-1-3-assessment-and-planning", title: "NQS Standard 1.3", body: "What assessors look for in assessment and planning, element by element." },
  nqs: { href: "/nqs-standards", title: "The NQS in plain words (2026)", body: "All 7 quality areas, 15 standards and 40 elements, and what changed for child safety." },
  transition: { href: "/transition-to-school-statement", title: "Transition to school statements", body: "What Victoria, NSW and Queensland ask for, with example wording." },
  tlds: { href: "/tlds-examples", title: "TLDS examples", body: "Each section of Victoria's statement, with wording you can adapt." },
  nswTransition: { href: "/nsw-transition-to-school-statement", title: "NSW Transition to School Statement", body: "Each section of the digital statement, with example wording for every outcome." },
  qldTransition: { href: "/qld-kindergarten-transition-statement", title: "QLD kindergarten transition statement", body: "Consent forms, the KTS app and the five QKLG areas, with example wording." },
  consent: { href: "/transition-statement-consent-form", title: "Transition statement consent forms", body: "The NSW form, Queensland forms 1 and 2, and Victoria's opt-out, explained." },
  endOfYear: { href: "/end-of-year-learning-summary", title: "End of year learning summaries", body: "Example paragraphs for the EYLF and Te Whāriki, and a simple structure." },
  summative: { href: "/summative-assessment-examples", title: "Summative assessment examples", body: "Three worked examples built from dated observations, outcome by outcome." },
  preschoolExamples: { href: "/learning-story-examples-preschool", title: "Learning story examples, ages 3 to 5", body: "Real preschool notes and the drafts written from them." },
  nextSteps: { href: "/learning-story-next-steps-examples", title: "Next steps examples", body: "12 real “where to next” sections, and why each one works." },
  howLong: { href: "/how-long-should-a-learning-story-take", title: "How long should a story take?", body: "Why the blank page costs more than the writing, and what to do about it." },
  // The questions the November 2026 features answer (lib/seo-pages-2026-11.ts).
  familyLanguages: { href: "/learning-stories-in-family-languages", title: "Stories in a family's language", body: "What to translate, what never to translate, and how families can write back." },
  secondLanguage: { href: "/writing-learning-stories-english-second-language", title: "Writing in a second language", body: "Start in the language you think in, then get it into English you can stand behind." },
  leaderCheck: { href: "/how-to-check-a-learning-story", title: "How to check a learning story", body: "Five questions a leader can ask in two minutes, and feedback that helps." },
  // The pages for the people who buy (lib/buyer-pages.ts, 18 Nov 2026), linked from the free guides nearest each.
  aiEducators: { href: "/ai-for-early-childhood-educators", title: "AI for early childhood educators", body: "What helps, what never goes in, and how to keep your own voice." },
  aiObservations: { href: "/ai-childcare-observations", title: "AI childcare observations", body: "A jotting in, an EYLF V2.0 learning story out, with the reason for each outcome link." },
  leaderChecklist: { href: "/educational-leader-checklist", title: "Educational leader checklist", body: "What to check each week, month and term, in two minutes a story." },
  workload: { href: "/documentation-workload-early-childhood", title: "Documentation workload", body: "Getting documentation out of your team's evenings, and what a centre can change this term." },
  askCentre: { href: "/ask-your-centre", title: "Ask your centre", body: "A short message a family can send their centre about learning stories." },
  aiPolicyNz: { href: "/ai-policy-nz-early-childhood", title: "An AI policy for NZ services", body: "A free AI policy for your service in Aotearoa, ready in ten minutes." },
  assessment: { href: "/assessment-and-rating-evidence", title: "Assessment and rating", body: "What the assessor reads in Quality Area 1, and the evidence to have ready." },
  exceeding: { href: "/exceeding-nqs-documentation", title: "Exceeding the NQS", body: "The three themes, and what your documentation has to show." },
  // 13 Nov 2026: the first story for a new child (lib/seo-pages-2026-11.ts).
  // 3 Dec 2026 (F12, F13): leader and director pages, dropped by liveLinks while their switch is off.
  eroEvaluation: { href: "/ero-internal-evaluation", title: "ERO internal evaluation", body: "The five steps ERO describes, with your team's stories as the evidence." },
  choosingSoftware: { href: "/choosing-documentation-software", title: "Choosing documentation software", body: "Eight questions to ask any provider before your centre signs up." },
  firstStory: { href: "/first-learning-story-of-the-year", title: "A new child's first learning story", body: "Six settling-in stories from a baby to a four year old, and what to ask families first." },
  // 9 Dec 2026 (BUILD-PLAN-2 A1): held page "professional-growth-cycle-evidence"; liveLinks drops it while off.
  pgcEvidence: { href: "/professional-growth-cycle-evidence", title: "Professional Growth Cycle evidence", body: "What the Teaching Council says about evidence, and a learning story you already wrote as the start of a conversation." },
  // 18 Nov 2026: learning stories in school age care (lib/seo-pages-2026-11.ts).
  mtop: { href: "/mtop-learning-stories", title: "My Time, Our Place learning stories", body: "Six OSHC and vacation care stories for 5 to 11 year olds, with the MTOP outcome." },
} as const;

export type RelatedKey = keyof typeof RELATED;
