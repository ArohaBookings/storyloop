import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Users, UserX, ListChecks } from "lucide-react";
import Navbar from "@/components/landing/Navbar";
import Footer from "@/components/landing/Footer";
import PageTracker from "@/components/analytics/PageTracker";
import SourceLines, { SourceNote } from "@/components/app/SourceLines";
import CentreTrialWords from "@/components/centre/CentreTrialWords";
import CentreProofLine from "@/components/centre/CentreProofLine";
import { SampleCentreOpened, SampleStartButton, SampleStep, SourcesLegendLine, WalkthroughFilm } from "@/components/sample-centre/SampleCentreParts";
import { heldPageOn } from "@/lib/held-pages";
import OfferText from "@/components/offer/OfferText";
import { centreTrialWords, centreTrialWordsCapital } from "@/lib/centre-offer";
import { fillOfferText } from "@/lib/offer-wording";
import { buildSampleCentre, sampleCentreCountry, sampleCentreQuestions, SAMPLE_MONTH_DAYS, walkthroughFiles } from "@/lib/sample-centre";

const SITE_URL = "https://storyloop.space";

/**
 * /sample-centre (F9, 3 Dec 2026, held page "sample-centre"): an invented
 * centre a leader explores with no account. Server-rendered from constants
 * (lib/sample-centre.ts over lib/sample-team.ts): no database read, no API
 * call, no sign-in, no AI. The three answers a leader asks first are at the
 * top, one tap from each: stories by room, children with no story this month,
 * and where each line of a story came from. ?country=au shows the Australian
 * rooms and the EYLF.
 *
 * Off (the held switch): 404, as every held page. The links in (for-centres,
 * buyer pages, the sitemap, llms.txt) are added by the conductor at merge.
 */

export const metadata: Metadata = {
  title: { absolute: "A sample childcare centre on StoryLoop, no account needed" },
  description:
    "Look around a made-up centre with no account: this month's stories counted, which children have no story this month, and where each line of one story came from.",
  alternates: { canonical: "/sample-centre" },
  robots: { index: true, follow: true },
  openGraph: {
    title: "A sample centre on StoryLoop",
    description: "A made-up centre to look around: this month's stories counted, who has no story this month, and where each line of one story came from.",
    url: "https://storyloop.space/sample-centre",
    type: "website",
  },
};

function SampleLabel() {
  return <span className="rounded-full bg-clay-100 px-2 py-0.5 text-[11px] font-bold uppercase tracking-wider text-clay-800">Sample</span>;
}

