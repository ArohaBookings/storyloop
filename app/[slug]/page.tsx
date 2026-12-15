import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound, permanentRedirect } from "next/navigation";
import { recoverMangledPath } from "@/lib/mangled-paths";
import Navbar from "@/components/landing/Navbar";
import Footer from "@/components/landing/Footer";
import Pricing from "@/components/landing/Pricing";
import FoundingCentreOffer from "@/components/centre/FoundingCentreOffer";
import SampleCentreLine from "@/components/centre/SampleCentreLine";
import CentreProofLine from "@/components/centre/CentreProofLine";
import EroEvaluationExample from "@/components/marketing/EroEvaluationExample";
import PageTracker from "@/components/analytics/PageTracker";
import OfferText from "@/components/offer/OfferText";
import { fillOfferText } from "@/lib/offer-wording";
import { withAnswerBlocks } from "@/lib/answer-blocks";
import ProductHero, { type ProductHeroRegion } from "@/components/buyer/ProductHero";
import CentrePriceTable from "@/components/buyer/CentrePriceTable";
import FamilyArrival from "@/components/buyer/FamilyArrival";
import CentrePriceWords from "@/components/buyer/CentrePriceWords";
import { buyerPageLive, liveLinks } from "@/lib/buyer-pages";
import { heldPageOn } from "@/lib/held-pages";
import GuideProof from "@/components/marketing/GuideProof";
import GuideFilm from "@/components/marketing/GuideFilm";
import { sampleFilmVariant } from "@/lib/guide-film";
import InternationalTry from "@/components/marketing/InternationalTry";
import TransitionDemo from "@/components/marketing/TransitionDemo";
import type { TransitionFramework, TransitionMode } from "@/lib/ai/transition-draft";
import PrintableCard from "@/components/marketing/PrintableCard";
import CentreMonthBand from "@/components/marketing/CentreMonthBand";
import CentreTrialWords from "@/components/centre/CentreTrialWords";
import { centreTrialWords, centreTrialWordsCapital } from "@/lib/centre-offer";
import { RelatedGuides } from "@/components/marketing/Guide";
import { SLUG_PRINTABLES, relatedFor } from "@/components/marketing/guide-links";
import { INTERNATIONAL_SLUG_FRAMEWORK } from "@/lib/seo-pages-international";
import TransitionExample from "@/components/marketing/TransitionExample";
import type { HeroExample } from "@/components/marketing/GuideHeroDrafter";
import StatementGuideHero from "@/components/marketing/StatementGuideHero";
import DrafterSeen from "@/components/marketing/DrafterSeen";
import GuideProductBlock from "@/components/marketing/GuideProductBlock";
import { guideProductHasDemo } from "@/lib/guide-product";
import ExitFeedback from "@/components/landing/ExitFeedback";
import PlanChooser from "@/components/landing/PlanChooser";
import BridgeLink from "@/components/marketing/BridgeLink";
import { ExamplesHubCrumb } from "@/components/marketing/ExamplesHubLinks";
import { EXAMPLES_HUB, examplesHubChild } from "@/lib/examples-hub";
import GuideProofAside from "@/components/marketing/GuideProofAside";
import ProofChip from "@/components/buyer/ProofChip";
import VisitorProof from "@/components/buyer/VisitorProof";
import { heroNoteProof } from "@/lib/buyer-proof";
import { guideProofRegion, showsGuideProofChip } from "@/lib/guide-proof-chip";
import { BRIDGE_LINK_WORDS, DEFAULT_BRIDGE, statementGuideForm } from "@/lib/statement-guide-forms";

