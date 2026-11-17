import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, BookOpen, FileCheck, School, ShieldCheck } from "lucide-react";
import Navbar from "@/components/landing/Navbar";
import PageTracker from "@/components/analytics/PageTracker";
import Footer from "@/components/landing/Footer";

export const metadata: Metadata = {
  title: "Educator Resources",
  description:
    "Source-linked practical guides for EYLF, Te Whāriki, learning stories, planning cycles, educator reflection, and responsible AI in ECE.",
  alternates: { canonical: "/resources" },
};

const GUIDES = [
  {
    href: "/what-is-a-learning-story",
    kicker: "Every educator · New",
    title: "What is a learning story?",
    description: "Notice, recognise, respond; where learning stories came from; how they differ from an observation; and a real example.",
    icon: BookOpen,
  },
  {
    href: "/learning-story-template",
    kicker: "Every educator · Free template",
    title: "Learning story template",
    description: "Te Whāriki and EYLF versions with a prompt under every heading, to copy into Word, Canva or the app your centre uses.",
    icon: BookOpen,
  },
  {
    href: "/learning-story-next-steps-examples",
    kicker: "Every educator · New",
    title: "Next steps: 12 real examples",
    description: "Real 'where to next' sections from babies to five year olds, for Te Whāriki and the EYLF, and what makes each one useful.",
    icon: BookOpen,
  },
  {
    href: "/learning-story-examples-preschool",
    kicker: "Every educator · New",
    title: "Learning story examples, 3 to 5 years",
    description: "Seven real notes and drafts, from waiata to marble runs, with the curriculum link and what makes each one strong.",
    icon: BookOpen,
  },
  {
    href: "/eylf-learning-outcomes",
    kicker: "Australia · New",
    title: "The 5 EYLF learning outcomes (V2.0)",
    description: "All 20 sub-outcomes in the framework's own words, with what each looks like in play.",
    icon: BookOpen,
  },
  {
    href: "/eylf-principles-and-practices",
    kicker: "Australia · New",
    title: "EYLF V2.0 principles and practices",
    description: "All 8 principles and 7 practices in plain English, and why older lists still say 5 and 8.",
    icon: BookOpen,
  },
  {
    href: "/eylf-v2-changes",
    kicker: "Australia · New",
    title: "What changed in EYLF V2.0",
    description: "Three new principles, seven practices instead of eight, reworded sub-outcomes, and the dates, checked against ACECQA.",
    icon: BookOpen,
  },
  {
    href: "/critical-reflection-early-childhood",
    kicker: "Every educator · New",
    title: "Critical reflection in childcare",
    description: "What makes reflection critical, three short examples, a filled-in template and the evidence assessors look for under NQS element 1.3.2.",
    icon: BookOpen,
  },
  {
    href: "/intentional-teaching",
    kicker: "Every educator · New",
    title: "Intentional teaching strategies",
    description: "Purposeful, not scripted: strategies, examples for babies to preschoolers, and how to show it in a story.",
    icon: BookOpen,
  },
  {
    href: "/observation-methods-early-childhood",
    kicker: "Every educator · New",
    title: "Observation methods, with examples",
    description: "Jottings, anecdotal and running records, learning stories, photos and samples: what each is for.",
    icon: BookOpen,
  },
  {
    href: "/te-whariki-principles",
    kicker: "Aotearoa · New",
    title: "The 4 Te Whāriki principles",
    description: "Whakamana, Kotahitanga, Whānau tangata and Ngā hononga in plain English, and how they weave with the strands.",
    icon: BookOpen,
  },
  {
    href: "/te-whariki-learning-outcomes-guide",
    kicker: "Aotearoa · New",
    title: "Te Whāriki learning outcomes, all 20",
    description: "Every learning outcome in English and te reo Māori, by strand, with a page for each of the five strands.",
    icon: BookOpen,
  },
  {
    href: "/learning-story-examples-eylf",
    kicker: "Australia · New",
    title: "EYLF learning story examples",
    description: "Six stories from a baby to a four year old: the note, the story, the EYLF V2.0 outcome it shows and what comes next.",
    icon: FileCheck,
  },
  {
    href: "/learning-story-examples-nz",
    kicker: "Aotearoa · New",
    title: "NZ learning story examples",
    description: "Six stories from an infant to a four year old: the note, the story, the Te Whāriki learning outcome and what comes next.",
    icon: FileCheck,
  },
  {
    href: "/first-learning-story-of-the-year",
    kicker: "Australia and Aotearoa · New",
    title: "A new child's first learning story",
    description: "Six settling-in stories from a baby to a four year old, what to ask families before day one, and what to leave out.",
    icon: FileCheck,
  },
  {
    href: "/mtop-learning-stories",
    kicker: "Australia · OSHC · New",
    title: "My Time, Our Place learning stories",
    description: "Six school age care stories from a Prep child to an 11 year old, each with the MTOP V2.0 outcome and the child's own words.",
    icon: FileCheck,
  },
  {
    href: "/te-whariki-pdf",
    kicker: "Aotearoa · New",
    title: "The Te Whāriki PDF, page by page",
    description: "Where to download the official 2017 document, and which page has the principles, strands and outcomes.",
    icon: BookOpen,
  },
  {
    href: "/ero-early-childhood-regulation-2026",
    kicker: "Owners · Aotearoa · New",
    title: "ERO now regulates early childhood",
    description: "From 1 September 2026 ERO licenses and reviews you, after April's rewrite of the licensing criteria. What changed, and how to keep documentation ready.",
    icon: ShieldCheck,
  },
  {
    href: "/acecqa-documentation-guidance",
    kicker: "Approved providers · Australia",
    title: "What ACECQA says you do not have to document",
    description: "No quotas per child, no photo on every record, no outcome codes on every observation. What the law requires, and what ACECQA calls misconceptions.",
    icon: BookOpen,
  },
  {
    href: "/assessment-and-rating-evidence",
    kicker: "Directors · A&R visit",
    title: "The evidence to have ready",
    description: "Regulatory authorities generally give one to five days' notice. What Standard 1.3 evidence to have ready, and the gaps that surface under time pressure.",
    icon: FileCheck,
  },
  {
    href: "/transition-to-school-statement",
    kicker: "Term 4",
    title: "Transition to school statements",
    description: "Example wording, what Victoria, NSW and Queensland ask for, how Aotearoa differs, and how to have the evidence ready.",
    icon: School,
  },
  {
    href: "/tlds-examples",
    kicker: "Victoria · Term 4",
    title: "TLDS examples",
    description: "What each section of the Transition Learning and Development Statement asks for, with intentional teaching strategies for all five outcomes.",
    icon: School,
  },
  {
    href: "/nsw-transition-to-school-statement",
    kicker: "NSW · Term 4",
    title: "NSW Transition to School Statement",
    description: "Each section of the digital statement, example wording for every EYLF outcome, and a draft of yours from your notes.",
    icon: School,
  },
  {
    href: "/qld-kindergarten-transition-statement",
    kicker: "Queensland · November",
    title: "QLD kindergarten transition statement",
    description: "Consent forms 1 and 2, the KTS app, the five QKLG areas with example wording, and a draft of yours from your notes.",
    icon: School,
  },
  {
    href: "/transition-statement-consent-form",
    kicker: "NSW · QLD · VIC",
    title: "Transition statement consent forms",
    description: "What the NSW form and Queensland forms 1 and 2 ask families, Victoria's opt-out, and what to do when a form has not come back.",
    icon: School,
  },
  {
    href: "/eylf-observation-examples",
    kicker: "Australia · EYLF V2.0",
    title: "EYLF observation examples",
    description: "Six rough notes from a baby to a four year old, the observation written from each, its V2.0 link, a next step and the story.",
    icon: FileCheck,
  },
  {
    href: "/summative-assessment-examples",
    kicker: "Australia · Term 4",
    title: "Summative assessment examples",
    description: "Three worked examples built from dated observations, a structure to copy, and a draft of yours from your notes.",
    icon: FileCheck,
  },
  {
    href: "/end-of-year-learning-summary",
    kicker: "Term 4",
    title: "End of year learning summaries",
    description: "A one-page structure families keep, with example paragraphs for the EYLF and Te Whāriki.",
    icon: FileCheck,
  },
  {
    href: "/nqs-standards",
    kicker: "Australia · 2026",
    title: "The NQS in plain words",
    description: "All 7 quality areas, 15 standards and 40 elements of the revised 2026 National Quality Standard, and what changed for child safety.",
    icon: FileCheck,
  },
  {
    href: "/nqs-standard-1-3-assessment-and-planning",
    kicker: "Directors · Australia",
    title: "NQS Standard 1.3 documentation",
    description: "What ACECQA's guidance says assessors look for in the planning cycle, critical reflection and information for families.",
    icon: BookOpen,
  },
  {
    href: "/review-readiness-check",
    kicker: "Free tool · 2 minutes",
    title: "Review visit readiness check",
    description: "Ten honest questions about your documentation. See the gaps a review conversation would surface, in the order to fix them. Nothing leaves your browser.",
    icon: FileCheck,
  },
  {
    href: "/ai-policy",
    kicker: "Free tool",
    title: "AI policy for your service",
    description: "Answer a few questions and get a responsible AI in documentation policy your service can adopt. No signup.",
    icon: FileCheck,
  },
  {
    href: "/eylf-planning-cycle",
    kicker: "Australia",
    title: "EYLF planning cycle",
    description: "Move from observation to analysis, response, implementation, and reflection without checklist documentation.",
    icon: BookOpen,
  },
  {
    href: "/responsible-ai-ece-documentation",
    kicker: "Practice guide",
    title: "Responsible AI in ECE documentation",
    description: "Keep evidence, child privacy, transparency, and educator professional judgement at the centre.",
    icon: ShieldCheck,
  },
  {
    href: "/how-to-check-a-learning-story",
    kicker: "Leaders · New",
    title: "How to check a learning story",
    description: "Five questions an educational leader or head teacher can ask in two minutes, and feedback an educator can use.",
    icon: FileCheck,
  },
  {
    href: "/learning-stories-in-family-languages",
    kicker: "Families · New",
    title: "Learning stories in a family's language",
    description: "What to translate, what never to translate, how to check a translation you cannot read, and how families write back.",
    icon: BookOpen,
  },
  {
    href: "/writing-learning-stories-english-second-language",
    kicker: "Every educator · New",
    title: "Writing when English is your second language",
    description: "Start the note in the language you think in, keep the child's words exactly, and get to English you can stand behind.",
    icon: BookOpen,
  },
  {
    href: "/eyfs-learning-stories",
    kicker: "England · EYFS",
    title: "EYFS learning stories and observations",
    description: "What the September 2026 framework does and does not ask you to record, the seven areas and the three characteristics.",
    icon: BookOpen,
  },
  {
    href: "/eyfs-observation-examples",
    kicker: "England · EYFS",
    title: "EYFS observation examples",
    description: "Four examples from baby room to pre-reception, each linked to an area of learning and a characteristic.",
    icon: BookOpen,
  },
  {
    href: "/aistear-learning-stories",
    kicker: "Ireland · Aistear",
    title: "Aistear learning stories",
    description: "Linking a story to the four Themes under the updated Aistear, with an example link for each Theme.",
    icon: BookOpen,
  },
];

export default function ResourcesPage() {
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
        <section className="py-16">
          <div className="wide-shell grid gap-5 md:grid-cols-3">
            {GUIDES.map(({ href, kicker, title, description, icon: Icon }) => (
              <article key={href} className="card flex flex-col p-6">
                <div className="mb-5 flex h-11 w-11 items-center justify-center rounded-2xl border border-clay-200 bg-cream-100">
                  <Icon className="h-5 w-5 text-clay-700" />
                </div>
                <p className="section-title mb-2">{kicker}</p>
                <h2 className="font-display text-2xl font-bold text-ink-900">{title}</h2>
                <p className="mt-3 flex-1 text-sm leading-relaxed text-ink-600">{description}</p>
                <Link href={href} className="mt-6 inline-flex items-center gap-1 text-sm font-bold text-clay-700">
                  Read guide <ArrowRight className="h-4 w-4" />
                </Link>
              </article>
            ))}
          </div>
        </section>
      </main>
      <Footer />
    </div>
  );
}
