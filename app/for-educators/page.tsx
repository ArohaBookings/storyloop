import type { Metadata } from "next";
import Link from "next/link";
import { BookOpenCheck, Mic, MessageCircleHeart, QrCode, UsersRound, Wand2, Camera } from "lucide-react";
import { GuideCta, GuideFaq, GuideFigure, GuideHero, GuidePage, GuideSection, RELATED, RelatedGuides } from "@/components/marketing/Guide";
import { ACCURACY_REPORT as R } from "@/lib/accuracy-report";
import { heldPageOn } from "@/lib/held-pages";
import EducatorQuotes from "@/components/landing/EducatorQuotes";

export const metadata: Metadata = {
  // 15 Dec 2026 re-aim at "learning stories app": in the 28 days to 13 Dec this page had 45 impressions, 1 click
  // and position 14.1, and no page of ours had "app" in its title while we sat at #12 for "learning stories app nz".
  title: { absolute: "Learning stories app for educators | StoryLoop" },
  description:
    "A learning stories app for educators: type, say or photograph a note, get a draft with Te Whāriki or EYLF links, then check every word. 3 stories a month free.",
  alternates: { canonical: "https://storyloop.space/for-educators" },
  openGraph: { title: "StoryLoop for educators", description: "Finish the learning story before you leave, not at 9pm.", url: "https://storyloop.space/for-educators", type: "website" },
};

const FEATURES = [
  { icon: Mic, title: "Say it instead of typing it", body: "Record a voice memo after play; StoryLoop turns it into text and drafts from it.", plan: "Every plan" },
  { icon: Camera, title: "Or photograph your notes", body: "Jotted it on paper? Take a photo of the page and the words land in the box, ready for you to check. Notes only, never children.", plan: "Every plan" },
  { icon: BookOpenCheck, title: "Children's words kept exactly", body: "Quotes are checked against your note, and anything the draft assumed is listed for you.", plan: "Every plan" },
  { icon: UsersRound, title: "One moment, many children", body: "Five children in the hut you built together? One note becomes a story for each child, using only their part of it.", plan: "Every plan" },
  { icon: Wand2, title: "Quill, for the last 10%", body: "Highlight a line and ask for it warmer, shorter or closer to your centre's voice.", plan: "Taste on Educator, unlimited on Pro" },
  { icon: MessageCircleHeart, title: "A version for families", body: "The same story in plain words, with a question to ask at home. Educator Pro adds translation for families who read another language.", plan: "Educator and up" },
  { icon: QrCode, title: "Wall cards", body: "The learning behind a display, in English and ten other languages, with no names, photos or dates.", plan: "Educator and up" },
];

const FAQS = [
  {
    q: "Is it cheating to use AI to write learning stories?",
    a: "Not if you are still the author. You saw the moment, you know the child, and you decide what is true. StoryLoop does the part that takes the time (turning notes into connected paragraphs with curriculum links), and you check every word. A service's AI policy usually says exactly this.",
  },
  {
    q: "Will it sound like me?",
    a: "Choose a tone (natural, warm, professional or simple), add your centre's philosophy and the words you like and avoid, and edit freely. The more of your own detail the note has, the more the draft sounds like you. Read the 12 real drafts on the examples page and judge for yourself.",
  },
  {
    q: "Can I use it on my phone?",
    a: "Yes. It works in the browser on any phone, tablet or computer; there is nothing to install. Record the voice memo on your phone, check the draft on your laptop later if you prefer.",
  },
  {
    q: "My centre already has an app for stories. Can I still use this?",
    a: (
      <>
        Yes. You can start on your own today (check your centre&apos;s policy on children&apos;s information first), and any story copies, prints or
        shares in one tap. Nothing has to change for anyone else, and nothing is shared until you choose.
      </>
    ),
  },
  {
    q: "How much does it cost?",
    a: (
      <>
        Free forever for 3 stories a month, no card. Educator is NZ$21 or A$19 a month for unlimited stories, after a 7-day free trial. Educator Pro is
        NZ$33 or A$29 a month. If your centre pays, one Centre plan covers up to 10 or 25 educators.
        {/* 8 Dec 2026: the page she sends her leader (held page "show-your-leader"). */}
        {heldPageOn("show-your-leader") && (
          <>
            {" "}
            <Link href="/show-your-leader" className="font-semibold text-clay-700 underline" data-track="for_educators_show_leader">
              Show your leader, in two minutes
            </Link>
            .
          </>
        )}
      </>
    ),
  },
];