// Guides a director reads. They get the founding-centre offer under the hero
// and a primary button that starts a centre's free month, not an individual
// free account.
const CENTRE_SLUGS = new Set([
  "for-centres",
  "learning-story-software-cost-for-centres",
  "early-childhood-centre-roi-dashboard",
  "assessment-and-rating-evidence",
  "room-planning-brief-early-childhood",
  "acecqa-documentation-guidance",
  "nqs-standard-1-3-assessment-and-planning",
  "nqs-standards",
  "ero-early-childhood-regulation-2026",
  // 3 Dec 2026 (F12, F13): leader and director pages, held by their own switches.
  "ero-internal-evaluation",
  "choosing-documentation-software",
]);
// Every guide shows a real note and the real draft written from it, right under
// the hero (see components/marketing/GuideProof). These pages are Australian, so
// they show the EYLF example; everything else shows the Te Whāriki one.
const AU_SLUGS = new Set([
  "australia-eylf-learning-stories",
  "eylf-learning-stories",
  "eylf-planning-cycle",
  "acecqa-documentation-guidance",
  "nqs-standard-1-3-assessment-and-planning",
  "nqs-standards",
  "assessment-and-rating-evidence",
  "eylf-principles-and-practices",
  "eylf-v2-changes",
  "tlds-examples",
  "summative-assessment-examples",
  "nsw-transition-to-school-statement",
  "qld-kindergarten-transition-statement",
  "transition-statement-consent-form",
  "eylf-observation-examples",
  "mtop-learning-stories",
]);
// Aotearoa-only guides: their "try your own note" draft is always Te Whāriki.
// Every other guide that is not in AU_SLUGS serves both countries, so the
// visitor's country picks the curriculum for their own draft.
const NZ_SLUGS = new Set([
  "ero-internal-evaluation",
  "nz-learning-stories",
  "te-whariki-learning-stories",
  "ero-early-childhood-regulation-2026",
  "te-whariki-principles",
  "te-whariki-pdf",
  "learning-story-examples-nz",
]);
// Term 4 guides whose readers came to finish one job: a TLDS, a transition
// statement or end-of-year summaries (19 Oct 2026). They get a no-signup draft
// of that job at the top (components/marketing/TransitionDemo), not only the
// learning-story demo further down, which was not what they came for.
const TRANSITION_DEMOS: Record<string, {
  framework: TransitionFramework;
  mode: TransitionMode;
  choices?: TransitionFramework[];
  button: string;
  heading: string;
  intro: string;
}> = {
  "tlds-examples": {
    framework: "VEYLDF",
    mode: "transition",
    button: "Draft your TLDS outcomes from your notes, no signup",
    heading: "Draft Section 1.1 from your own notes",
    intro: "Paste what you have documented about one child. StoryLoop drafts a strengths-based line for each of the five VEYLDF outcomes and an intentional teaching strategy the Prep teacher can use, from your notes. It is told to write only from what you give it and to leave an outcome for you when your notes show nothing.",
  },
  "transition-to-school-statement": {
    framework: "EYLF",
    mode: "transition",
    choices: ["VEYLDF", "EYLF", "QKLG", "TW"],
    button: "Draft a transition statement from your notes, no signup",
    heading: "Draft the outcomes from your own notes",
    intro: "Pick where you teach and paste what you have documented about one child. StoryLoop drafts what your notes show for each outcome and a strategy the school teacher can use, from your notes. It is told to write only from what you give it and to leave an outcome for you when your notes show nothing.",
  },
  "end-of-year-learning-summary": {
    framework: "EYLF",
    mode: "summary",
    choices: ["EYLF", "TW", "VEYLDF"],
    button: "Draft an end-of-year summary from your notes, no signup",
    heading: "Draft a summary from your own notes",
    intro: "Paste a few moments you documented about one child this year. StoryLoop drafts what they show for each outcome and a next step, from your notes. It is told to write only from what you give it and to leave an outcome for you when your notes show nothing.",
  },
  "nsw-transition-to-school-statement": {
    framework: "EYLF",
    mode: "transition",
    button: "Draft the outcomes from your notes, no signup",
    heading: "Draft the learning and development section from your notes",
    intro: "Paste what you have documented about one child. StoryLoop drafts what your notes show for each of the five EYLF V2.0 outcomes and a strategy the Kindergarten teacher can use, from your notes. It is told to write only from what you give it and to leave an outcome for you when your notes show nothing.",
  },
  "qld-kindergarten-transition-statement": {
    framework: "QKLG",
    mode: "transition",
    button: "Draft the five areas from your notes, no signup",
    heading: "Draft the five QKLG areas from your notes",
    intro: "Paste what you have documented about one child. StoryLoop drafts what your notes show for identity, connectedness, wellbeing, active learning and communicating, with a suggestion for continuity for each, from your notes. It is told to write only from what you give it and to leave an area for you when your notes show nothing.",
  },
  "summative-assessment-examples": {
    framework: "EYLF",
    mode: "summary",
    choices: ["EYLF", "VEYLDF"],
    button: "Draft a summative assessment from your notes, no signup",
    heading: "Draft a summative assessment from your own notes",
    intro: "Paste three or four dated moments you documented about one child this term. StoryLoop drafts what they show for each outcome and a next step, from your notes. It is told to write only from what you give it and to leave an outcome for you when your notes show nothing.",
  },
  "transition-statement-consent-form": {
    framework: "EYLF",
    mode: "transition",
    choices: ["EYLF", "QKLG", "VEYLDF"],
    button: "Draft a transition statement from your notes, no signup",
    heading: "Consent sorted? Draft the outcomes from your notes",
    intro: "Pick where you teach and paste what you have documented about one child. StoryLoop drafts what your notes show for each outcome and a strategy the school teacher can use, from your notes. It is told to write only from what you give it and to leave an outcome for you when your notes show nothing.",
  },
};
// The statement guides that open on the drafter itself (18 Nov 2026, proposal A
// and fault P08; components/marketing/GuideHeroDrafter has the numbers): on a
// phone the first screen is the headline, a short finished example and the
// drafter's box and button. Everything that was in the hero follows, unchanged
// and in the same order. Titles, descriptions, headings and URLs are untouched.
const HERO_DRAFTER_SLUGS = new Set([
  "transition-to-school-statement",
  "tlds-examples",
  "nsw-transition-to-school-statement",
  "qld-kindergarten-transition-statement",
  "end-of-year-learning-summary",
  // F1 (3 Dec 2026): 57 landings in 14 days, 15 saw the drafter a screen or more down, 1 started.
  "summative-assessment-examples",
]);
// The pages that carry the one-tap "what is stopping you?" (fault P07).
const EXIT_SURFACES: Record<string, "pricing" | "for_centres"> = { pricing: "pricing", "for-centres": "for_centres" };
/** A page's own heading as an anchor, so the short example can link to the full one. */
function anchorFor(heading: string) {
  return heading.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60);
}
// Product pages that open on the product itself (18 Nov 2026 re-aim): a real
// note, what StoryLoop wrote from it and the note box on a phone's first
// screen, like the pages for buyers. Educators who search for a tool turned
// into signups at about 3.3% on product pages against 0.6% on guides; these
// are the product pages they land on. The guide's real draft stays below.
const PRODUCT_HERO: Record<string, ProductHeroRegion> = {
  "learning-story-generator": "visitor",
  "te-whariki-learning-stories": "NZ",
  "eylf-learning-stories": "AU",
};
// Pages with their own job: prices first, or a list of answers.
const NO_PROOF_SLUGS = new Set(["pricing", "faq"]);
// Regulation guides shared in educator Facebook groups. Directors read them
// too, but most visitors are educators: 79 landed on the ERO guide in a day
// and none clicked "Start your centre's free month". They get the individual
// free start first, with the centre option beside it.
const EDUCATOR_FIRST_SLUGS = new Set([
  "ero-early-childhood-regulation-2026",
  "acecqa-documentation-guidance",
  "nqs-standard-1-3-assessment-and-planning",
  "nqs-standards",
]);
import { DEDICATED_ROUTE_SLUGS, SEO_PAGES, SEO_PAGE_SLUGS } from "@/lib/seo-pages";
import { ArrowRight, Check, PenLine, ShieldCheck } from "lucide-react";
import { ORGANIZATION_REF } from "@/lib/site-identity";

