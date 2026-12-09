import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { GuideFaq, GuideHero, GuidePage, GuideSection } from "@/components/marketing/Guide";
import ShowLeaderMessage from "@/components/buyer/ShowLeaderMessage";
import CentreTrialWords from "@/components/centre/CentreTrialWords";
import { heldPageOn } from "@/lib/held-pages";
import { centreTrialWordsCapital } from "@/lib/centre-offer";
import { getPlanByKey } from "@/lib/plans";
import { SHOW_YOUR_LEADER_FAQS } from "@/lib/show-your-leader";

/**
 * /show-your-leader (8 Dec 2026, held page "show-your-leader"): the two-minute
 * case an educator forwards to her leader (lib/show-your-leader.ts says why and
 * what it may not promise). Off: 404, not in the sitemap or llms.txt, and no
 * page links to it (lib/buyer-pages.ts isHeldPath). Public, static, no account.
 */

const SITE_URL = "https://storyloop.space";

export function generateMetadata(): Metadata {
  if (!heldPageOn("show-your-leader")) return { robots: { index: false, follow: false } };
  return {
    title: { absolute: "Show your leader StoryLoop: a two-minute case to forward" },
    description:
      "A message to send your centre leader in your own words: your note, your words, every line checked. With the sample centre, data sheet and centre offer.",
    alternates: { canonical: "/show-your-leader" },
    robots: { index: true, follow: true },
    openGraph: {
      title: "Show your leader StoryLoop, in two minutes",
      description: "A message in your own words, the links your leader will ask for, and how to send one of your own stories.",
      url: `${SITE_URL}/show-your-leader`,
      type: "website",
    },
    twitter: {
      card: "summary_large_image",
      title: "Show your leader StoryLoop, in two minutes",
      description: "A message in your own words, the links your leader will ask for, and how to send one of your own stories.",
    },
  };
}

export default function ShowYourLeaderPage() {
  if (!heldPageOn("show-your-leader")) notFound();
  const starter = getPlanByKey("centre_starter");
  const growth = getPlanByKey("centre_growth");
  const sampleCentre = heldPageOn("sample-centre");
  const breadcrumbJsonLd = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "StoryLoop", item: SITE_URL },
      { "@type": "ListItem", position: 2, name: "For educators", item: `${SITE_URL}/for-educators` },
      { "@type": "ListItem", position: 3, name: "Show your leader", item: `${SITE_URL}/show-your-leader` },
    ],
  };
  const faqJsonLd = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: SHOW_YOUR_LEADER_FAQS.map((item) => ({ "@type": "Question", name: item.q, acceptedAnswer: { "@type": "Answer", text: item.a } })),
  };
  const forLeader = [
    ...(sampleCentre ? [{ href: "/sample-centre", title: "A sample centre, no account", body: "A made-up centre to look around as its leader: this month's stories counted, and where each line of a story came from." }] : []),
    { href: "/data-sheet", title: "The data sheet", body: "Where children's information is kept and who processes it, on one page for an owner or board." },
    { href: "/ai-policy", title: "A free AI policy", body: "A responsible AI in documentation policy for your service, written in ten minutes." },
    { href: "/for-centres", title: "StoryLoop for centres", body: "What a leader gets, the centre plans, and how a whole team starts." },
  ];

  return (
    <GuidePage>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(faqJsonLd) }} />
      <GuideHero
        kicker="For educators · takes two minutes"
        updated="8 December 2026"
        title={<>Show your leader, <span className="italic text-clay-700">in two minutes.</span></>}
        answer={
          <p>
            Copy the message below, add your leader&apos;s name and yours, and send it: it answers the two things leaders ask, that the
            stories are still yours and that children&apos;s information is safe. Then send them one of your own stories, with your note beside it.
          </p>
        }
      >
        <div className="mt-6 max-w-2xl" data-testid="show-leader-message">
          <ShowLeaderMessage />
        </div>
      </GuideHero>

      <GuideSection id="your-story" tone="white" kicker="The best proof is yours" title="Then send one of your own stories">
        <p>
          A real story about a child your leader knows says more than any page. In StoryLoop, open a saved story and, under it, open{" "}
          <strong>Send this story to your leader</strong>. Type your leader&apos;s email and StoryLoop emails it for you, or leave it empty
          and tap <strong>Make the link</strong> to send a private link yourself. <strong>See what your leader will see</strong> shows you
          their page first.
        </p>
        <p>
          Your leader reads the story with your note beside it and answers: it looks good, or suggest a change. Once you have seen
          their page, you can tick <strong>Show my leader where each line came from</strong>, and they see the part of your note
          behind each line. They need no account. The link lasts 14 days and you can cancel it.
        </p>
        <p>
          New to StoryLoop? <Link href="/signup" className="font-semibold text-clay-700 underline">Start free</Link> and write one story first:
          three a month are free.
        </p>
      </GuideSection>

      <GuideSection id="for-your-leader" kicker="What your leader will ask for" title="The links in your message">
        <ul className="grid gap-4 sm:grid-cols-2">
          {forLeader.map((item) => (
            <li key={item.href}>
              <Link href={item.href} className="block h-full rounded-3xl border border-clay-100 bg-white p-5 transition-colors hover:border-clay-300" data-track={`show_leader_${item.href.slice(1).replace(/-/g, "_")}`}>
                <span className="font-display text-lg font-bold text-ink-900">{item.title}</span>
                <span className="mt-1 block text-base leading-relaxed text-ink-600">{item.body}</span>
              </Link>
            </li>
          ))}
        </ul>
      </GuideSection>

      <GuideSection id="centre-offer" tone="white" kicker="If your centre wants it" title="One price for the whole team">
        <p data-testid="show-leader-offer">
          <strong><CentreTrialWords initial={centreTrialWordsCapital(new Date())} capital />, no card needed.</strong> Then Centre Starter is
          NZ${starter.price.NZD} or A${starter.price.AUD} a month for up to {starter.seats} educators, and Centre Growth NZ${growth.price.NZD} or
          A${growth.price.AUD} for up to {growth.seats}. Children are unlimited and there is no per-child fee. Your leader starts it from{" "}
          <Link href="/for-centres" className="font-semibold text-clay-700 underline">StoryLoop for centres</Link>.
        </p>
      </GuideSection>

      <GuideSection id="faq" title="What a leader asks">
        <GuideFaq items={SHOW_YOUR_LEADER_FAQS} />
      </GuideSection>
    </GuidePage>
  );
}