export default async function SampleCentrePage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  if (!heldPageOn("sample-centre")) notFound();
  const query = await searchParams;
  const country = sampleCentreCountry(Array.isArray(query.country) ? query.country[0] : query.country);
  const centre = buildSampleCentre(new Date(), country);
  const other = country === "AU" ? { href: "/sample-centre", label: "See it with Te Whāriki" } : { href: "/sample-centre?country=au", label: "See it with the EYLF" };
  const noStoryNames = centre.withoutStory.map((child) => child.name);
  const questions = sampleCentreQuestions();
  // 8 Dec 2026: the page sits under /for-centres, visibly and in the breadcrumb data (on-page SEO).
  const breadcrumbJsonLd = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "StoryLoop", item: SITE_URL },
      { "@type": "ListItem", position: 2, name: "For centres", item: `${SITE_URL}/for-centres` },
      { "@type": "ListItem", position: 3, name: "A sample centre", item: `${SITE_URL}/sample-centre` },
    ],
  };
  // Structured data cannot follow the calendar, so the free period is the evergreen wording.
  const faqJsonLd = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: questions.map((item) => ({
      "@type": "Question",
      name: item.question,
      acceptedAnswer: { "@type": "Answer", text: fillOfferText(item.answer, new Date(), { evergreen: true }) },
    })),
  };

  return (
    <>
      <Navbar />
      <PageTracker />
      <SampleCentreOpened country={country === "AU" ? "au" : "nz"} />
      <main className="pt-[68px] sm:pt-28 pb-16" data-testid="sample-centre">
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd) }} />
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(faqJsonLd) }} />
        <div className="wide-shell">
          <nav aria-label="Breadcrumb" className="mb-1 text-xs text-ink-500" data-testid="sample-centre-breadcrumb">
            <ol className="flex flex-wrap items-center gap-1">
              <li><Link href="/for-centres" className="-my-3 inline-flex min-h-[44px] items-center font-semibold text-clay-700 underline decoration-clay-300 underline-offset-2">For centres</Link></li>
              <li aria-hidden="true">/</li>
              <li aria-current="page">A sample centre</li>
            </ol>
          </nav>
          <p className="text-xs font-bold uppercase tracking-wider text-clay-700">For centre leaders · no account needed</p>
          <h1 className="mt-2 max-w-4xl font-display text-3xl font-bold leading-tight text-ink-900 sm:text-5xl">
            A sample centre. Look around as its leader.
          </h1>
          <p className="mt-3 max-w-3xl text-base leading-relaxed text-ink-600 sm:text-lg">
            Everything here is made up: the centre, its rooms, {centre.educators.join(", ")} and the children. In your own centre you read the stories an educator shares, with the note each came from. Beyond those, the most you see is how many stories she writes, and when.{" "}
            <Link href={other.href} className="font-semibold text-clay-700 underline underline-offset-2">{other.label}</Link>
          </p>

          {/* The three answers first: each one a tap from here, so a leader has all three inside a minute. */}
          <nav aria-label="The three things a leader checks" className="mt-6 grid gap-3 md:grid-cols-3" data-testid="sample-answers">
            <a href="#rooms" className="card flex items-start gap-3 p-4 hover:border-clay-300" data-testid="answer-rooms">
              <Users className="mt-0.5 h-5 w-5 flex-none text-sage-700" aria-hidden="true" />
              <span className="min-w-0">
                <span className="block text-xs font-bold uppercase tracking-wider text-ink-500">1. This month by room</span>
                <span className="mt-0.5 block text-sm font-semibold text-ink-900">
                  {centre.rooms.map((room) => `${room.name}: ${room.stories} ${room.stories === 1 ? "story" : "stories"}`).join(" · ")}
                </span>
              </span>
            </a>
            <a href="#no-story" className="card flex items-start gap-3 p-4 hover:border-clay-300" data-testid="answer-no-story">
              <UserX className="mt-0.5 h-5 w-5 flex-none text-clay-700" aria-hidden="true" />
              <span className="min-w-0">
                <span className="block text-xs font-bold uppercase tracking-wider text-ink-500">2. No story this month</span>
                <span className="mt-0.5 block text-sm font-semibold text-ink-900">
                  {noStoryNames.length ? noStoryNames.join(", ") : "Every child has one"}
                </span>
              </span>
            </a>
            <a href="#check-a-story" className="card flex items-start gap-3 p-4 hover:border-clay-300" data-testid="answer-sources">
              <ListChecks className="mt-0.5 h-5 w-5 flex-none text-sage-700" aria-hidden="true" />
              <span className="min-w-0">
                <span className="block text-xs font-bold uppercase tracking-wider text-ink-500">3. Where each line came from</span>
                <span className="mt-0.5 block text-sm font-semibold text-ink-900">
                  {centre.story ? `${centre.story.author}'s story about ${centre.story.childName}, line by line` : "One story, line by line"}
                </span>
              </span>
            </a>
          </nav>

          <div className="mt-10 space-y-12">
            <SampleStep step={1} value="rooms" id="rooms">
              <div className="flex flex-wrap items-center gap-2">
                <h2 id="rooms-title" className="font-display text-2xl font-bold text-ink-900">This month by room</h2>
                <SampleLabel />
              </div>
              <p className="mt-1 text-sm text-ink-600">The last {SAMPLE_MONTH_DAYS} days, counted from the stories educators share with you.</p>
              <p className="mt-1 text-sm text-ink-600" data-testid="sample-rooms-made-up">Rooms are part of this made-up example. Your own centre page counts stories by educator.</p>
              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                {centre.rooms.map((room) => (
                  <div key={room.key} className="card p-5" data-testid="sample-room">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        {/* Body font: the display face draws the macron in Kererū and Pīwakawaka apart from its letter. */}
                        <p className="text-lg font-bold text-ink-900">{room.name}</p>
                        <p className="text-xs text-ink-500">{room.ages}</p>
                      </div>
                      <SampleLabel />
                    </div>
                    <p className="mt-3 font-display text-3xl font-bold text-ink-900">
                      {room.stories} <span className="text-base font-semibold text-ink-500">{room.stories === 1 ? "story" : "stories"}</span>
                    </p>
                    <p className="mt-1 text-sm text-ink-700">
                      {room.withStory} of {room.children} children have a story{room.educators.length ? `, written by ${room.educators.join(" and ")}` : ""}.
                    </p>
                  </div>
                ))}
              </div>
            </SampleStep>

            <SampleStep step={2} value="no_story" id="no-story">
              <div className="flex flex-wrap items-center gap-2">
                <h2 id="no-story-title" className="font-display text-2xl font-bold text-ink-900">Children with no story this month</h2>
                <SampleLabel />
              </div>
              <p className="mt-1 text-sm text-ink-600">So nobody goes unnoticed. In your own centre, once educators share their stories with you, Child profiles names any child with no captured moment in eight working days, across your stories and theirs.</p>
              <ul className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {centre.withoutStory.map((child) => (
                  <li key={child.id} className="card flex items-center justify-between gap-3 p-4" data-testid="sample-no-story">
                    <span className="min-w-0">
                      <span className="block font-display text-lg font-bold text-ink-900">{child.name}</span>
                      <span className="block text-xs text-ink-500">{child.room}</span>
                    </span>
                    <span className="rounded-full bg-clay-100 px-3 py-1 text-xs font-bold text-clay-800">No story yet</span>
                  </li>
                ))}
              </ul>
              <p className="mt-3 text-sm text-ink-600">
                Educators who keep their drafts private are counted as a number only, never by child. Here, Priya keeps hers private.
              </p>
            </SampleStep>

            {centre.story && (
              <SampleStep step={3} value="sources" id="check-a-story">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 id="check-a-story-title" className="font-display text-2xl font-bold text-ink-900">Check one story: where each line came from</h2>
                  <SampleLabel />
                </div>
                <SourcesLegendLine className="mt-1 max-w-3xl text-sm text-ink-600" />
                <div className="mt-4 grid gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
                  <div className="card p-5">
                    <p className="text-xs font-bold uppercase tracking-wider text-ink-500">{centre.story.author}&apos;s note</p>
                    <SourceNote note={centre.story.note} testId="sample-note" />
                  </div>
                  <div className="card p-5" data-testid="sample-story">
                    <p className="text-xs font-bold uppercase tracking-wider text-ink-500">The story about {centre.story.childName}</p>
                    <div className="mt-3 text-sm leading-relaxed text-ink-800">
                      <SourceLines note={centre.story.note} text={centre.story.text} kind="story" childName={centre.story.childName} audience="leader" />
                    </div>
                    {centre.story.outcomes.length > 0 && (
                      <p className="mt-4 text-xs leading-relaxed text-ink-600">Linked to: {centre.story.outcomes.join(" · ")}</p>
                    )}
                  </div>
                </div>
              </SampleStep>
            )}
          </div>

          {/* 8 Dec 2026: what a leader asks next, each a short answer (prices from lib/plans.ts, the free period from the shared wording). */}
          <section aria-labelledby="sample-questions-title" className="mt-12 max-w-3xl" data-testid="sample-questions">
            <h2 id="sample-questions-title" className="font-display text-2xl font-bold text-ink-900">What a leader asks next</h2>
            <div className="mt-4 space-y-5">
              {questions.map((item) => (
                <div key={item.question}>
                  <h3 className="text-base font-bold text-ink-900">{item.question}</h3>
                  <p className="mt-1 text-sm leading-relaxed text-ink-700"><OfferText text={item.answer} /></p>
                </div>
              ))}
            </div>
          </section>

          <div className="mt-12 rounded-3xl border border-sage-200 bg-sage-50 p-6 text-center sm:p-8">
            <h2 className="font-display text-2xl font-bold text-ink-900">See your own centre like this</h2>
            <p className="mx-auto mt-2 max-w-xl text-sm leading-relaxed text-ink-700">
              <CentreTrialWords initial={centreTrialWordsCapital(new Date())} capital />, no card. Invite your educators and see the stories they share with you.
            </p>
            <div className="mt-5 flex flex-col items-center gap-3">
              <SampleStartButton step={3} className="w-full sm:w-auto" />
              {/* B2 (9 Dec 2026): one proof from /accuracy and what happens next, under the button. */}
              <CentreProofLine trialWords={centreTrialWords(new Date())} className="max-w-xl" />
              <Link href="/for-centres" className="inline-flex min-h-[44px] items-center text-sm font-semibold text-clay-700 underline underline-offset-2">How StoryLoop works for a centre</Link>
            </div>
          </div>

          <div className="mt-10">
            <WalkthroughFilm file={walkthroughFiles(country)?.film ?? null} country={country === "AU" ? "au" : "nz"} />
          </div>
        </div>
      </main>
      <Footer />
    </>
  );
}
