import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ProductBlockFor } from "@/components/marketing/GuideProductBlock";
import PgcPrintButton from "@/components/marketing/PgcPrintButton";
import PgcSheet from "@/components/marketing/PgcSheet";
import { GuideCta, GuideFaq, GuideHero, GuidePage, GuideSection, GuideSources, RELATED, RelatedGuides } from "@/components/marketing/Guide";
import { heldPageOn } from "@/lib/held-pages";
import {
  COUNCIL_QUOTES,
  PGC_DESCRIPTION,
  PGC_EXAMPLE,
  PGC_EXAMPLE_OUTCOME,
  PGC_EXAMPLE_STRAND,
  PGC_FAQS,
  PGC_H1_LEAD,
  PGC_H1_REST,
  PGC_PATH,
  PGC_SLUG,
  PGC_SOURCES,
  PGC_TITLE,
  type CouncilQuoteKey,
} from "@/lib/pgc-evidence";

/**
 * /professional-growth-cycle-evidence (9 Dec 2026, held page
 * "professional-growth-cycle-evidence"): for NZ kaiako meeting the
 * Professional Growth Cycle with their leader. lib/pgc-evidence.ts holds the
 * words, the Council quotes and what the page may never say. Off: 404, noindex,
 * not in the sitemap or llms.txt, and no page links to it (lib/buyer-pages.ts
 * isHeldPath). Public, static, no account, no field to type into.
 */

const SITE_URL = "https://storyloop.space";

export function generateMetadata(): Metadata {
  if (!heldPageOn(PGC_SLUG)) return { robots: { index: false, follow: false } };
  return {
    title: { absolute: PGC_TITLE },
    description: PGC_DESCRIPTION,
    alternates: { canonical: PGC_PATH },
    robots: { index: true, follow: true },
    openGraph: { title: PGC_TITLE, description: PGC_DESCRIPTION, url: `${SITE_URL}${PGC_PATH}`, type: "article" },
    twitter: { card: "summary_large_image", title: PGC_TITLE, description: PGC_DESCRIPTION },
  };
}

/** Only the blank sheet prints, from the button or the browser's own Print. */
const PRINT_CSS = `@media print {
  body *:not(:has(#pgc-sheet)):not(#pgc-sheet):not(#pgc-sheet *) { display: none !important; }
  body *:has(#pgc-sheet) { display: block !important; margin: 0 !important; padding: 0 !important; border: 0 !important; background: none !important; box-shadow: none !important; }
  @page { margin: 18mm; }
}`;

/** A sentence of the Council's, in quotation marks, linked to the page it is on. */
function Council({ quote }: { quote: CouncilQuoteKey }) {
  const { text, url } = COUNCIL_QUOTES[quote];
  return (
    <>
      &quot;
      <a href={url} target="_blank" rel="noopener noreferrer" className="underline decoration-clay-300 underline-offset-4 hover:text-clay-800" data-council-quote={quote}>
        {text}
      </a>
      &quot;
    </>
  );
}

const linkClass = "font-semibold text-clay-700 underline decoration-clay-300 underline-offset-4 hover:text-clay-900";