const SITE_URL = "https://storyloop.space";

type PageProps = {
  params: Promise<{ slug: string }>;
};

export function generateStaticParams() {
  return SEO_PAGE_SLUGS.map((slug) => ({ slug }));
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const page = DEDICATED_ROUTE_SLUGS.has(slug) ? undefined : SEO_PAGES[slug];
  if (!page) return {};

  // Google cuts titles at about 60 characters and shows the site name on its
  // own line, so a long guide title drops the " | StoryLoop" tail rather than
  // losing its last words.
  const fitsWithBrand = `${page.title} | StoryLoop`.length <= 60;
  return {
    title: fitsWithBrand ? page.title : { absolute: page.title },
    description: page.description,
    alternates: { canonical: `/${page.slug}` },
    openGraph: {
      title: page.title,
      description: page.description,
      url: `${SITE_URL}/${page.slug}`,
      type: "article",
    },
    twitter: {
      card: "summary_large_image",
      title: page.title,
      description: page.description,
    },
  };
}

export default async function SeoPage({ params }: PageProps) {
  const { slug } = await params;
  const page = DEDICATED_ROUTE_SLUGS.has(slug) ? undefined : SEO_PAGES[slug];

  if (!page) {
    // A link that lost the space after it in a post (/examplesIf) goes to the page it meant.
    const meant = recoverMangledPath(slug);
    if (meant) permanentRedirect(meant);
    notFound();
  }

  // The plain answers assistants quote (lib/answer-blocks.ts) open this page's questions.
  const faqs = withAnswerBlocks(`/${page.slug}`, page.faqs);
  const faqJsonLd = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: faqs.map((faq) => ({
      "@type": "Question",
      name: faq.question,
      acceptedAnswer: {
        "@type": "Answer",
        // Built ahead of time, so the wording that is true on every date.
        text: fillOfferText(faq.answer, new Date(), { evergreen: true }),
      },
    })),
  };
  const articleJsonLd = page.reviewedAt
    ? {
        "@context": "https://schema.org",
        "@type": "Article",
        headline: page.title,
        description: page.description,
        dateModified: page.reviewedAt,
        author: { "@type": "Person", "@id": `${SITE_URL}/#leo`, name: "Leo" },
        publisher: ORGANIZATION_REF,
        mainEntityOfPage: `${SITE_URL}/${page.slug}`,
        inLanguage: INTERNATIONAL_SLUG_FRAMEWORK[page.slug] === "UK" ? "en-GB" : INTERNATIONAL_SLUG_FRAMEWORK[page.slug] === "IE" ? "en-IE" : "en-AU",
        isPartOf: { "@type": "WebSite", "@id": `${SITE_URL}/#website` },
        citation: page.sources?.map((source) => source.url),
      }
    : null;
  // F11 (3 Dec 2026): an examples page sits under the /examples hub, in its breadcrumb too.
  const hubChild = examplesHubChild(`/${page.slug}`);
  const breadcrumbJsonLd = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: hubChild
      ? [
          { "@type": "ListItem", position: 1, name: "StoryLoop", item: SITE_URL },
          { "@type": "ListItem", position: 2, name: EXAMPLES_HUB.label, item: `${SITE_URL}${EXAMPLES_HUB.href}` },
          { "@type": "ListItem", position: 3, name: page.title, item: `${SITE_URL}/${page.slug}` },
        ]
      : [
          { "@type": "ListItem", position: 1, name: "StoryLoop", item: SITE_URL },
          { "@type": "ListItem", position: 2, name: page.title, item: `${SITE_URL}/${page.slug}` },
        ],
  };

  // The page has a "try your own note" demo (GuideProof or InternationalTry, both at #try).
  const hasTry = !NO_PROOF_SLUGS.has(page.slug) || Boolean(INTERNATIONAL_SLUG_FRAMEWORK[page.slug]);
  // The statement guides that open with a finished example (TransitionExample).
  const hasExample = TRANSITION_DEMOS[page.slug]?.mode === "transition";
  const demo = TRANSITION_DEMOS[page.slug];
  const heroDrafter = HERO_DRAFTER_SLUGS.has(page.slug) && demo ? demo : null;
  const productHero = PRODUCT_HERO[page.slug] ?? null;
  // The note box sits in the product block under the intro (lib/guide-product.ts): one box per page.
  const productBlockDemo = guideProductHasDemo(page.slug);
  // Never a link to a page held out of the release (lib/buyer-pages.ts HELD_BUYER_PAGES_ON).
  const siblingLinks = liveLinks(page.siblingLinks?.links ?? []);
  // F4 (3 Dec 2026): on a computer, a story guide shows a real note and its draft beside the intro.
  const proofChip = showsGuideProofChip({
    statementDrafter: Boolean(TRANSITION_DEMOS[page.slug]),
    productHero: Boolean(productHero),
    checklist: Boolean(page.checklist),
    centre: CENTRE_SLUGS.has(page.slug),
    noProof: NO_PROOF_SLUGS.has(page.slug),
    international: Boolean(INTERNATIONAL_SLUG_FRAMEWORK[page.slug]),
  });
  const proofRegion = guideProofRegion(page.slug, AU_SLUGS, NZ_SLUGS);
  // A first screen with a tool on it, or a centre's one button: less space above on a phone.
  const tightHero = Boolean(heroDrafter || productHero || page.checklist || CENTRE_SLUGS.has(page.slug));
  // A product hero or a first-screen checklist needs a two-line heading on a phone to fit.
  // 8 Dec 2026: the ERO page opens on a finished, made-up internal evaluation (EroEvaluationExample).
  const eroExample = page.slug === "ero-internal-evaluation";
  const compactHeading = Boolean(productHero || page.checklist || eroExample);
  // The short example on the first screen: the start of the real draft below,
  // or, on the end-of-year guide, the start of its own example paragraph.
  const exampleBlock = page.deepDive?.find((block) => block.heading.startsWith("Example paragraph"));
  const heroExample: HeroExample | null = !heroDrafter
    ? null
    : hasExample
      ? { kind: "draft", framework: heroDrafter.framework }
      : exampleBlock
        ? { kind: "paragraph", text: exampleBlock.paragraphs[0].replace(/^[^"]*"/, "\u201c").replace(/"$/, "\u201d"), href: `#${anchorFor(exampleBlock.heading)}` }
        : null;

  return (
    <div className="min-h-screen bg-paper">
      {/* Every guide records its visit and where it came from. These pages had
          no tracker, so search and campaign visitors who landed on a guide were
          invisible, and their source was lost before they reached signup. */}
      <PageTracker />
      <Navbar />
      <main className={tightHero ? "pt-[68px] sm:pt-28" : "pt-28"}>
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(faqJsonLd) }} />
        {articleJsonLd && (
          <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(articleJsonLd) }} />
        )}
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd) }} />
        <section className="pb-16 paper-texture">
          <div className="wide-shell">
            {/* Someone sent here by a family's message from /ask-your-centre (nothing shows otherwise). */}
            {page.slug === "for-centres" && buyerPageLive("ask-your-centre") && <FamilyArrival />}
            {hubChild && <ExamplesHubCrumb child={hubChild} className="mb-3" />}
            <p className={`section-title ${tightHero ? "mb-1.5 sm:mb-4" : "mb-4"}`}>{page.kicker}</p>
            <h1 className={`font-display font-bold text-ink-900 tracking-tight max-w-5xl ${heroDrafter ? "text-[24px] leading-[1.15] sm:text-5xl md:text-6xl" : compactHeading ? "text-[1.65rem] leading-[1.12] text-balance sm:text-5xl md:text-6xl" : "text-4xl sm:text-5xl md:text-6xl"}`}>
              {page.heading}
            </h1>
            {productHero && <ProductHero region={productHero} />}
            {eroExample && <EroEvaluationExample />}
            {/* The checklist the title promises, on the first screen, then what StoryLoop does for that job. */}
            {page.checklist && (
              <div className="mt-3 max-w-2xl rounded-3xl border border-sage-200 bg-white px-4 py-3.5 shadow-soft sm:mt-6 sm:p-5" data-testid="first-screen-checklist">
                <p className="text-xs font-bold uppercase tracking-wider text-sage-700">{page.checklist.heading}</p>
                <ul className="mt-2 space-y-1.5">
                  {page.checklist.items.map((item) => (
                    <li key={item} className="flex gap-2.5 text-[15px] leading-snug text-ink-800">
                      <Check className="mt-0.5 h-4 w-4 flex-none text-sage-600" aria-hidden="true" />
                      <span className="min-w-0">{item}</span>
                    </li>
                  ))}
                </ul>
                <p className="mt-2.5 border-t border-sage-100 pt-2.5 text-sm leading-relaxed text-ink-700">{page.checklist.note}</p>
                <Link
                  href={page.checklist.link.href}
                  className="inline-flex min-h-[44px] items-center gap-1.5 text-sm font-semibold text-clay-700 underline decoration-clay-300 underline-offset-4 hover:text-clay-900"
                  data-track="guide_checklist_link"
                >
                  {page.checklist.link.label} <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </div>
            )}
            {/* The plain price answer, first: StoryLoop's own two centre prices (no other pricing model shown). */}
            {page.slug === "learning-story-software-cost-for-centres" && <CentrePriceTable />}
            {/* The statement guides' drafter, /pricing's plan chooser (fault P09: every
                plan and its button on the first screen) and the official links, as one
                slot (components/marketing/StatementGuideHero, lane B from 25 Nov 2026). */}
            <StatementGuideHero
              slug={page.slug}
              drafter={heroDrafter}
              example={heroExample}
              officialLinks={page.officialLinks}
              tryLink={
                TRANSITION_DEMOS[page.slug] || hasTry
                  ? {
                      href: TRANSITION_DEMOS[page.slug] ? "#transition-try" : "#try",
                      label: TRANSITION_DEMOS[page.slug]?.button ?? "Turn a note into a learning story, no signup",
                    }
                  : null
              }
              hasExample={hasExample}
            >
              {page.slug === "pricing" && <PlanChooser />}
            </StatementGuideHero>
            {proofChip ? (
              <div className="mt-6 lg:grid lg:grid-cols-[minmax(0,1fr)_360px] lg:items-start lg:gap-10" data-testid="guide-intro-row">
                <p className="text-lg text-ink-600 max-w-3xl leading-relaxed"><OfferText text={page.intro} /></p>
                <GuideProofAside>
                  {proofRegion === "visitor" ? <VisitorProof au={heroNoteProof("AU")} nz={heroNoteProof("NZ")} /> : <ProofChip proof={heroNoteProof(proofRegion)} />}
                </GuideProofAside>
              </div>
            ) : (
              <p className="mt-6 text-lg text-ink-600 max-w-3xl leading-relaxed"><OfferText text={page.intro} /></p>
            )}
            {/* The product, in the page's own words, after the intro (lane C from 25 Nov 2026; renders nothing yet). */}
            <GuideProductBlock page={page} />
            {/* Buttons straight under the intro, so they are on a phone's first
                screen. Below the tips they started at 932px on an 844px phone. */}
            <div className="mt-8 flex flex-col sm:flex-row gap-3">
              {TRANSITION_DEMOS[page.slug] ? (
                <>
                  <Link href="#transition-try" className="btn-primary justify-center" data-track="guide_hero_transition">
                    {TRANSITION_DEMOS[page.slug].button}
                  </Link>
                  <Link href="/signup" className="btn-secondary justify-center" data-track="guide_hero_start">
                    Start free
                  </Link>
                </>
              ) : EDUCATOR_FIRST_SLUGS.has(page.slug) ? (
                <>
                  <Link href={hasTry ? "#try" : "/signup"} className="btn-primary justify-center" data-track="guide_hero_try">
                    {hasTry ? "Turn a note into a learning story, no signup" : "Try it free on your own notes"}
                  </Link>
                  <Link href="#founding" className="btn-secondary justify-center">
                    Setting it up for a whole centre?
                  </Link>
                </>
              ) : page.slug === "for-centres" ? (
                // The centre landing's first phone screen (scope decision, 19 Nov 2026): one line on
                // the job, one button, the free period as it stands that day with no card, and the
                // flat price in her currency. The founding offer and the rest follow below.
                <>
                  {/* A div, not a span (RPC-3, 9 Dec 2026): it holds the proof block's div, p and ol. Same flex column, same look. */}
                  <div className="flex flex-col gap-1">
                    <Link href="/signup?plan=centre_starter" className="btn-primary justify-center" data-track="guide_hero_centre_month">
                      Start your centre free
                    </Link>
                    <span className="text-center text-sm text-ink-600" data-testid="guide-centre-trial">
                      <CentreTrialWords initial={centreTrialWordsCapital(new Date())} capital />, no card.
                    </span>
                    <span className="text-center text-sm text-ink-600" data-testid="guide-centre-price">
                      <CentrePriceWords />, unlimited children.
                    </span>
                    {/* 15 Dec 2026: a manager with more than 10 educators could not find the larger plan from this screen. */}
                    <span className="text-center text-sm text-ink-600" data-testid="guide-centre-price-growth">
                      A bigger team: <CentrePriceWords plan="centre_growth" />.
                    </span>
                    {/* B2 (9 Dec 2026): what a leader needs before she presses it: one proof from /accuracy and what happens next. */}
                    <CentreProofLine trialWords={centreTrialWords(new Date())} className="mt-2 max-w-md" />
                  </div>
                  {/* The sample centre (F9, 3 Dec 2026): a leader looks before she signs up. Follows its held switch. */}
                  {heldPageOn("sample-centre") && (
                    <Link href="/sample-centre" className="btn-secondary justify-center sm:self-start" data-track="for_centres_sample_centre" data-testid="for-centres-sample-centre">
                      See a sample centre, no account
                    </Link>
                  )}
                </>
              ) : page.slug === "learning-story-software-cost-for-centres" ? (
                // The start button is under the price table, on the first screen (CentrePriceTable).
                <Link href="#founding" className="btn-secondary justify-center">
                  See the founding offer
                </Link>
              ) : CENTRE_SLUGS.has(page.slug) ? (
                <>
                  <span className="flex flex-col gap-1">
                    {/* The free period is said once, from the shared wording, in the line under the button. */}
                    <Link href="/signup?plan=centre_starter" className="btn-primary justify-center" data-track="guide_hero_centre_month">
                      Start your centre free
                    </Link>
                    {/* How long it is free, worked out again in the browser: this page is built ahead of time. */}
                    <span className="text-center text-sm text-ink-600" data-testid="guide-centre-trial">
                      <CentreTrialWords initial={centreTrialWordsCapital(new Date())} capital />, no card.
                    </span>
                  </span>
                  <Link href="#founding" className="btn-secondary justify-center">
                    See the founding offer
                  </Link>
                </>
              ) : productHero || productBlockDemo ? (
                // The note box is on the first screen already; this is the way on for someone ready now.
                <Link href="/signup" className="btn-secondary justify-center" data-track="guide_hero_start">
                  Start free
                </Link>
              ) : hasTry ? (
                <>
                  {/* Search visitors came for an answer, not a form. The demo
                      on this page lets them try a note with no signup, and
                      demo users convert far better than readers, yet it was
                      used 0 times in 111 guide visits (13 to 18 Oct 2026)
                      while the button sent people to a signup form. */}
                  <Link href="#try" className="btn-primary justify-center" data-track="guide_hero_try">
                    {/* Says what the demo makes: on a TLDS or transition guide
                        "try it" alone would promise a transition statement. */}
                    Turn a note into a learning story, no signup
                  </Link>
                  <Link href="/signup" className="btn-secondary justify-center" data-track="guide_hero_start">
                    Start free
                  </Link>
                </>
              ) : (
                <>
                  <Link href="/signup" className="btn-primary justify-center">
                    Start free
                  </Link>
                  <Link href="/learning-story-generator" className="btn-secondary justify-center">
                    See how it works
                  </Link>
                </>
              )}
            </div>
            {/* 8 Dec 2026: every leader page that does not already have the sample centre button
                gets one plain line to it, under the buttons. Follows its held switch (SampleCentreLine). */}
            {CENTRE_SLUGS.has(page.slug) && page.slug !== "for-centres" && <SampleCentreLine surface="guide" className="mt-1" />}
            {/* These readers searched for an example: in 30 days as many clicked through to see a
                full draft as ran the drafter. It is one tap from the first screen now. */}
            {hasExample && (
              <Link href="#transition-example" className="mt-2 inline-flex min-h-[44px] items-center text-sm font-semibold text-clay-700 underline decoration-clay-300 underline-offset-2 hover:text-clay-900" data-track="guide_hero_example">
                Or see a finished example first
              </Link>
            )}
            {page.siblingLinks && siblingLinks.length > 0 && (
              <nav aria-label={page.siblingLinks.heading} className="mt-6 max-w-4xl" data-testid="sibling-links">
                <p className="text-sm font-semibold text-ink-700">{page.siblingLinks.heading}</p>
                <ul className="mt-2 flex flex-wrap gap-2">
                  {siblingLinks.map((link) => (
                    <li key={link.href}>
                      <Link href={link.href} className="inline-flex min-h-11 items-center rounded-full border border-clay-200 bg-white px-4 text-sm font-semibold text-clay-800 transition-colors hover:border-clay-400">
                        {link.label}
                      </Link>
                    </li>
                  ))}
                </ul>
              </nav>
            )}
            {/* The search title promises the printable, so it sits on the
                first screen, above the tips and the photo. */}
            {SLUG_PRINTABLES[page.slug] && (
              <div className={`mt-7 grid gap-4 ${SLUG_PRINTABLES[page.slug].length > 1 ? "max-w-4xl md:grid-cols-2" : "max-w-xl"}`}>
                {SLUG_PRINTABLES[page.slug].map((key) => (
                  <PrintableCard key={key} which={key} />
                ))}
              </div>
            )}
            <div className="mt-7 grid max-w-4xl gap-3 sm:grid-cols-2">
              <div className="flex min-w-0 items-start gap-3 rounded-2xl border border-clay-200 bg-white/80 p-4 shadow-soft">
                <PenLine className="mt-0.5 h-4 w-4 shrink-0 text-clay-700" />
                <p className="text-sm leading-relaxed text-ink-700">
                  Start with what actually happened: one action, quote, attempt, change, or question. A polished observation is never required.
                </p>
              </div>
              <div className="flex min-w-0 items-start gap-3 rounded-2xl border border-sage-200 bg-sage-50/80 p-4 shadow-soft">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-sage-700" />
                <p className="text-sm leading-relaxed text-ink-700">
                  StoryLoop drafts and checks. The educator reviews, edits, decides what is true, and chooses whether anything is shared.
                </p>
              </div>
            </div>
            {page.reviewedAt && (
              <p className="mt-4 text-xs font-semibold text-clay-700">
                Reviewed {new Date(`${page.reviewedAt}T00:00:00`).toLocaleDateString("en-NZ", {
                  day: "numeric",
                  month: "long",
                  year: "numeric",
                })}{" "}
                · Written by Leo, who builds StoryLoop, in Ōtautahi Christchurch
              </p>
            )}
            {page.image && (
              <div className="relative mt-10 aspect-[16/9] max-w-6xl overflow-hidden rounded-3xl border border-clay-100 shadow-[0_30px_60px_-35px_rgba(74,52,34,0.55)] md:aspect-[21/9]">
                <Image src={page.image.src} alt={page.image.alt} fill priority sizes="(min-width: 1280px) 1152px, 100vw" className="object-cover" style={{ objectPosition: page.image.position ?? "center" }} />
              </div>
            )}
          </div>
        </section>

        {/* On /pricing the prices come FIRST. Measured on a 375px phone, the
            table previously began 2.03 screens down: someone who deliberately
            clicked "Pricing" had to scroll past two full screens of prose
            before seeing a number. The explanation is still below, for anyone
            who wants it after they know the price. */}
        {page.slug === "pricing" && <Pricing />}
        {/* 8 Dec 2026: a leader can look at a whole centre before she starts (follows its held switch).
            Here, not inside components/landing/Pricing.tsx, so the home page is untouched (Leo, 9 Dec).
            Pulled up into the pricing section's bottom padding (96px), just under "All prices GST inclusive",
            so it reads with the centre box, not as a stray link: -76px up, 44px tall, 32px back = no shift below.
            The gutter sits on the wrapper, so the line's own box keeps clear of the screen edge at 320px (t21). */}
        {page.slug === "pricing" && (
          <div className="mx-auto max-w-2xl px-4">
            <SampleCentreLine surface="pricing" className="relative -mt-[76px] mb-8 text-center" />
            {/* B2 (9 Dec 2026): an educator who wants her centre to pay sends her leader the case (follows that page's switch). */}
            {heldPageOn("show-your-leader") && (
              <p className="relative mb-8 text-center text-sm leading-relaxed text-ink-600" data-testid="pricing-show-leader-line">
                Want your whole centre on it?{" "}
                <Link href="/show-your-leader" className="inline-flex min-h-[44px] items-center font-semibold text-clay-700 underline decoration-clay-300 underline-offset-4 hover:text-clay-900" data-track="pricing_show_leader">
                  Show your leader
                </Link>
              </p>
            )}
          </div>
        )}

        {/* A finished example first: these readers searched for one (TransitionExample has the numbers). */}
        {/* On the guides that open on the drafter, the example is at the top already (GuideHeroDrafter). */}
        {TRANSITION_DEMOS[page.slug]?.mode === "transition" && !heroDrafter && <TransitionExample framework={TRANSITION_DEMOS[page.slug].framework} />}

        {TRANSITION_DEMOS[page.slug] && (
          <section id={heroDrafter ? "transition-how" : "transition-try"} aria-labelledby="transition-try-title" className="scroll-mt-24 border-y border-clay-100 bg-white py-12 md:py-16">
            <div className="wide-shell">
              <div className="max-w-3xl">
                <p className="section-title mb-3">No signup · first name only · not saved to an account</p>
                <h2 id="transition-try-title" className="font-display text-3xl font-bold leading-tight text-ink-900 text-balance md:text-4xl">
                  {TRANSITION_DEMOS[page.slug].heading}
                </h2>
                <p className="mt-3 text-base leading-relaxed text-ink-600 md:text-lg">{TRANSITION_DEMOS[page.slug].intro}</p>
              </div>
              {heroDrafter ? (
                // The drafter itself is at the top of the page now; this section keeps what it says about it.
                <a href="#transition-try" className="btn-primary mt-6 inline-flex justify-center" data-track="guide_how_to_drafter">
                  {heroDrafter.button}
                </a>
              ) : (
                <DrafterSeen className="mt-8" kind={TRANSITION_DEMOS[page.slug].mode === "summary" ? "summary" : "statement"}>
                  <TransitionDemo
                    framework={TRANSITION_DEMOS[page.slug].framework}
                    mode={TRANSITION_DEMOS[page.slug].mode}
                    choices={TRANSITION_DEMOS[page.slug].choices}
                    followZone={page.slug === "end-of-year-learning-summary"}
                  />
                </DrafterSeen>
              )}
              {/* Under the drafter, below the first screen: the sample notes become the finished draft (lib/guide-film.ts). */}
              <GuideFilm film="sample" surface="statement" variant={sampleFilmVariant(TRANSITION_DEMOS[page.slug].framework)} className="mt-10" />
            </div>
          </section>
        )}
        {TRANSITION_DEMOS[page.slug] && (
          <CentreMonthBand what={TRANSITION_DEMOS[page.slug].mode === "summary" ? "summaries" : "statements"} />
        )}

        {/* England and Ireland guides: the demo in their own curriculum. */}
        {INTERNATIONAL_SLUG_FRAMEWORK[page.slug] && (
          <div className="wide-shell pb-10">
            <div className="max-w-xl">
              <PrintableCard which={INTERNATIONAL_SLUG_FRAMEWORK[page.slug] === "UK" ? "eyfs" : "aistear"} />
            </div>
          </div>
        )}
        {INTERNATIONAL_SLUG_FRAMEWORK[page.slug] && <InternationalTry framework={INTERNATIONAL_SLUG_FRAMEWORK[page.slug]} />}


        {!NO_PROOF_SLUGS.has(page.slug) && !INTERNATIONAL_SLUG_FRAMEWORK[page.slug] && (
          <GuideProof
            framework={AU_SLUGS.has(page.slug) ? "AU" : "NZ"}
            demo={AU_SLUGS.has(page.slug) ? "AU" : NZ_SLUGS.has(page.slug) ? "NZ" : "visitor"}
            withTry={!productHero && !productBlockDemo}
          />
        )}

        {CENTRE_SLUGS.has(page.slug) && <FoundingCentreOffer />}
        {/* Beside the centre band on /for-centres: a minute in the sample centre, as its leader (lib/guide-film.ts). */}
        {page.slug === "for-centres" && (
          <section aria-label="A walk through a sample centre" className="py-12 md:py-14">
            <div className="wide-shell">
              <GuideFilm film="walkthrough" surface="centre" />
              {heldPageOn("sample-centre") && (
              <p className="mt-3 text-center text-sm">
                <Link href="/sample-centre" className="font-semibold text-clay-700 underline decoration-clay-300 underline-offset-4" data-track="for_centres_film_sample">
                  Open the sample centre yourself
                </Link>
              </p>
              )}
            </div>
          </section>
        )}

        <section className="py-16">
          {/* Three across only when the count divides by three; four cards in
              a row of three left one stranded on its own. */}
          <div className={`wide-shell grid gap-5 ${page.sections.length % 3 === 0 ? "md:grid-cols-3" : "md:grid-cols-2"}`}>
            {page.sections.map((section) => (
              <article key={section.title} className="card p-6">
                <h2 className="font-display text-xl font-bold text-ink-900 mb-3"><OfferText text={section.title} /></h2>
                <p className="text-sm text-ink-600 leading-relaxed"><OfferText text={section.body} /></p>
                {section.links && liveLinks(section.links).length ? (
                  <ul className="mt-2">
                    {liveLinks(section.links).map((link) => (
                      <li key={link.href}>
                        <Link href={link.href} className="inline-flex min-h-[44px] items-center gap-1.5 text-sm font-semibold text-clay-700 underline decoration-clay-300 underline-offset-4 hover:text-clay-900">
                          {link.label} <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                        </Link>
                      </li>
                    ))}
                  </ul>
                ) : null}
              </article>
            ))}
          </div>
        </section>

        {page.deepDive?.length ? (
          <section className="border-y border-clay-100 bg-white py-16 md:py-20">
            <div className="reading-shell">
              <div className="space-y-12">
                {page.deepDive.map((block) => (
                  <div key={block.heading} id={anchorFor(block.heading)} className="scroll-mt-24">
                    <h2 className="font-display text-2xl font-bold text-ink-900 md:text-3xl">{block.heading}</h2>
                    <div className="mt-4 space-y-4 text-[17px] leading-relaxed text-ink-700">
                      {block.paragraphs.map((paragraph, index) => (
                        <p key={index}><OfferText text={paragraph} /></p>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </section>
        ) : null}

        {hasTry && page.deepDive?.length ? (
          // Someone who read to here is at their most interested.
          <section className="pb-4 pt-12">
            <div className="reading-shell">
              <div className="flex flex-col items-start gap-4 rounded-3xl border border-clay-200 bg-cream-50 p-6 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-[15px] leading-relaxed text-ink-800">
                  <strong>Try it on a real note from your week.</strong> StoryLoop writes the learning story, usually in under a minute, with the child&apos;s words kept exactly. No signup.
                </p>
                <Link href="#try" className="btn-primary shrink-0 justify-center" data-track="guide_after_read_try">
                  Try a note
                </Link>
              </div>
            </div>
          </section>
        ) : null}

        {page.sources?.length ? (
          <section className="pb-16">
            <div className="reading-shell">
              <div className="rounded-3xl border border-clay-200 bg-white p-6">
                <p className="section-title mb-3">Official references</p>
                <p className="mb-4 text-sm text-ink-600">
                  These sources inform this guide. StoryLoop is independent and does not claim endorsement.
                </p>
                {/* F1 (3 Dec 2026): from the official sources back to the drafter on this page. */}
                {TRANSITION_DEMOS[page.slug] && (
                  <p className="mb-4 text-sm text-ink-700" data-testid="references-bridge">
                    <BridgeLink place="references">{BRIDGE_LINK_WORDS}</BridgeLink>, {statementGuideForm(page.slug)?.bridge ?? DEFAULT_BRIDGE}
                  </p>
                )}
                <ul className="space-y-2 text-sm">
                  {page.sources.map((source) => (
                    <li key={source.url}>
                      <a
                        href={source.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="font-semibold text-clay-700 underline decoration-clay-300 underline-offset-4 hover:text-clay-900"
                      >
                        {source.label}
                      </a>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </section>
        ) : null}

        {EXIT_SURFACES[page.slug] && (
          // The one-tap "what is stopping you?" (lib/exit-feedback.ts, fault P07): quiet, in the page, once per visitor.
          <section className="pb-12">
            <div className="reading-shell">
              <ExitFeedback surface={EXIT_SURFACES[page.slug]} />
            </div>
          </section>
        )}

        <section className="py-16 bg-cream-50 border-y border-clay-100">
          <div className="reading-shell">
            <div className="text-center mb-10">
              <p className="section-title mb-3">FAQ</p>
              <h2 className="font-display text-3xl md:text-4xl font-bold text-ink-900">
                {CENTRE_SLUGS.has(page.slug) ? "Straight answers for directors." : "Straight answers for educators."}
              </h2>
            </div>
            <div className="space-y-3">
              {faqs.map((faq) => (
                <details key={faq.question} className="card p-5 group" open={faq.block ? true : undefined} data-answer={faq.block}>
                  <summary className="font-semibold text-ink-900 text-sm list-none flex min-h-[44px] items-center justify-between gap-4 cursor-pointer">
                    {faq.question}
                    <span className="text-clay-500 text-xl flex-shrink-0 group-open:rotate-45 transition-transform">+</span>
                  </summary>
                  <p className="mt-3 text-sm text-ink-600 leading-relaxed"><OfferText text={faq.answer} /></p>
                </details>
              ))}
            </div>
          </div>
        </section>
        {/* England and Ireland guides keep their own pages as they are. */}
        {!INTERNATIONAL_SLUG_FRAMEWORK[page.slug] && <RelatedGuides links={relatedFor(page.slug)} />}
      </main>
      <Footer />
    </div>
  );
}
