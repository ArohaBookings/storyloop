import type { SeoPage } from "./seo-pages";

/**
 * Two leader and director pages, 3 December 2026 (F12 and F13, lane A).
 *
 * Why. The week of 1 Dec search report: leaders and owners search role and
 * buying words, not tool words. "ERO internal evaluation" is an NZ leader
 * search where StoryLoop has no page, and directors searching for
 * documentation or centre software find nothing from us and no AI answer
 * names us. Each page answers the search first, in plain words, and says what
 * StoryLoop does only where it is true today.
 *
 * Rules kept: no other product is named or hinted at (F13 is a checklist of
 * questions, not a comparison); prices only through the page's own centre
 * button and {centre_trial}; official sources linked at their home pages,
 * never copied. Each page is held by its own switch (lib/held-pages.ts:
 * "ero-internal-evaluation", "choosing-documentation-software"); off, it is
 * not in SEO_PAGES, so it answers 404 and is in no sitemap or list.
 */
export const DEC_2026_PAGES: Record<string, SeoPage> = {
  "ero-internal-evaluation": {
    slug: "ero-internal-evaluation",
    title: "ERO Internal Evaluation in ECE: A Leader's Guide",
    description:
      "What internal evaluation is in early childhood education in Aotearoa, the five steps ERO describes, and how your team's learning stories become evidence.",
    kicker: "For leaders and head teachers · Aotearoa",
    // 8 Dec 2026: the heading carries "ERO" (what leaders type), and the first screen shows a
    // finished, made-up evaluation (components/marketing/EroEvaluationExample, lib/ero-example.ts).
    heading: "ERO internal evaluation, using the stories your team already writes.",
    intro:
      "Internal evaluation is how a service looks at what it does, asks how well it is working for tamariki, and decides what to change. ERO describes it as a cycle of noticing, investigating, collaborative sense-making, prioritising to take action, and monitoring and evaluating impact. The best evidence for most questions is already in your team's learning stories: what tamariki did and said, and how kaiako responded.",
    reviewedAt: "2026-12-09",
    sections: [
      {
        title: "1. Noticing",
        body: "Start from something you see, not a template. \"Our stories rarely show tamariki leading their own learning\" is a good starting point. Read five recent stories from different kaiako and write down what you notice before you decide what it means.",
      },
      {
        title: "2. Investigating",
        body: "Gather what will tell you more: a month of stories for one room, the learning outcomes they link, the children with few or no stories, and what whānau have added. Decide the question first, then the evidence, so nobody collects everything just in case.",
      },
      {
        title: "3. Collaborative sense-making",
        body: "Look at the evidence together. Ask what it shows, what surprises you, and whose voice is missing. Kaiako who wrote the stories often see the pattern fastest when the stories are on the table in front of them.",
      },
      {
        title: "4. Prioritising to take action",
        body: "Choose one or two changes you can make this term, say who will do what, and say what you would expect to see in the stories if it works. A small change that is followed through tells you more than a long plan.",
      },
      {
        title: "5. Monitoring and evaluating impact",
        body: "Come back to the stories after a few weeks. Are tamariki leading more? Are the next steps being acted on? Write down what changed, what did not, and what you will look at next. That record is your internal evaluation.",
      },
      {
        title: "Where StoryLoop fits",
        body: "On a centre plan the leader sees the stories her team shares in one place, can check one with the kaiako's own note beside it, and can see which tamariki have had few stories lately. The noticing and the judgement stay with your team.",
        links: [
          { label: "How StoryLoop works for a centre", href: "/for-centres" },
          // 9 Dec 2026 (BUILD-PLAN-2 A1): held page "professional-growth-cycle-evidence"; liveLinks drops it while off.
          { label: "Professional Growth Cycle evidence for your kaiako", href: "/professional-growth-cycle-evidence" },
        ],
      },
    ],
    faqs: [
      {
        question: "What is internal evaluation in early childhood education?",
        answer:
          "Internal evaluation is a service's own ongoing look at how well its practice is working for children, using evidence, so it can decide what to improve. In Aotearoa ERO describes it as a cycle: noticing, investigating, collaborative sense-making, prioritising to take action, and monitoring and evaluating impact.",
      },
      {
        question: "Can learning stories be evidence for internal evaluation?",
        answer:
          "Yes. Stories show what tamariki did and said, which learning outcomes kaiako saw, and how kaiako responded. Read across a set of stories, they show patterns: who is seen often, who is not, and whether next steps are followed through.",
      },
      {
        question: "How often should a service do internal evaluation?",
        answer:
          "It is ongoing, not a once-a-year event. Many services run one focused evaluation a term on a question that matters to them, and keep a short written record of what they found and changed.",
      },
    ],
    // Checked 8 Dec 2026 against ERO's own pages: the five processes are named in "Effective
    // internal evaluation for improvement"; ERO expects services to use Te Ara Poutama in their
    // internal evaluation. Nothing else on this page is said in ERO's name.
    sources: [
      { label: "ERO: Effective internal evaluation for improvement", url: "https://evidence.ero.govt.nz/documents/effective-internal-evaluation-for-improvement" },
      { label: "ERO: Te Ara Poutama, indicators of quality for early childhood education", url: "https://www.ero.govt.nz/how-ero-reviews/early-childhood-services/akarangi-quality-evaluation/te-ara-poutama-indicators-of-quality-for-early-childhood-education-what-matters" },
    ],
  },
  "choosing-documentation-software": {
    slug: "choosing-documentation-software",
    // 8 Dec 2026: aimed at "childcare documentation software", what Australian leaders type
    // (DATA seat, AI answers N1 and "childcare documentation software"). Still no product named.
    title: "Childcare Documentation Software: 8 Questions to Ask First",
    description:
      "Choosing childcare documentation software? Eight questions a director should ask first: where children's data is stored, who sees it, price, leaving.",
    kicker: "For owners and directors",
    heading: "Childcare documentation software: eight questions to ask first.",
    intro:
      "Good childcare documentation software keeps children's information somewhere you can name, keeps each child's own words, lets a leader check a story quickly, and lets you take everything with you if you leave. These are the eight questions to ask any provider before you sign up, and what to look for in the answer. Under each one is how StoryLoop answers it today.",
    reviewedAt: "2026-12-09",
    sections: [
      {
        title: "1. Where is children's information stored?",
        body: "Ask for the country and the provider, in writing. StoryLoop: in Sydney, Australia.",
        links: [{ label: "Privacy, in plain words", href: "/privacy" }],
      },
      {
        title: "2. Is it used to train AI?",
        body: "Ask whether notes or stories are used to train any model, and under what terms. StoryLoop: no. Notes go to the AI provider under business terms that do not allow training on them.",
        links: [{ label: "Children's information and AI", href: "/safety" }],
      },
      {
        title: "3. Who can see a child's information?",
        body: "Ask what an educator sees, what a leader sees, and whether that can be changed. StoryLoop: an educator sees her own stories; on a centre plan the leader sees the stories her team chooses to share, and beyond those no more than how many stories each educator writes and when.",
      },
      {
        title: "4. Does it keep the child's own words?",
        body: "Ask to see a draft next to the note it came from. StoryLoop keeps the child's words exactly as the educator wrote them and flags any quote it cannot find in the note.",
        links: [{ label: "Twelve real notes and drafts", href: "/examples" }],
      },
      {
        title: "5. Can a leader check a story quickly?",
        body: "Ask how a leader checks quality without reading everything. StoryLoop: an educator sends one story to her leader, who sees the note beside the story and answers in about two minutes, with no account.",
        links: [{ label: "How to check a learning story", href: "/how-to-check-a-learning-story" }],
      },
      {
        title: "6. How is it priced?",
        body: "Ask whether the price is per child, per educator or per centre, and what happens as you grow. StoryLoop: a centre plan is one monthly price for the centre, with unlimited children.",
        links: [{ label: "Pricing", href: "/pricing" }],
      },
      {
        title: "7. Can you try it with your own team first?",
        body: "Ask for a real trial with your own notes, not a demo of someone else's. StoryLoop: centres are {centre_trial}, with no card.",
      },
      {
        title: "8. What happens if you leave?",
        body: "Ask how you get everything out, in what format, and what is deleted. StoryLoop: each educator can download everything she has written, and stories are plain text she can keep.",
        links: [{ label: "Data sheet for centres", href: "/data-sheet" }],
      },
    ],
    faqs: [
      {
        question: "What should a centre look for in documentation software?",
        answer:
          "Where children's information is stored, whether it is used to train AI, who can see it, whether the child's own words are kept, how a leader checks quality, how it is priced, whether you can trial it with your own team, and how you get your records out if you leave.",
      },
      {
        question: "Should we pay per child or per centre?",
        answer:
          "Per-child pricing grows with every enrolment; a flat price per centre stays the same as you fill. Work out both for your own numbers before you choose.",
      },
      {
        question: "Does documentation software replace the educator's judgement?",
        answer:
          "It should not. Look for software where the educator writes from her own observation, checks every word and decides what is shared.",
      },
    ],
  },
};