export default function ProfessionalGrowthCycleEvidencePage() {
  if (!heldPageOn(PGC_SLUG)) notFound();
  const showLeader = heldPageOn("show-your-leader");
  const breadcrumbJsonLd = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "StoryLoop", item: SITE_URL },
      { "@type": "ListItem", position: 2, name: "For educators", item: `${SITE_URL}/for-educators` },
      { "@type": "ListItem", position: 3, name: "Professional Growth Cycle evidence", item: `${SITE_URL}${PGC_PATH}` },
    ],
  };
  const faqJsonLd = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: PGC_FAQS.map((item) => ({ "@type": "Question", name: item.q, acceptedAnswer: { "@type": "Answer", text: item.a } })),
  };

  return (
    <GuidePage>
      <style dangerouslySetInnerHTML={{ __html: PRINT_CSS }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(faqJsonLd) }} />
      <GuideHero
        tryNote
        kicker="Professional Growth Cycle · Aotearoa New Zealand"
        updated="9 December 2026"
        title={<>{PGC_H1_LEAD} <span className="italic text-clay-700">{PGC_H1_REST}</span></>}
        answer={
          <p data-testid="pgc-first-answer">
            The Teaching Council&apos;s guidance for the Professional Growth Cycle says there is <Council quote="noDocuments" />; it speaks of
            naturally occurring evidence, <Council quote="everyday" />. A learning story you wrote this term already shows what you noticed,
            what you made of it and what you did next for a child. You can choose to bring one to a professional conversation with your
            leader; it is your choice, not something the Council asks for.
          </p>
        }
      >
        <p className="mt-4 text-base text-ink-700">
          Below: a made-up story turned into notes for that conversation, then{" "}
          <a href="#sheet" className={linkClass}>a blank one-page sheet to print</a>.
        </p>
      </GuideHero>

      <GuideSection id="example" tone="white" kicker="A made-up example" title="From one learning story to one conversation">
        <p>
          Hana is a kaiako in a preschool room. She wrote a short note at the water trough, wrote the story from it, and jotted her
          thoughts on the sheet before she sat down with her leader, Mere. <strong>Hana, Tama and Mere are made up</strong>, and so is
          every word below.
        </p>
        <figure className="rounded-3xl border border-clay-200 bg-cream-50 p-5" data-testid="pgc-example-note">
          <figcaption className="text-xs font-bold uppercase tracking-wider text-ink-500">Hana&apos;s note (made up)</figcaption>
          <blockquote className="mt-2 font-mono text-[15px] leading-relaxed text-ink-800">{PGC_EXAMPLE.note}</blockquote>
        </figure>
        <figure className="rounded-3xl border border-sage-200 bg-paper p-5" data-testid="pgc-example-story">
          <figcaption className="text-xs font-bold uppercase tracking-wider text-sage-700">The learning story, shortened (made up)</figcaption>
          <div className="story-safe mt-2 space-y-3 text-base leading-relaxed text-ink-700">
            <p>{PGC_EXAMPLE.story.happened}</p>
            <p>{PGC_EXAMPLE.story.learning}</p>
            <p>
              <strong>Te Whāriki:</strong> {PGC_EXAMPLE_STRAND.maori} | {PGC_EXAMPLE_STRAND.english}, &quot;{PGC_EXAMPLE_OUTCOME.en}&quot; (
              <span className="italic">{PGC_EXAMPLE_OUTCOME.mi}</span>).
            </p>
            <p>{PGC_EXAMPLE.story.next}</p>
          </div>
        </figure>
        <div>
          <p className="mb-3 text-sm font-semibold text-ink-700">Hana&apos;s sheet, filled in (made up, initials only)</p>
          <PgcSheet filled={PGC_EXAMPLE.sheet} />
        </div>
      </GuideSection>

      {/* The note box: the existing public demo, once, straight after the example (lib/guide-product.ts HELD_GUIDE_PRODUCT). */}
      <ProductBlockFor slug={PGC_SLUG} className="" wrapperClassName="wide-shell pt-10" />

      <GuideSection id="sheet" kicker="To print" title="The sheet, blank">
        <p>
          One page: the date, the story in a few words, what it shows about your practice, what you would try next, and room for your
          leader&apos;s comment. Print it and write on it by hand: the sheet has nothing to type into.
        </p>
        <PgcSheet printId="pgc-sheet" />
        <PgcPrintButton />
      </GuideSection>

      <GuideSection id="naturally-occurring-evidence" tone="white" kicker="In the Council's words" title="What naturally occurring evidence means">
        <p>
          The Council&apos;s Element A page says naturally occurring evidence refers to <Council quote="everyday" />, and that the cycle asks
          for <Council quote="improving" />.
        </p>
        <p>
          Element E says leaders give their annual statement with <Council quote="noDocuments" />. The same page adds a note worth keeping in
          mind: <Council quote="settingDocumentation" /> So your setting keeps a record of the process; you are not asked to build
          evidence documents of your own.
        </p>
        <p>
          The Council&apos;s Endorser Guidelines say naturally occurring evidence <Council quote="conversations" />, and Element D notes:{" "}
          <Council quote="feedback" />.
        </p>
      </GuideSection>

      <GuideSection id="learning-story" kicker="Your everyday practice" title="Why a learning story already shows your practice">
        <p>
          A learning story is written in the middle of your teaching. It shows what you noticed, why it mattered to you, and what you did
          next. Read back over a term, your stories show how you respond to children, which ideas you follow and how you bring whānau in.
        </p>
        <p>
          That makes a story an easy way into a professional conversation. You do not need a new document: pick one story you are proud of,
          or one you are unsure about, and talk through what it shows about how you teach.
        </p>
        <p>
          If you link stories to the curriculum, the{" "}
          <Link href="/te-whariki-learning-outcomes-guide" className={linkClass}>Te Whāriki learning outcomes guide</Link> shows how to link
          one honestly, and the{" "}
          <Link href="/learning-story-examples-nz" className={linkClass}>NZ learning story examples</Link> show six from an infant to a four
          year old.
        </p>
      </GuideSection>

      <GuideSection id="what-2027-brings" tone="cream" kicker="Dates" title="What 2027 brings">
        <p>
          The Council says: <Council quote="standardsDate" /> It also describes <Council quote="recertification" />.
        </p>
        <p>
          On renewal it says: <Council quote="everyThreeYears" /> And on the change between the two sets of Standards:{" "}
          <Council quote="bothStandards" />
        </p>
      </GuideSection>

      <GuideSection id="your-leader" kicker="The conversation" title="Talking a story through with your leader">
        <p>
          The Council&apos;s Element E page says: <Council quote="confirmAnnually" />. Your leader already knows your everyday teaching, so a
          story is a natural thing to talk about together.
        </p>
        <p>
          Bring the story, your note if you still have it, and the sheet. Leaders who want a simple way to read one can use{" "}
          <Link href="/how-to-check-a-learning-story" className={linkClass}>five questions for checking a learning story</Link>.
          {showLeader && (
            <>
              {" "}If you write in StoryLoop, you can{" "}
              <Link href="/show-your-leader" className={linkClass}>show your leader how you write, in two minutes</Link>.
            </>
          )}
        </p>
      </GuideSection>

      <GuideSection id="faq" tone="white" title="Questions kaiako ask">
        <GuideFaq items={PGC_FAQS} />
      </GuideSection>

      <GuideSources sources={PGC_SOURCES} />
      <GuideCta heading="Write this week's learning story from your own note" />
      <RelatedGuides links={[RELATED.teWhariki, RELATED.nzExamples, RELATED.teWhStories, RELATED.leaderCheck, RELATED.examples, RELATED.nextSteps]} />
    </GuidePage>
  );
}