export default function ForEducatorsPage() {
  return (
    <GuidePage>
      <GuideHero
        kicker="For teachers and educators"
        title={<>Finish the learning story <span className="italic text-clay-700">before you leave.</span></>}
        answer={
          <p>
            StoryLoop is a learning stories app that runs in your browser, with nothing to install. Jot a few quick points, record a voice memo after
            play, or photograph the notes you wrote on paper. It drafts the learning story in about{" "}
            {Math.round(R.medianSeconds)} seconds, with Te Whāriki or EYLF links and where to next. You check every word,
            then publish it wherever your centre does. Free for 3 stories a month.
          </p>
        }
        image="/images/scenes/kitchen.jpg"
        imageAlt="An educator at her kitchen table in the evening, smiling at a StoryLoop learning story draft on her laptop"
        imagePosition="60% 50%"
      >
        <div className="mt-6 flex flex-wrap gap-3">
          <Link href="/signup" className="btn-primary">Start free</Link>
          <Link href="/examples" className="btn-secondary">Read real drafts</Link>
        </div>
      </GuideHero>

      <GuideSection id="how" kicker="Your day, not ours" title="From a note after play to a finished story">
        <ol className="grid gap-4">
          {[
            ["In the moment, 30 seconds", "Three or four quick points, or say them into your phone. Write the child's words down as they said them."],
            ["Straight after, under a minute", "StoryLoop drafts the story, the learning, the curriculum links and where to next. Anything it assumed is listed beside it."],
            ["When you have five minutes", "Read it, change what you would say differently, then share the family version or wall card."],
          ].map(([title, body]) => (
            <li key={title} className="rounded-3xl border border-clay-100 bg-white p-5">
              <h3 className="font-display text-xl font-bold text-ink-900">{title}</h3>
              <p className="mt-1 text-base leading-relaxed text-ink-600">{body}</p>
            </li>
          ))}
        </ol>
        <GuideFigure
          src="/images/scenes/classroom.jpg"
          alt="An educator in the room holding an iPad with a StoryLoop draft while two toddlers build with blocks"
          caption="Check the draft on a tablet in the room while the moment is still fresh."
          position="45% 60%"
        />
      </GuideSection>

      <GuideSection id="features" tone="white" kicker="What it does" title="Built around how educators actually work">
        <ul className="grid gap-4 sm:grid-cols-2">
          {FEATURES.map((feature) => (
            <li key={feature.title} className="rounded-3xl border border-clay-100 bg-paper p-5">
              <feature.icon className="h-5 w-5 text-clay-700" strokeWidth={1.9} />
              <h3 className="mt-2 font-display text-lg font-bold text-ink-900">{feature.title}</h3>
              <p className="mt-1 text-base leading-relaxed text-ink-600">{feature.body}</p>
              <p className="mt-2 text-xs font-semibold uppercase tracking-wider text-sage-700">{feature.plan}</p>
            </li>
          ))}
        </ul>
      </GuideSection>

      <GuideSection id="trust" kicker="Before you trust it" title="Tested, and open about what it is still improving">
        <p>
          Every change to how stories are written is tested on the same {R.notes} notes before it ships. In the latest run,{" "}
          <strong>{R.drafts - R.wordsInChildMouth} of {R.drafts} drafts</strong> kept every child&apos;s quote word for word, and{" "}
          <strong>{R.drafts - R.frameworkMixups} of {R.drafts}</strong> used the right framework for their country. What it most
          often needs from you: now and then it writes an interpretation as if it were seen, so read the learning section
          with that in mind. Anything a draft assumed is listed beside it. <Link href="/accuracy" className="font-semibold text-clay-700 underline">Read the full report</Link>.
        </p>
        <p>
          Wondering about AI in your documentation in general?{" "}
          <Link href="/ai-for-early-childhood-educators" className="font-semibold text-clay-700 underline" data-track="for_educators_ai">
            What AI helps an educator with, and what never goes in
          </Link>
          .
        </p>
      </GuideSection>

      <GuideSection id="faq" tone="white" title="Questions educators ask">
        <GuideFaq items={FAQS} />
      </GuideSection>

      <EducatorQuotes className="pt-8" />
      <GuideCta />
      <RelatedGuides links={[RELATED.generator, RELATED.examples, RELATED.template, RELATED.whatIs, RELATED.safety, RELATED.accuracy]} />
    </GuidePage>
  );
}
