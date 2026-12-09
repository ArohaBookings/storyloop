import { educatorOffer } from "./offer-wording";
import { getPlanByKey } from "./plans";

// Prices in the re-aimed titles, descriptions and sections (18 Nov 2026), from
// lib/plans.ts and lib/offer-wording.ts so a search snippet can never drift from checkout.
const EDU_NZ = educatorOffer("NZD").priceLabel;
const EDU_AU = educatorOffer("AUD").priceLabel;
const EDU_TRIAL = educatorOffer("AUD").trialLine;
const STARTER = getPlanByKey("centre_starter");
const GROWTH = getPlanByKey("centre_growth");

export type SeoPage = {
  slug: string;
  title: string;
  description: string;
  kicker: string;
  heading: string;
  intro: string;
  /** `links`: pages a section points on to, shown under its text (18 Nov 2026). */
  sections: Array<{ title: string; body: string; links?: Array<{ label: string; href: string }> }>;
  faqs: Array<{ question: string; answer: string }>;
  reviewedAt?: string;
  sources?: Array<{ label: string; url: string }>;
  /**
   * Long-form, human-written body. This is what turns a thin marketing page
   * into something worth reading and worth ranking. Each block is a heading and
   * a set of plain paragraphs. Kept as data so pages stay easy to edit.
   */
  deepDive?: Array<{ heading: string; paragraphs: string[] }>;
  /** A photograph under the hero. Every screen in these is a real StoryLoop page (scripts/brand). */
  image?: { src: string; alt: string; position?: string };
  /**
   * "Go straight to the official thing": the login, form or guide the searcher
   * came for, shown right under the heading. In the week to 9 Nov 2026 the
   * consent form guide's median visit was 6 seconds and 7 visitors in 10 were
   * gone inside 10: they wanted the form, and the page made them read first.
   * Links open in a new tab so this page stays open behind them. We link to the
   * official page and never host a copy. Check every URL on the day it is added.
   */
  officialLinks?: { heading: string; links: Array<{ label: string; url: string; note?: string }> };
  /**
   * The same topic for another state or step, linked by name on the first
   * screen. These guides were competing for one search (10 Nov 2026: the NSW
   * guide fell from 661 impressions to 0 while the hub and the consent guide
   * showed for NSW searches), so each now says plainly which page is which.
   */
  siblingLinks?: { heading: string; links: Array<{ label: string; href: string }> };
  /**
   * A short checklist on the first screen, for a page whose title promises one
   * (18 Nov 2026 re-aim: "assessment and rating checklist" is what directors
   * type). Each tick is something the page itself explains further down. The
   * note under it says, truthfully, what StoryLoop does for that job, and the
   * link goes on to the page for buyers.
   */
  checklist?: { heading: string; items: string[]; note: string; link: { label: string; href: string } };
};

const sharedFaqs = [
  {
    question: "Does StoryLoop replace educator thinking?",
    answer:
      "No. StoryLoop supports drafting and structure, while educators remain responsible for observation, interpretation, reflection, final editing, and sign-off.",
  },
  {
    question: "Can I edit the generated stories?",
    answer:
      "Yes. Stories are editable after generation and saved in history, so educators can add context, adjust wording, copy, export, or regenerate from the original observation.",
  },
  {
    question: "Does it create generic AI stories?",
    answer:
      "StoryLoop is designed to avoid generic, poetic AI wording. It asks for real observations, keeps claims evidence-based, and links curriculum only when the observation supports it.",
  },
  {
    question: "How many stories are free?",
    answer:
      "The free plan includes 3 learning stories per month. Upgrade prompts are dismissible, and existing history remains available even if the free limit is reached.",
  },
];

export const SEO_PAGES: Record<string, SeoPage> = {

  // Question-shaped rather than comparison-shaped on purpose. A low-authority
  // domain does not win head terms, but it can be the best passage-level answer
  // to a specific question, which is what answer engines retrieve. Every FAQ
  // below leads with a directly quotable sentence for that reason.
  "how-long-should-a-learning-story-take": {
    slug: "how-long-should-a-learning-story-take",
    title: "How Long Should a Learning Story Take to Write?",
    description:
      "How long a learning story really takes, why the blank page costs more than the writing, and what that means for unpaid documentation hours.",
    kicker: "A straight answer",
    heading: "How long should a learning story take to write?",
    intro:
      "Most educators spend 20 to 40 minutes on a single learning story once they sit down with a blank page. Very little of that is writing. It goes on remembering the detail, deciding what the learning was, and finding curriculum wording that fits. Written straight after the moment, from a note taken at the time, the same story is usually a 5 to 10 minute job.",
    sections: [
      {
        title: "The blank page is the expensive part",
        body:
          "Educators know exactly what they saw and why it mattered. What costs time is starting from nothing, hours later, when the specifics have blurred. The moment a child changed their mind, tried a different approach, or said something in their own phrasing is what makes a story worth keeping, and it is the first thing memory loses. A rough note captured at the time removes most of the cost, because the recall work is already done.",
      },
      {
        title: "Length is not prescribed, and shorter is usually better",
        body:
          "Neither Te Whāriki nor the EYLF prescribes a format, a length, or a frequency for documentation. A learning story that names what a child did, what it showed about their thinking, and what you will do next can be three short paragraphs. Longer does not mean stronger. A story padded to look thorough is harder for whānau to read and harder for you to write.",
      },
      {
        title: "What the research says about the time cost",
        body:
          "A national survey of 570 Australian early childhood educators, published in The Australian Educational Researcher in 2025, found more than three-quarters worked an average of nine unpaid hours a week, and two-thirds said workload demands were reducing the quality of care they could give. The study measures total workload rather than documentation alone, so it does not attribute all nine hours to learning stories. It does establish that the unpaid administrative load is real, widespread and measured.",
      },
      {
        title: "A realistic target",
        body:
          "If you capture a two-line note in the moment, 5 to 10 minutes per story is a fair target, including your own editing. If you are writing from memory at 9pm with nothing written down, 20 to 40 minutes is normal and no tool changes that honestly. The fix is not writing faster. It is shortening the gap between the moment and the note.",
      },
      {
        title: "Where StoryLoop fits",
        body:
          "StoryLoop turns a rough note or a voice memo into an editable draft with curriculum links already mapped, so the blank page is gone and the specifics are still sharp. You review and edit every word, then paste it wherever your families read stories, in one tap. The free plan includes three stories a month with no credit card.",
      },
    ],
    faqs: [
      {
        question: "How long should a learning story take to write?",
        answer:
          "Five to ten minutes if you are working from a note taken at the time, and twenty to forty minutes if you are starting from a blank page hours later. The difference is recall, not typing speed.",
      },
      {
        question: "How long should a learning story be?",
        answer:
          "Three short paragraphs is enough for most moments: what the child did, what it showed about their thinking, and what you will do next. Neither Te Whāriki nor the EYLF prescribes a length.",
      },
      {
        question: "How many learning stories should I write per child?",
        answer:
          "There is no regulated number. Neither Te Whāriki nor the EYLF sets a quota per child, per week or per term. Quotas are usually a service-level decision, not a regulatory requirement, and are worth questioning if they are driving unpaid hours.",
      },
      {
        question: "Do educators write learning stories in their own time?",
        answer:
          "Frequently, yes. A 2025 national survey of 570 Australian early childhood educators found more than three-quarters worked an average of nine unpaid hours a week. The survey covers total workload rather than documentation alone.",
      },
      {
        question: "Can AI write a learning story for me?",
        answer:
          "It can write a draft from your observation, but it cannot observe the child or decide what the learning was. StoryLoop drafts from what you actually recorded, flags anything it had to assume, and leaves every judgement and the final edit with you.",
      },
      {
        question: "What is the fastest way to write learning stories?",
        answer:
          "Capture a two-line note or a voice memo in the moment rather than reconstructing it later, then draft from that. The gap between the moment and the note is what costs the time.",
      },
    ],
    reviewedAt: "2026-09-16",
    sources: [
      {
        label: "Harper, Wilson & McGrath-Champ (2025), The Australian Educational Researcher",
        url: "https://link.springer.com/article/10.1007/s13384-025-00847-z",
      },
      {
        label: "University of Sydney, July 2025",
        url: "https://www.sydney.edu.au/news-opinion/news/2025/07/16/childcare-educators-spend-less-than-30-percent-of-time-in-focused-interaction-with-children-research.html",
      },
    ],
  },

  // Aimed at the person who signs off, not the person who writes. Pricing
  // questions are high intent, and explicit visible pricing is one of the four
  // citation gatekeepers SIGIR 2026 measured, so this page answers with numbers.
  "learning-story-software-cost-for-centres": {
    slug: "learning-story-software-cost-for-centres",
    title: "What learning story software costs a centre in 2026",
    description:
      `StoryLoop for a centre: NZ$${STARTER.price.NZD} or A$${STARTER.price.AUD} a month for up to ${STARTER.seats} educators, NZ$${GROWTH.price.NZD} or A$${GROWTH.price.AUD} for ${GROWTH.seats}. Unlimited children, and what to check before you sign.`,
    kicker: "For directors and owners",
    heading: "What does learning story software cost a centre?",
    intro:
      "StoryLoop charges a centre one flat price for the team, with no per-child fee: NZ$109 a month covers ten educators and unlimited children, which works out at about NZ$10.90 per educator. Enrol more children and the price does not move.",
    sections: [
      {
        title: "The price follows the people doing the writing",
        body:
          "Forty children do not create four times the documentation of ten if the same six educators are writing it. So StoryLoop prices a centre by its team: one flat monthly fee for up to ten or twenty-five educators, and every child you enrol is included. A growing centre pays the same next year as it does this month, as long as the team fits the plan.",
      },
      {
        title: "Ask what happens when you enrol twenty more children",
        body:
          "This is the single most useful question at a demo, and the answer is rarely on the pricing page. Ask for the monthly figure at your current roll and at the roll you expect in two years. On StoryLoop centre plans both numbers are the same, because children are unlimited and you are paying for educator seats.",
      },
      {
        title: "Price the learning story work, not the platform",
        body:
          "StoryLoop charges per team with unlimited children, and its value is in the hours a story no longer takes. Work out what it costs per educator per month, then set that against the time it gives back to each of them every week.",
      },
      {
        title: "Weigh it against relief cover",
        body:
          "The honest comparison for an additional tool is what else that money would buy. At NZ$109 a month a centre is weighing roughly three hours of relief cover against every educator getting drafting help all month. That is a decision a manager can usually make alone, which matters more than the number itself: it is the difference between a quick yes and a board paper.",
      },
      {
        title: "Check what the centre can see",
        body:
          "Worth asking of any tool: does buying it give management the right to read everything staff write? On StoryLoop centre plans, leadership reads only what an educator sends or shares, and sharing is off until she turns it on. Beyond that, the most leadership sees is how many stories she writes and when. Documentation is professional work about real children, and a purchase order is not consent.",
      },
    ],
    faqs: [
      {
        question: "What does learning story software cost a centre?",
        answer:
          "StoryLoop charges a flat centre fee with no per-child fee: NZ$109 a month for ten educator seats and unlimited children, or NZ$219 for twenty-five seats.",
      },
      {
        question: "Is it cheaper to buy a centre plan or individual educator plans?",
        answer:
          "A centre plan, once you have about six educators. StoryLoop's Centre Starter works out at roughly NZ$10.90 per educator against NZ$21 for an individual plan, so it is around half the price per head.",
      },
      {
        question: "Does the price go up when we enrol more children?",
        answer:
          "No. StoryLoop centre plans cover unlimited children, so the monthly figure does not change with your roll.",
      },
      {
        question: "Can StoryLoop handle all of our learning stories?",
        answer:
          "Yes. Writing, checking, following each child's learning across stories and sharing with families, for one price per team with unlimited children rather than a fee per child.",
      },
      {
        question: "Can management read what educators write?",
        answer:
          "On StoryLoop, only what an educator sends to be checked or shares by turning sharing on, which she can turn off at any time. Beyond that, the most centre leadership sees is how many stories she writes and when.",
      },
      {
        question: "Is there a free way to try it before committing a centre budget?",
        answer:
          "Yes. The free plan includes three stories a month with no credit card, so an educator can test the output on a real observation before anyone signs anything.",
      },
    ],
    reviewedAt: "2026-09-17",
  },

  "nz-learning-stories": {
    slug: "nz-learning-stories",
    title: "NZ Learning Stories with Te Whāriki Links",
    description:
      "Draft New Zealand early childhood learning stories with Te Whāriki strands, learning outcomes, dispositions, child voice, and practical next steps.",
    kicker: "Aotearoa New Zealand",
    heading: "NZ learning stories that respect Te Whāriki and educator judgement.",
    intro:
      "StoryLoop helps kaiako turn real observations into editable learning story drafts that connect naturally with Te Whāriki, learning dispositions, whānau connection, and responding.",
    sections: [
      {
        title: "Te Whāriki-aware, not checklist-driven",
        body:
          "StoryLoop treats Mana atua, Mana whenua, Mana tangata, Mana reo, and Mana aotūroa as strands, then links to relevant learning outcome ideas with a short explanation of why the observation fits.",
      },
      {
        title: "Built for real centre practice",
        body:
          "Use a voice note after outdoor play, type quick bullets during rest time, or paste rough notes from your planning book. The result is a first draft that still needs educator review.",
        // 9 Dec 2026 (BUILD-PLAN-2 A1): held page "professional-growth-cycle-evidence"; liveLinks drops it while off.
        links: [{ label: "Professional Growth Cycle evidence: the practice your stories already show", href: "/professional-growth-cycle-evidence" }],
      },
      {
        title: "Optional Kōwhiti and Tapasā lenses",
        body:
          "Kōwhiti Whakapae and Tapasā references are optional and only appear when relevant, so stories stay thoughtful rather than tokenistic.",
      },
    ],
    faqs: [
      { question: "Does StoryLoop support Te Whāriki?", answer: "Yes. Choose New Zealand mode to draft with Te Whāriki strands, learning outcomes, dispositions, child voice, and next steps." },
      { question: "Can it add more te reo Māori?", answer: "Yes. You can choose low, medium, or high te reo Māori support. StoryLoop keeps it natural and avoids random phrases." },
      ...sharedFaqs,
    ],
  },
  "australia-eylf-learning-stories": {
    slug: "australia-eylf-learning-stories",
    title: "EYLF Learning Stories for Australian Educators",
    description:
      "Create editable EYLF V2.0 learning story drafts for Australian early childhood settings with outcomes, dispositions, child voice, and next steps.",
    kicker: "Australia EYLF",
    heading: "EYLF learning stories that sound like an educator wrote them.",
    intro:
      "StoryLoop supports Australian educators with plain-language learning story drafts connected to EYLF V2.0 outcomes, without turning the story into policy-speak.",
    sections: [
      {
        title: "Aligned with broad EYLF outcomes",
        body:
          "StoryLoop links to the five EYLF learning outcomes only when the observation supports them, with attention to identity, community, wellbeing, confident learning, and communication.",
      },
      {
        title: "Useful for new and experienced educators",
        body:
          "New educators get help with structure and wording. Experienced educators get a faster first draft they can refine with their own professional judgement.",
      },
      {
        title: "Voice notes or bullet points",
        body:
          "Record or type the real moment, then review an editable draft with outcomes, learning dispositions, and practical responding ideas.",
      },
    ],
    faqs: [
      { question: "Does StoryLoop support EYLF?", answer: "Yes. Australian mode uses EYLF V2.0 learning outcomes and keeps the link grounded in what the educator observed." },
      { question: "Is it suitable for experienced educators?", answer: "Yes. It is not a replacement for professional judgement; it is a drafting tool to reduce backlog and support reflective wording." },
      ...sharedFaqs,
    ],
  },
  "learning-story-generator": {
    slug: "learning-story-generator",
    image: { src: "/images/scenes/kitchen.jpg", alt: "An educator smiling at a StoryLoop learning story draft on her laptop in the evening", position: "62% 50%" },
    // Re-aimed 18 Nov 2026 at the tool searches buyers type ("ai learning story generator",
    // "writing learning stories with ai"), from the 18 Nov 2026 search research.
    title: "AI learning story generator for Te Whāriki and EYLF",
    description:
      "Type, say or photograph your note. StoryLoop writes the learning story with Te Whāriki or EYLF V2.0 links in about a minute. Free for 3 stories a month.",
    kicker: "Learning story generator",
    heading: "Your note in, a learning story out, in about a minute.",
    // 3 Dec 2026 (F3, position 4.9): the first answer says plainly what the generator does.
    intro:
      "StoryLoop is a learning story generator for early childhood educators. You type, say or photograph a rough note, and it writes a learning story draft with Te Whāriki or EYLF V2.0 links in about a minute, with the child's words kept exactly as you wrote them. You check and edit every word before it goes anywhere.",
    sections: [
      {
        title: "Structured enough to help, flexible enough to edit",
        body:
          "Each draft can include a title, observation, learning noticed, child voice, curriculum links, dispositions, responding ideas, and a family-friendly summary when needed.",
      },
      {
        title: "Natural educator voice by default",
        body:
          "The default writing avoids oversized words, generic praise, and overly poetic phrasing. You can choose natural, warm reflective, professional, or simple tone.",
      },
      {
        title: "Made for mobile documentation",
        body:
          "StoryLoop works on phone-friendly flows, so educators can capture moments close to when they happen instead of rebuilding the story at the end of the week.",
      },
      {
        title: "Writing learning stories with AI, safely",
        body:
          "The child's words stay exactly as you wrote them, and every draft lists anything it had to assume. Use first names only. Notes are stored in Sydney, Australia, and to write a draft a note goes to an AI provider in the United States, under business terms that do not allow it to be used to train their models. You check every line before anything is shared.",
      },
      {
        title: "What it costs",
        body:
          `Free for 3 stories a month, no card. Educator is ${EDU_NZ} or ${EDU_AU} a month for unlimited stories, after a ${EDU_TRIAL}. Centre plans start at NZ$${STARTER.price.NZD} or A$${STARTER.price.AUD} a month for up to ${STARTER.seats} educators, with unlimited children.`,
      },
    ],
    faqs: [
      { question: "What is StoryLoop?", answer: "StoryLoop is an early childhood documentation tool that helps educators draft learning stories from real observations, voice notes, or bullet points." },
      { question: "Can I use voice notes?", answer: "Yes. Supported browsers can record microphone audio directly. If live recording is unavailable, educators can type bullet points or upload an audio file." },
      ...sharedFaqs,
    ],
  },
  "today-loop-ece": {
    slug: "today-loop-ece",
    title: "Today Loop for ECE Observation and Planning",
    description:
      "Capture real ECE moments in seconds, revisit open next steps, and decide later what deserves a learning story or planning response.",
    kicker: "Daily ECE workflow",
    heading: "Capture the moment now. Make the documentation decision later.",
    intro:
      "Today Loop is a lightweight daily observation inbox for early childhood educators. It brings forward unfinished moments and open next steps without turning children into scores or asking educators to complete another daily sheet.",
    sections: [
      {
        title: "A daily focus drawn from work you already did",
        body:
          "StoryLoop surfaces up to three prompts from unfinished captures, open next steps, and saved story history. The prompts are for attention and follow-up, not compliance or educator surveillance.",
      },
      {
        title: "Text-first capture in roughly 20 seconds",
        body:
          "Save one real action, quote, attempt, change, or question. A child is optional, a photo is never required, and analysis can wait until there is time away from the floor.",
      },
      {
        title: "An inbox designed to be cleared",
        body:
          "A moment can become a learning story, be held for planning, or be archived. StoryLoop does not suggest that every observation needs a polished story.",
      },
    ],
    deepDive: [
      {
        heading: "Why the daily workflow starts with less data entry",
        paragraphs: [
          "A 2025 Australian study reported that educators spent less than 30 percent of their day in focused interaction with children, while many also reported substantial unpaid work. A daily feature that creates another compulsory form would make the wrong problem bigger.",
          "Today Loop therefore keeps the capture small and the decision explicit. It is a memory and follow-up tool, not an attendance, routine, incident, consent, or regulatory records system.",
        ],
      },
      {
        heading: "How it fits assessment and planning in Aotearoa",
        paragraphs: [
          "Te Whāriki guidance describes assessment and planning through noticing, recognising, responding, recording and revisiting, supported by formal and informal assessment and partnership with whānau.",
          "Today Loop supports the noticing and revisiting rhythm while leaving the educator to decide what should be formally recorded and shared.",
        ],
      },
      {
        heading: "Why a photo is never required",
        paragraphs: [
          "Australian child-safety changes place stronger expectations on policies for taking, using, storing and destroying images, including authorised-device practices. A text-first capture gives educators a useful default when an image is unnecessary.",
          "Each service remains responsible for its own policies, consent, records and approved systems. StoryLoop helps with drafting and reflection; it does not replace those obligations.",
        ],
      },
    ],
    faqs: [
      {
        question: "Do I have to capture a moment every day?",
        answer: "No. Today Loop is available when it helps. An empty inbox is treated as a healthy state, not a missed target.",
      },
      {
        question: "Does every Today Loop moment become a story?",
        answer: "No. You choose whether to turn it into a story, hold it for planning, or archive it.",
      },
      {
        question: "How much of Today Loop is free?",
        answer: "The Free plan includes 10 captured moments per month. Educator and higher plans include unlimited captured moments.",
      },
      ...sharedFaqs,
    ],
    reviewedAt: "2026-07-29",
    sources: [
      {
        label: "University of Sydney: educator workload and child-facing time (2025)",
        url: "https://www.sydney.edu.au/news-opinion/news/2025/07/16/childcare-educators-spend-less-than-30-percent-of-time-in-focused-interaction-with-children-research.html",
      },
      {
        label: "New Zealand Ministry of Education: Assessment, planning and evaluation",
        url: "https://tewhariki.tahurangi.education.govt.nz/te-whariki-online/assessment-planning-and-evaluation/5637165598.p",
      },
      {
        label: "ACECQA: National Model Code for taking images or videos",
        url: "https://www.acecqa.gov.au/national-model-code-images-ecec",
      },
    ],
  },
  "story-quality-check": {
    slug: "story-quality-check",
    title: "Story Quality Check for Learning Stories",
    description:
      "StoryLoop reviews learning story drafts for tone, evidence, child voice, curriculum fit, next steps and invented-detail risk before educators edit.",
    kicker: "Educator review helper",
    heading: "A story quality check before the draft reaches you.",
    intro:
      "StoryLoop is built to improve drafts before educators see them, then keep final judgement with the educator. The quality check looks for real evidence, natural educator voice, practical responses, and curriculum links that fit.",
    sections: [
      {
        title: "Evidence stays first",
        body:
          "The review checks that learning claims connect back to the observation and that saved child context is not treated as evidence from today.",
      },
      {
        title: "Less generic AI writing",
        body:
          "The draft improvement pass looks for wording that is too poetic, too generic, or too AI-sounding, then revises toward plain educator language.",
      },
      {
        title: "Educator control remains",
        body:
          "The quality check is a helper, not compliance or sign-off. Educators still review the draft, add local knowledge, and decide what is accurate enough to share.",
      },
    ],
    faqs: [
      { question: "Is the quality check a compliance check?", answer: "No. StoryLoop calls it a story quality check because it supports educator review without replacing professional judgement." },
      { question: "What does the quality check look for?", answer: "It checks educator tone, child voice, learning dispositions, framework fit, next steps, invented-detail risk, and whether the interpretation is connected to evidence." },
      ...sharedFaqs,
    ],
  },
  "backlog-rescue-learning-stories": {
    slug: "backlog-rescue-learning-stories",
    title: "Backlog Rescue for Learning Stories",
    description:
      "Paste multiple rough ECE observations and let StoryLoop help prioritise full learning stories, short updates, and documentation next steps.",
    kicker: "Backlog Rescue",
    heading: "Sort the week’s observations before writing every story.",
    intro:
      "Backlog Rescue helps educators paste multiple rough notes, then identify which moments deserve a full learning story and which can become short updates or be combined.",
    sections: [
      {
        title: "Prioritise the strongest evidence",
        body:
          "StoryLoop looks for moments with clear learning, child agency, problem solving, communication, relationships, or repeated interest so educators can start with the highest-value stories.",
      },
      {
        title: "Short update or full story",
        body:
          "Not every observation needs a full story. Backlog Rescue suggests a practical documentation level so educators can clear backlog without lowering quality.",
      },
      {
        title: "Move from sorting to drafting",
        body:
          "Once a candidate is selected, the cleaned observation can move straight into the learning story generator with the educator still reviewing the final draft.",
      },
    ],
    faqs: [
      { question: "Does Backlog Rescue write all stories at once?", answer: "No. It sorts and prioritises first, then educators choose which observation to draft." },
      { question: "Is it useful for centres?", answer: "Yes. It is especially useful when teams are catching up after a busy week and need a calm way to decide what to document first." },
      ...sharedFaqs,
    ],
  },
  "centre-voice-learning-stories": {
    slug: "centre-voice-learning-stories",
    title: "Centre Voice Memory for Learning Stories",
    description:
      "Save centre philosophy, preferred tone, story length, liked phrases, and avoided phrases so StoryLoop drafts closer to your service voice.",
    kicker: "Centre voice",
    heading: "Learning stories that can sound more like your centre.",
    intro:
      "Centre Voice Memory lets educators or centre teams save a philosophy, preferred wording, and phrases to avoid so future drafts match local practice more closely.",
    sections: [
      {
        title: "Philosophy shapes tone, not evidence",
        body:
          "Saved philosophy can guide language and emphasis, but StoryLoop still keeps the story grounded in the observation supplied for that day.",
      },
      {
        title: "Reduce repeated editing",
        body:
          "When a centre prefers practical language, certain cultural wording, or a shorter style, those preferences can become part of the drafting context.",
      },
      {
        title: "Built for team rollout",
        body:
          "Centre plans make voice consistency more useful across educators while keeping each story editable and educator-led.",
      },
    ],
    faqs: [
      { question: "Can individual educators use centre voice memory?", answer: "Yes. Individual educators can save personal voice preferences, while centre plans are positioned for shared team rollout." },
      { question: "Will StoryLoop force preferred phrases into every story?", answer: "No. Preferred phrases guide tone only when they fit naturally and are supported by the observation." },
      ...sharedFaqs,
    ],
  },
  "parent-friendly-learning-stories": {
    slug: "parent-friendly-learning-stories",
    image: { src: "/images/scenes/family.jpg", alt: "A parent smiling at a StoryLoop wall card on her phone, her toddler seen from behind", position: "50% 30%" },
    title: "Parent-Friendly Learning Story Versions",
    description:
      "Create shorter, warmer parent-friendly versions of educator learning stories while keeping documentation-focused drafts intact.",
    kicker: "Family communication",
    heading: "Turn an educator draft into a family-friendly version.",
    intro:
      "StoryLoop can create a shorter parent-friendly version after the educator documentation draft, helping families understand the learning without losing the original professional story.",
    sections: [
      {
        title: "Two versions, two jobs",
        body:
          "The educator version can hold curriculum and assessment detail, while the family version is warmer, shorter, and easier to read.",
      },
      {
        title: "No new details added",
        body:
          "The parent-friendly version works from the saved story and does not invent extra actions, quotes, or family context.",
      },
      {
        title: "Useful for whānau communication",
        body:
          "The family version can support a quick home connection while the educator still decides what is appropriate to share.",
      },
    ],
    faqs: [
      { question: "Does the parent-friendly version replace the learning story?", answer: "No. It is an additional version for family communication; the educator documentation draft remains available." },
      { question: "Can I copy it separately?", answer: "Yes. StoryLoop provides a separate parent-friendly text block that can be copied." },
      ...sharedFaqs,
    ],
  },
  "te-whariki-learning-stories": {
    slug: "te-whariki-learning-stories",
    image: { src: "/images/scenes/classroom.jpg", alt: "An educator holds an iPad with a Te Whāriki learning story draft while two toddlers, seen from behind, build with blocks", position: "50% 55%" },
    title: "Te Whāriki learning stories, written from your notes",
    description:
      "Learning stories linked to Te Whāriki strands and outcomes, written from a quick note or voice memo. You check every word. Free for 3 stories a month.",
    kicker: "Te Whāriki",
    // Two lines on a 393px phone, so the note box and its Write button fit on the first screen.
    heading: "Te Whāriki learning stories from your own note.",
    intro:
      "StoryLoop helps kaiako describe observed learning through Te Whāriki strands, outcome ideas, dispositions, working theories, and practical next steps.",
    sections: [
      {
        title: "Strands are treated correctly",
        body:
          "StoryLoop names strands such as Mana aotūroa | Exploration and then explains the related learning outcome idea, rather than treating Exploration or Communication as generic outcomes.",
      },
      {
        title: "Dispositions are visible in the story",
        body:
          "Curiosity, perseverance, inventiveness, collaboration, empathy, resilience, safe risk-taking, and problem solving are woven in when they are visible in the observation.",
      },
      {
        title: "Responding is practical",
        body:
          "Next steps are written as usable teaching responses, such as adding resources, revisiting the interest, inviting child voice, or sharing a home connection with whānau.",
        // 9 Dec 2026 (BUILD-PLAN-2 A1): held page "professional-growth-cycle-evidence"; liveLinks drops it while off.
        links: [{ label: "Professional Growth Cycle evidence: the practice your stories already show", href: "/professional-growth-cycle-evidence" }],
      },
    ],
    faqs: [
      { question: "Can StoryLoop include Kōwhiti Whakapae?", answer: "Yes, when enabled and relevant. It uses Kōwhiti as a notice, recognise, and respond lens rather than forcing it into every story." },
      { question: "Does it use Te Reo Māori respectfully?", answer: "StoryLoop uses te reo Māori carefully and in context, with low, medium, or high settings so educators can choose what suits their service." },
      ...sharedFaqs,
    ],
  },
  "eylf-learning-stories": {
    slug: "eylf-learning-stories",
    image: { src: "/images/scenes/team.jpg", alt: "Educators planning together with StoryLoop's real example drafts on a laptop", position: "50% 55%" },
    title: "EYLF learning stories from your notes, linked to V2.0",
    description:
      `Write EYLF V2.0 learning stories and observations from a quick note or voice memo. Outcome links with a reason. Free for 3 a month, then ${EDU_AU} a month.`,
    kicker: "EYLF V2.0",
    // Two lines on a 393px phone, so the note box and its Write button fit on the first screen.
    heading: "EYLF learning stories from your own note.",
    intro:
      "StoryLoop supports EYLF-aligned story drafts that stay grounded in the observation, so educators can review, edit, and share with confidence.",
    sections: [
      {
        title: "Outcome links with a reason",
        body:
          "StoryLoop can link observations to EYLF outcomes such as confident and involved learners or effective communicators, with a short explanation of what evidence supports the link.",
      },
      {
        title: "Plain educator language",
        body:
          "The writing is warm and clear without unnecessary academic language, making it easier to edit for families, room leaders, and centre documentation.",
      },
      {
        title: "Backlog support",
        body:
          "Use it to get a first draft moving, then add your local context, child knowledge, and final professional judgement before publishing.",
      },
    ],
    faqs: [
      { question: "Is it suitable for new educators?", answer: "Yes. It helps new educators see how observation, learning, curriculum, dispositions, and responding can fit together." },
      { question: "Is it suitable for experienced educators?", answer: "Yes. Experienced educators can use it as a fast first draft and still refine the interpretation themselves." },
      ...sharedFaqs,
    ],
  },
  "ece-documentation-radar": {
    slug: "ece-documentation-radar",
    title: "ECE Documentation Radar for Early Childhood Centres",
    description:
      "Supportive documentation visibility for centres: open next steps, children needing fresh observations, family reply gaps, and review queues.",
    kicker: "Documentation Radar",
    heading: "See where documentation needs support without turning educators into a leaderboard.",
    intro:
      "Documentation Radar helps directors and room leaders notice practical gaps across recent stories, while keeping the focus on support, planning, and educator wellbeing.",
    sections: [
      {
        title: "Supportive signals, not surveillance",
        body:
          "The radar highlights children needing a fresh observation, open response ideas, unreviewed stories, and family questions waiting for replies.",
      },
      {
        title: "Planning from actual stories",
        body:
          "Signals are built from stories educators already created, so weekly planning conversations can start from real evidence rather than another blank form.",
      },
    ],
    faqs: [
      { question: "Is this used to rank educators?", answer: "No. The feature is designed for workload support, review health, and planning visibility." },
      { question: "Does it show personal family details?", answer: "It keeps the signal high-level and points educators back to the story for review." },
      ...sharedFaqs,
    ],
  },
  "ai-learning-story-privacy-guard": {
    slug: "ai-learning-story-privacy-guard",
    image: { src: "/images/scenes/office.jpg", alt: "A centre manager reviewing StoryLoop's accuracy report", position: "30% 50%" },
    title: "AI Learning Story Privacy and Evidence Guard",
    description:
      "StoryLoop flags privacy risks, unsupported claims, diagnosis-style language, and extra identifiers before educators share learning stories.",
    kicker: "Privacy guard",
    heading: "AI drafting needs a visible privacy and evidence check.",
    intro:
      "StoryLoop keeps educator judgement central by showing evidence anchors, assumptions, privacy flags, and teacher review checks beside each draft.",
    sections: [
      {
        title: "Flags risk before sharing",
        body:
          "The Privacy + Evidence Guardian looks for sensitive family detail, diagnosis-style wording, unsupported certainty, and identifiers that do not belong in a learning story.",
      },
      {
        title: "Teacher review stays required",
        body:
          "StoryLoop does not sign off a story. It gives educators a clearer checklist so they can make the final professional decision.",
      },
    ],
    faqs: [
      { question: "Does this replace centre privacy policy?", answer: "No. It supports review, but centres should still follow their own policies and family consent settings." },
      { question: "Does StoryLoop diagnose children?", answer: "No. It is not a diagnostic tool and flags diagnosis-style wording for review." },
      ...sharedFaqs,
    ],
  },
  "early-childhood-centre-roi-dashboard": {
    slug: "early-childhood-centre-roi-dashboard",
    title: "Early Childhood Centre Documentation ROI Dashboard",
    description:
      "Show stories created, estimated time saved, backlog cleared, family loops, review completion, and planning signals for centre rollout.",
    kicker: "Centre ROI",
    heading: "Prove documentation support is saving time and improving follow-through.",
    intro:
      "StoryLoop's Centre Growth dashboard helps directors justify the subscription with practical usage and workload signals, without ranking educators.",
    sections: [
      {
        title: "Designed for directors and owners",
        body:
          "The dashboard estimates time saved, stories created, backlog cleared, review completion, and family reply activity.",
      },
      {
        title: "Built around support",
        body:
          "Signals are framed as coaching and planning prompts, not performance surveillance.",
      },
    ],
    faqs: [
      { question: "What does the ROI dashboard measure?", answer: "It measures usage and workflow signals such as stories created, estimated time saved, backlog support, reviews, family loops, and planning gaps." },
      { question: "Can it help justify a centre subscription?", answer: "Yes. It gives directors a simple way to explain why documentation support is saving staff time." },
      ...sharedFaqs,
    ],
  },
  pricing: {
    slug: "pricing",
    title: `StoryLoop pricing: free, then ${EDU_NZ} or ${EDU_AU} a month`,
    // Prices in plain words in both currencies. The table below is a client
    // component that renders AUD on the server, so search engines and AI
    // answer engines only ever saw Australian prices (checked 26 Sep 2026).
    description:
      `Start free with 3 learning stories a month. Educator ${EDU_NZ} or ${EDU_AU} a month. Centre plans from NZ$${STARTER.price.NZD} or A$${STARTER.price.AUD} for up to ${STARTER.seats} educators, no per-child fee.`,
    kicker: "Pricing",
    // Short on purpose. The old heading ran six lines on a 375px phone and ate
    // the entire first screen of the one page people open to see a number.
    heading: "Start free. Upgrade when it is worth it.",
    intro:
      "Free for 3 learning stories a month, no card. Unlimited stories for one educator is NZ$21 a month in New Zealand or A$19 in Australia, after a 7-day free trial. Centres pay one price for the whole team, from NZ$109 or A$99 a month, {centre_trial} with no card.",
    sections: [
      {
        title: "Free",
        body:
          "NZ$0 and A$0. Three learning stories a month, with Te Whāriki or EYLF V2.0 links, editing and copy. No card, and no time limit.",
      },
      {
        title: "Educator: NZ$21 or A$19 a month",
        body:
          "Unlimited stories for one educator, voice notes and saved history. Starts with a 7-day free trial; cancel in Billing before it ends and you pay nothing.",
        // 8 Dec 2026: the educator who would rather her centre had it (held page "show-your-leader"; liveLinks drops it while off).
        links: [{ label: "Show your leader StoryLoop, in two minutes", href: "/show-your-leader" }],
      },
      {
        title: "Educator Pro: NZ$33 or A$29 a month",
        body:
          "Everything in Educator, plus child profiles that remember each child's interests, family versions you can translate, and unlimited Quill edits. Also a 7-day free trial.",
      },
      {
        title: "Centre Starter: NZ$109 or A$99 a month",
        body:
          "Ten educator seats and any number of children, with shared centre voice, planning and documentation coverage for the team. {Centre_trial}, no card needed.",
      },
      {
        title: "Centre Growth: NZ$219 or A$199 a month",
        body:
          "Twenty-five educator seats and any number of children, with the director's dashboard. {Centre_trial}, no card needed.",
      },
      {
        title: "No surprises",
        body:
          "Prices are per month and billed by Stripe in your own currency. You can cancel any time from Billing, and your stories stay yours and export in one tap either way.",
      },
    ],
    faqs: [
      {
        question: "How much does StoryLoop cost in New Zealand?",
        answer:
          "Free for 3 stories a month. Educator is NZ$21 a month and Educator Pro NZ$33, each after a 7-day free trial. Centre plans are NZ$109 a month for 10 educators or NZ$219 for 25, {centre_trial} with no card.",
      },
      {
        question: "How much does StoryLoop cost in Australia?",
        answer:
          "Free for 3 stories a month. Educator is A$19 a month and Educator Pro A$29, each after a 7-day free trial. Centre plans are A$99 a month for 10 educators or A$199 for 25, {centre_trial} with no card.",
      },
      { question: "Can I manage my subscription?", answer: "Yes. In Billing & plan you can update your card, see your next payment, download receipts, and cancel or keep your plan, all inside StoryLoop." },
      { question: "Do upgrade prompts block history?", answer: "No. Upgrade prompts are dismissible and never block existing story history." },
      ...sharedFaqs,
    ],
  },
  examples: {
    slug: "examples",
    title: "Learning Story Examples",
    description:
      "Examples of early childhood learning story drafts using real observations, curriculum links, dispositions, and responding ideas.",
    kicker: "Examples",
    heading: "Examples of grounded learning story drafts.",
    intro:
      "StoryLoop examples show the difference between rough educator notes and a clearer first draft that can be reviewed, edited, and signed off.",
    sections: [
      {
        title: "Scooter tinkering example",
        body:
          "A child testing a clothes peg as a scooter stopper can show curiosity, inventiveness, perseverance, problem solving, and working theories linked naturally to Mana aotūroa | Exploration.",
      },
      {
        title: "Block building example",
        body:
          "A tower falling and being rebuilt can show resilience, self-regulation, confidence, and persistence without turning the story into a long formal report.",
      },
      {
        title: "Group story time example",
        body:
          "A child joining animal sounds during shared reading can show communication, belonging, child voice, and group participation.",
      },
    ],
    faqs: [
      { question: "Can I regenerate an example in another tone?", answer: "Yes. Saved stories can be regenerated from the original observation using a different tone, depth, or curriculum mode." },
      { question: "Can I copy or export the story?", answer: "Yes. Generated and saved stories can be copied or exported as text." },
      ...sharedFaqs,
    ],
  },
  faq: {
    slug: "faq",
    title: "AI learning stories: questions answered",
    // Reviewed when the homepage questions moved here, so the visible date and
    // the sitemap say when the answers were last checked against the product.
    reviewedAt: "2026-09-23",
    description:
      "Answers about StoryLoop, Te Whāriki, EYLF, voice notes, free stories, editing, educator judgement, and generic AI writing.",
    kicker: "FAQ",
    heading: "Questions educators ask before using StoryLoop.",
    intro:
      "StoryLoop is built as an educator support tool, not a replacement for teacher thinking. These answers explain how it works and where educator judgement remains central.",
    sections: [
      {
        title: "Educator-led by design",
        body:
          "The educator supplies the observation, chooses the curriculum mode and settings, reviews the output, edits wording, and decides what is accurate enough to share.",
      },
      {
        title: "Flexible across NZ and Australia",
        body:
          "Use New Zealand mode for Te Whāriki or Australian mode for EYLF. Settings can be changed per story or saved as defaults.",
      },
      {
        title: "Voice notes and typed notes both work",
        body:
          "Live microphone recording is available in supported browsers. If it is blocked or unavailable, the app keeps the typing and audio-upload fallback visible.",
      },
    ],
    faqs: [
      { question: "What is StoryLoop?", answer: "StoryLoop is an ECE documentation tool that drafts learning stories from real educator observations, voice notes, or bullet points." },
      { question: "Does StoryLoop replace educator thinking?", answer: "No. StoryLoop supports drafting and structure, while educators remain responsible for observation, interpretation, reflection and final editing." },
      { question: "Can I edit the generated stories?", answer: "Yes. Generated stories can be edited immediately, saved in history, copied, exported, and regenerated from the original observation." },
      { question: "Does it support Te Whāriki?", answer: "Yes. NZ mode supports Te Whāriki strands, learning outcome ideas, dispositions, next steps, and optional Kōwhiti Whakapae or Tapasā lenses." },
      { question: "Does it support EYLF?", answer: "Yes. Australia mode supports EYLF V2.0 learning outcomes and keeps links grounded in the observed learning." },
      { question: "Can I use voice notes?", answer: "Yes. Supported browsers can request microphone access. If live recording is not available, you can type bullet points or upload an audio file." },
      { question: "How many stories are free?", answer: "The free plan includes 3 stories per month." },
      { question: "Is it suitable for new educators?", answer: "Yes. It supports structure and wording while still requiring educator review." },
      { question: "Is it suitable for experienced educators?", answer: "Yes. Experienced educators can use it to speed up the first draft and then apply their own judgement and local context." },
      { question: "Does it create generic AI stories?", answer: "StoryLoop is designed to avoid generic AI phrasing by grounding every story in the educator's observation and making curriculum links specific." },
      // Moved here from the homepage in September 2026, when the homepage FAQ was
      // cut to the seven questions a visitor is actually deciding on.
      { question: "Do I need to write a learning story every day?", answer: "No. A captured moment can become a story, be held for planning, or be archived. Not every observation needs formal documentation, and StoryLoop is built around that judgement." },
      { question: "What is Today Loop?", answer: "Today Loop is a daily observation inbox. It surfaces up to three prompts from your own unfinished moments, open next steps and story history, then lets you capture a real moment and decide later whether it needs a story, a planning response, or nothing." },
      { question: "Can StoryLoop handle all of our learning stories?", answer: "Yes: writing, checking, following each child's learning across stories and sharing with families, for one price per team with unlimited children." },
      { question: "What about children's privacy?", answer: "Your observations are not used to train AI models. StoryLoop never keeps children's voice recordings. Wall cards shared with families carry no names, photographs or dates. Nothing is shared until you choose to." },
      { question: "What does a centre plan cost?", answer: "Centre Starter covers up to 10 educators and unlimited children for NZ$109 or A$99 a month. Centre Growth covers up to 25 educators for NZ$219 or A$199. There is no per-child fee, and a centre plan starts {centre_trial} with no card." },
      { question: "Will it put words in the child's mouth?", answer: "Never. A child's quoted words are kept exactly as you wrote them, spelling and all, because how a two-year-old actually said it is the evidence. If you did not record a quote, the story does not invent one." },
      { question: "Will it make things up that I did not see?", answer: "Interpretation is allowed; invention is not. Drafts stay anchored to your observation, and anything the note does not support is raised as an assumption for you to confirm rather than written in as fact." },
      { question: "What happens with sensitive or difficult moments?", answer: "Every draft is scanned before you see it. Diagnosis language, other children's identifying details, sensitive family information, and physical safety incidents are flagged for your review against your own centre's process." },
      { question: "Will every story sound the same?", answer: "They are written to read one of a kind. Run the same note twice and you get two genuinely different stories, because a folder of near-identical documentation helps nobody." },
      { question: "Am I locked in?", answer: "No. Your stories stay yours, editable and yours to copy, print or download. Cancel whenever you like and everything you have written stays in your account." },
    ],
  },
  "eylf-planning-cycle": {
    slug: "eylf-planning-cycle",
    title: "EYLF Planning Cycle: From Observation to Response",
    description:
      "A practical educator guide to using observation, analysis, planning, implementation, and reflection within EYLF V2.0 documentation.",
    kicker: "Educator guide · Australia",
    heading: "Use the EYLF planning cycle without turning documentation into a checklist.",
    intro:
      "A strong learning story is one part of an ongoing cycle. The useful question is not only what happened, but what the educator noticed, how the child’s learning was interpreted, and what response was later revisited.",
    reviewedAt: "2026-06-14",
    sections: [
      {
        title: "Observe specific actions",
        body:
          "Record what the child did, said, changed, repeated, or communicated. Concrete details give later interpretation something real to stand on.",
      },
      {
        title: "Analyse with restraint",
        body:
          "Connect the moment to relevant EYLF learning outcomes, principles, or practices only where the evidence supports the link. One clear connection is stronger than five generic tags.",
      },
      {
        title: "Plan, respond, revisit",
        body:
          "Choose a practical response, then notice what happens when the interest or strategy appears again. Reflection becomes more useful when it changes what educators do next.",
      },
    ],
    faqs: [
      {
        question: "Does every observation need all five EYLF outcomes?",
        answer:
          "No. Outcomes are broad and interconnected, but documentation should use the most relevant links rather than forcing every outcome into one moment.",
      },
      {
        question: "What makes a useful follow-up?",
        answer:
          "A useful follow-up names something observable to revisit, such as a strategy, phrase, relationship, working theory, or way the child responds to a new material.",
      },
      ...sharedFaqs,
    ],
    sources: [
      {
        label: "Australian Government Department of Education: Early Years Learning Framework",
        url: "https://www.education.gov.au/early-childhood/resources/early-years-learning-framework",
      },
      {
        label: "Australian Government Department of Education: National Quality Framework",
        url: "https://www.education.gov.au/early-childhood/about/quality-and-safety/national-quality-framework",
      },
    ],
  },
  // Term 4 is transition statement season in Australia, and educators search
  // for help while they write. Every obligation below is quoted or closely
  // paraphrased from the state's own page (reviewed 2026-09-17). States we did
  // not verify are not described, only pointed back to their department.
  "transition-to-school-statement": {
    slug: "transition-to-school-statement",
    // 27 Oct 2026: 583 impressions in a week at peak season; searchers type
    // "transition statement examples 2026" and "nsw" / "qld" / "tlds".
    title: "Transition to School Statement Examples 2026 (VIC, NSW, QLD)",
    description:
      "Example wording for a 2026 transition to school statement, what Victoria (TLDS), NSW and Queensland ask for, and a draft from your own notes.",
    kicker: "Educator guide · Term 4",
    heading: "Write a transition statement from a year of noticing, not a week of remembering.",
    siblingLinks: {
      heading: "Which statement are you writing?",
      links: [
        { label: "Victoria: TLDS", href: "/tlds-examples" },
        { label: "NSW: Transition to School Statement", href: "/nsw-transition-to-school-statement" },
        { label: "Queensland: kindergarten transition statement", href: "/qld-kindergarten-transition-statement" },
        { label: "Consent forms", href: "/transition-statement-consent-form" },
      ],
    },

    intro:
      "A transition statement is the one document a new teacher is most likely to read before a child walks in. The hard part is rarely the form. It is finding, in November, the real moments that show who this child is. This guide covers what each state asks for and how to have that evidence ready.",
    reviewedAt: "2026-09-17",
    sections: [
      {
        title: "Know what your state asks for",
        body:
          "Victoria's TLDS is a kindergarten funding requirement. NSW services with Start Strong funding must complete a Transition to School Statement. Queensland's approved kindergartens complete one in November. New Zealand has no national statement. Details for each are below.",
      },
      {
        title: "Write from strengths and evidence",
        body:
          "Describe what the child does, how they learn best and what helps them, using moments you actually saw. Leave out labels you are not qualified to give, comparisons with other children and anything you could not point to in your documentation. The easiest statements come from short stories written through the year.",
        links: [{ label: "EYLF observation examples, from the rough note", href: "/eylf-observation-examples" }],
      },
      {
        title: "Bring the family and child in",
        body:
          "Families know things no service does, and several states build their voice into the statement itself. Victoria's TLDS includes a section for the child and one for the family, and families must be able to opt out of it being shared with the school.",
      },
    ],
    faqs: [
      {
        question: "Is a transition to school statement compulsory?",
        answer:
          "It depends where you are and how your service is funded. In Victoria a TLDS is a kindergarten funding requirement for every child moving to school. In NSW it is required for services receiving Start Strong funding and recommended for others. In Queensland approved and funded kindergarten providers are expected to complete one. New Zealand has no national requirement. For other states and territories, check your education department's current guidance.",
      },
      {
        question: "Do families have to agree before the statement goes to the school?",
        answer:
          "Follow your state's process and your service's privacy policy. Victoria requires that families receive the completed TLDS and are given the chance to opt out of it being shared with the school. Queensland's online Kindergarten Transition Statement application is used with parent or carer consent, with a template available where consent is not given.",
      },
      {
        question: "When should I start gathering evidence?",
        answer:
          "From the start of the year. Victoria's online TLDS tool opens around July, and Queensland statements are completed in November, but the statement is only as good as the observations behind it. A few specific, dated moments across the year say far more than a summary written from memory.",
      },
      {
        question: "Can I use AI to write a transition statement?",
        answer:
          "The statement is a professional judgement about a real child, so an educator has to write and stand behind it. Do not put identifying information about a child into a general AI tool. StoryLoop's transition pack does not write anything: it gathers the stories, the child's voice and the family's words you have already recorded onto one page, for you to draw on when you complete the official statement.",
      },
      {
        question: "What about New Zealand?",
        answer:
          "There is no national transition statement in Aotearoa, and because most children start school around their fifth birthday, transitions happen all year rather than in one end-of-year rush. Te Whāriki treats pathways to school and kura as part of the curriculum, and many services share a child's learning stories with whānau and, with their agreement, with the new school.",
      },
      ...sharedFaqs,
    ],
    sources: [
      {
        label: "Victorian Government: Transition Learning and Development Statements",
        url: "https://www.vic.gov.au/transition-learning-and-development-statements",
      },
      {
        label: "NSW Department of Education: Transition to school",
        url: "https://education.nsw.gov.au/early-childhood-education/ecec-resource-library/transition-to-school",
      },
      {
        label: "Queensland Government: Transition statements",
        url: "https://earlychildhood.qld.gov.au/early-years/transitions/moving-to-school/transition-statements",
      },
      {
        label: "QCAA: Kindergarten transition statements",
        url: "https://www.qcaa.qld.edu.au/kindergarten/transition-statements",
      },
    ],
  },
  // Directors and educational leaders preparing for assessment and rating are
  // the people who buy centre plans. Every statement about what assessors look
  // for paraphrases ACECQA's Guide to the NQF, Standard 1.3 (read 2026-09-17).
  "nqs-standard-1-3-assessment-and-planning": {
    slug: "nqs-standard-1-3-assessment-and-planning",
    // Builder X3, 25 Nov 2026: leaders search "nqs quality area 1" (AU 100-1K a month); this page had 44 impressions at 8.1.
    title: "NQS Quality Area 1, Standard 1.3: Assessment and Planning",
    description:
      "What assessors look for in NQS Quality Area 1, elements 1.3.1, 1.3.2 and 1.3.3, and how your team's learning stories show the planning cycle.",
    kicker: "Director guide · Australia",
    heading: "Show the whole planning cycle, not a pile of stories.",
    intro:
      "Standard 1.3 is the part of NQS Quality Area 1 where documentation is read, and your team's learning stories are its evidence. It asks whether educators take a planned and reflective approach to each child's program. Most services have plenty of documentation. What is often missing is the thread from an observation to what was planned, what happened next and what educators thought about it. This guide sets out what ACECQA's guidance says and how to make that thread visible.",
    reviewedAt: "2026-09-17",
    sections: [
      {
        title: "1.3.1 Assessment and planning cycle",
        body:
          "Each child's learning is assessed as part of an ongoing cycle of observing, analysing, documenting, planning, implementing and reflecting. ACECQA is clear that there is no one way to document it. Assessors look for the cycle, not a format.",
        links: [
          { label: "The NQS in plain words, all 7 quality areas", href: "/nqs-standards" },
          { label: "How to check a learning story in two minutes", href: "/how-to-check-a-learning-story" },
          // Held until its switch is on (lib/held-pages.ts "qip-childcare"): liveLinks drops it until then.
          { label: "Your QIP for Quality Area 1, with two examples", href: "/qip-childcare" },
        ],
      },
      {
        title: "1.3.2 Critical reflection",
        body:
          "Critical reflection on children's learning, individually and in groups, should drive planning. Assessors may sight reflection journals or jottings and ask how reflection has actually changed the program.",
      },
      {
        title: "1.3.3 Information for families",
        body:
          "Families are informed about the program and their child's progress in ways that suit them. Assessors may look for a communication approach agreed with families, point-in-time progress summaries and transition statements for children starting school.",
      },
    ],
    faqs: [
      {
        question: "Is there a required format for documentation under the NQS?",
        answer:
          "No. ACECQA's guidance says there is no one way to meet documentation requirements under the NQF. Services choose methods that suit their children, families and community, using professional judgement. What matters is that the assessment and planning cycle is visible.",
      },
      {
        question: "What might an assessor ask to see for element 1.3.1?",
        answer:
          "ACECQA's guidance lists things like information showing educators understand each child over time, evidence that families contributed and children's views were sought, documented analysis of each child's learning using the learning outcomes as reference points, and clear information for families about what the program offered.",
      },
      {
        question: "Does critical reflection have to be written down?",
        answer:
          "Assessors may sight documentation of reflection, such as journals, diaries or brief jottings, and may discuss how reflection informs planning. Short, honest notes that led to a change in practice are more useful than long reflections that change nothing.",
      },
      {
        question: "Can educators use their own phones to record observations?",
        answer:
          "ACECQA's guidance says images or recordings of children may only be captured, stored or transmitted on a service-supplied device in centre-based services, or a service-supplied or service-authorised device in family day care. A personal device must not be used for images of children. Check your service's device policy before using any app, and if you use voice notes, record your own summary rather than the children.",
      },
      ...sharedFaqs,
    ],
    sources: [
      {
        label: "ACECQA Guide to the NQF: Standard 1.3 Assessment and planning",
        url: "https://www.acecqa.gov.au/national-quality-framework/guide-nqf/section-3-national-quality-standard-and-assessment-and-rating/quality-area-1-educational-program-and-practice/standard-13-assessment-and-planning",
      },
      {
        label: "ACECQA: Element 1.3.1 Assessment and planning cycle",
        url: "https://www.acecqa.gov.au/national-quality-framework/guide-nqf/section-3-national-quality-standard-and-assessment-and-rating/quality-area-1-educational-program-and-practice/standard-13-assessment-and-planning/element-131-assessment-and-planning-cycle",
      },
      {
        label: "ACECQA: Element 1.3.2 Critical reflection",
        url: "https://www.acecqa.gov.au/national-quality-framework/guide-nqf/section-3-national-quality-standard-and-assessment-and-rating/quality-area-1-educational-program-and-practice/standard-13-assessment-and-planning/element-132-critical-reflection",
      },
      {
        label: "ACECQA: Element 1.3.3 Information for families",
        url: "https://www.acecqa.gov.au/national-quality-framework/guide-nqf/section-3-national-quality-standard-and-assessment-and-rating/quality-area-1-educational-program-and-practice/standard-13-assessment-and-planning/element-133-information-families",
      },
    ],
  },
  // Highest-intent director query we had nothing for. The hook is a fact from
  // ACECQA's own process page, verified 2026-09-22: a regulatory authority
  // generally gives ONE TO FIVE DAYS' notice of a site visit. Every director
  // who has been through it knows that number and it reframes the whole
  // problem, because a term of evidence cannot be rebuilt in five days.
  // Put back exactly as on the live site (review 2, R2-12): not re-aimed in this release.
  "assessment-and-rating-evidence": {
    slug: "assessment-and-rating-evidence",
    title: "Assessment and Rating: the evidence to have ready",
    description:
      "Regulatory authorities generally give 1-5 days' notice of a visit. What Standard 1.3 evidence to have ready, and the gaps that surface under pressure.",
    kicker: "Director guide · Australia and Aotearoa",
    heading: "You get a few days' notice, not a few weeks.",
    intro:
      "ACECQA's process page says regulatory authorities generally provide one to five days' notice that a site visit will occur, and an assessment that starts in response to compliance issues may start with no notice at all. That is the real constraint. Nobody rebuilds a term of documentation in five days, so the evidence either exists by then or it does not. This page sets out what to have ready and where the gaps usually are.",
    reviewedAt: "2026-09-22",
    sections: [
      {
        title: "What the notice period actually is",
        body:
          "One to five days for a site visit, or for a conversation in place of a visit where a partial assessment does not need one. A draft report follows three to five weeks after the visit, and the provider can respond to factual inaccuracies with evidence. So there is a second window, but only for correcting the record, not for creating documentation that should already have existed.",
      },
      {
        title: "Standard 1.3 is where documentation gets tested",
        body:
          "Element 1.3.1 asks whether the assessment and planning cycle is happening for each child. 1.3.2 asks whether critical reflection drives planning. 1.3.3 asks whether families are informed about the program and their child's progress. ACECQA is explicit that there is no required format. Assessors look for the cycle, not a template.",
      },
      {
        title: "The four gaps that show up under time pressure",
        body:
          "Coverage: the quiet children have far less recorded than the confident ones, and a roll call of documentation makes it obvious. Unclosed loops: next steps written at the bottom of a story and never mentioned again. Unrecorded reflection: the thinking happened in a conversation and was never written down. Family input living in a messaging app instead of in the child's documentation.",
      },
      {
        title: "A sequence that fits in the notice period",
        body:
          "Day one, list every child and when they were last documented, and give the thinnest names to the educators who know them. Day two, walk the open next steps and record what was actually tried. Day three, write the reflections that only exist as conversations. Day four, bring family voice back into the records it belongs in. Day five, read it as an assessor would and prepare to talk through one child's cycle end to end.",
      },
      {
        title: "In Aotearoa, the same evidence, a different visit",
        body:
          "ERO reviews early childhood services against Te Whariki and works from the service's own internal evaluation. The documentation questions land in the same place: can you show what you noticed about a child, what you did in response, what happened, and how whanau contributed. A service prepared for one conversation is largely prepared for the other.",
      },
    ],
    faqs: [
      {
        question: "How much notice does a service get before an assessment and rating visit?",
        answer:
          "ACECQA's process page says regulatory authorities generally provide one to five days' notice that a site visit will occur. Where a partial assessment does not require a visit, the same one to five days' notice may be given for a conversation instead. An assessment that commences in response to compliance issues may commence without notice.",
      },
      {
        question: "What happens after the visit?",
        answer:
          "The regulatory authority provides a draft report three to five weeks after the visit. The provider can give feedback on factual inaccuracies and supply evidence supporting that feedback. The final report follows, and ratings are published once the review period ends.",
      },
      {
        question: "Does the Quality Improvement Plan count as the evidence?",
        answer:
          "The QIP records your self-assessment: strengths and the areas you have identified for improvement. It is not the documentation evidence for Standard 1.3. An assessor reading a QIP will still ask to see how the planning cycle runs for individual children.",
      },
      {
        question: "Is there a required documentation format?",
        answer:
          "No. ACECQA's guidance states there is no one way to meet documentation requirements under the NQF, and services choose methods that suit their children, families and community. What is assessed is whether the cycle is visible, not which template produced it.",
      },
      {
        question: "Can software prove our service is compliant?",
        answer:
          "No, and be wary of anything that claims it can. Software can count what your team recorded and show you where the gaps are before someone else finds them. The professional judgement, the practice and the rating remain yours.",
      },
      ...sharedFaqs,
    ],
    sources: [
      {
        label: "ACECQA: Assessment and rating process",
        url: "https://www.acecqa.gov.au/assessment/assessment-and-rating-process",
      },
      {
        label: "ACECQA Guide to the NQF: Standard 1.3 Assessment and planning",
        url: "https://www.acecqa.gov.au/national-quality-framework/guide-nqf/section-3-national-quality-standard-and-assessment-and-rating/quality-area-1-educational-program-and-practice/standard-13-assessment-and-planning",
      },
      {
        label: "Education Review Office: how ERO reviews early childhood services",
        url: "https://www.ero.govt.nz/how-ero-reviews/how-ero-reviews-early-childhood-services",
      },
    ],
  },
  // The page a director lands on. Rewritten 12 Nov 2026 from a buyers' panel
  // (an NZ owner, an Australian director, a head teacher, a go-to-market lead):
  // outcome first, then how a leader actually starts (a story sent by one of
  // their own educators), then what they get, families, data, price, the free
  // month, the Australian policy rule, drafts. Every fact is from the repo:
  // prices lib/plans.ts, the month lib/centre-offer.ts, the leader tools
  // lib/evidence-pack.ts, lib/quiet-radar.ts, lib/reliever-brief.ts, the check
  // lib/story-check.ts, privacy lib/centres.ts, data app/privacy and app/safety,
  // who runs it app/about, export components/app/DownloadEverything.tsx, the
  // rule app/ai-policy/page.tsx. The full data detail lives on /data-sheet.
  "for-centres": {
    slug: "for-centres",
    image: { src: "/images/scenes/team.jpg", alt: "Three educators planning together around a low table with a laptop showing StoryLoop", position: "50% 55%" },
    // 26 Nov 2026: Australians search "childcare"; Bing showed /for-centres nowhere for
    // "learning story software for childcare centres australia" (five platforms in its answer).
    // 8 Dec 2026 (week-2026-12-08 meeting, section 8): the title, heading and first
    // lines in the words leaders search ("learning story software for childcare
    // centres"), leading with what the leader gets and how easy starting is.
    title: "Learning story software for childcare centres in NZ and AU",
    description:
      "Learning story software for childcare centres in NZ and Australia: each story drafted from the educator's note, every line traceable. Start free, no card.",
    kicker: "For directors, owners and head teachers",
    heading: "Learning story software for childcare centres, every line traced to the note.",
    // The first phone screen (scope decision, 19 Nov 2026): this one line on the
    // job, one button, the day's free period with no card, and the flat price in
    // her currency (app/[slug]/page.tsx), then the sample centre with no account.
    // One sentence (the 19 Nov rule, tests/buyer-pages.test.ts); the free period sits under the button.
    // Every claim is true today: the leader's line-by-line check (LEADER_SOURCES_ON),
    // each child's coverage in the educator's evidence pack (see "What a leader gets").
    intro:
      "StoryLoop drafts the learning story from each educator's own note in the day, every line traces back to what she saw, and each child's coverage is counted so nobody is missed.",
    reviewedAt: "2026-11-12",
    siblingLinks: {
      heading: "For the person who signs off",
      links: [
        { label: "The data sheet for your owner or board", href: "/data-sheet" },
        { label: "How children's information is kept", href: "/safety" },
        { label: "How to check a learning story", href: "/how-to-check-a-learning-story" },
        { label: "A free AI policy for your service", href: "/ai-policy" },
        { label: "The two-minute message your educators can send you", href: "/show-your-leader" },
        { label: "Professional Growth Cycle evidence from your team's stories", href: "/professional-growth-cycle-evidence" },
      ],
    },
    sections: [
      {
        title: "What changes for your team",
        body:
          "An educator writes or says a short note after play. StoryLoop drafts the learning story from it, linked to Te Whāriki or the EYLF, keeps the child's words exactly as they were said, and lists anything it had to assume. The educator checks every line and saves it. Stories get written during the day instead of at home, and at the end of the year each child's saved stories become their summary or transition statement.",
      },
      {
        title: "See it on your own children first",
        body:
          "Do not judge it on our examples. Ask one of your educators to write a story about a child you know and send it to you with Send this story to your leader. You get a private link to that one story, with their note beside it. Checking it takes about two minutes and you do not need an account. Answer once: it looks good, or suggest a change. The link lasts 14 days and the educator can cancel it.",
      },
      {
        title: "What a leader gets",
        body:
          "A leader reads a story when an educator shares it or sends it to be checked, and beyond that sees no more than who is writing and when each last wrote. Each educator gets tools for her own documentation: an evidence pack counting each child's coverage, next steps revisited, reflection and family voice, gaps first; a quiet child radar naming children in her notes with no captured moment in 8 working days; a reliever brief for her room on one page. These count children and gaps, never people.",
      },
      {
        title: "For your educational leader",
        // True with or without the leader checklist page, which is held out of this release (lib/buyer-pages.ts).
        body:
          "The person who checks your team's stories can check one in about two minutes, with the educator's note beside it: five questions, in order, and feedback that helps.",
        links: [
          { label: "An educational leader checklist", href: "/educational-leader-checklist" },
          { label: "How to check a learning story", href: "/how-to-check-a-learning-story" },
        ],
      },
      {
        title: "Getting stories to families",
        body:
          "A finished story copies in one tap, ready to paste, print or email to the family. If you want it, a Family link lets a family read their child's stories on any phone, with no app and no password, and send a reply back to the educator who wrote it.",
      },
      {
        title: "Is our data ours, and who runs this?",
        body:
          "StoryLoop is a product of Aria Care, a small New Zealand business in Ōtautahi Christchurch. You own what your team writes. Notes about children are stored in Sydney, Australia, and are never used to train AI. Each educator can download everything they have written from History, as a text file or a spreadsheet, at any time, including after you cancel. The data sheet sets this out on one page for your owner, board or approved provider.",
      },
      {
        title: "One flat price, unlimited children",
        body:
          "Centre Starter is NZ$109 or A$99 a month for up to 10 educators. Centre Growth is NZ$219 or A$199 a month for up to 25. Every educator on the plan gets unlimited stories and everything on Educator Pro, with their own login. Enrol more children and the price does not move. There is no per-child fee and no contract.",
      },
      {
        title: "{Centre_trial}, no card",
        body:
          "Start a centre plan and invite your team from My centre. It is {centre_trial}, and no card is needed to start. If the free period ends with no card added, nothing is charged: the plan simply ends and the account drops back to the free plan with every story kept. If you add a card, the plan carries on monthly and you can cancel any time from Billing.",
      },
      {
        title: "For Australian services: your digital technologies policy",
        body:
          "Since 1 September 2025, regulation 168 of the Education and Care Services National Regulations has required every service to have a policy and procedures for the safe use of digital technologies and online environments. ACECQA's Online Safety Guide asks how that policy makes clear when AI can and cannot be used. Our free AI policy generator writes one from published regulator guidance, to sit beside it.",
      },
      {
        title: "Educators keep their drafts",
        body:
          "Sharing is off by default and only the educator can turn it on. Beyond what an educator sends or shares, the most a leader sees is whether they are writing and when they last wrote, never the words of a story they were not given. That keeps your team writing honestly, and it is the difference between support and surveillance.",
      },
    ],
    faqs: [
      {
        question: "How do families get the stories?",
        answer:
          "Each finished story copies in one tap, ready to paste, print or email. A Family link lets a family read their child's stories on any phone with no app and no password, and on Educator Pro and centre plans read them in their own language.",
      },
      {
        question: "What happens to our stories if we stop?",
        answer:
          "They stay yours. If you cancel, the account and its stories stay available, so each educator can come back or download everything they wrote from History as a text file or a spreadsheet. If you want everything deleted, email ariacareapp@gmail.com and the account, stories and child profiles are deleted within 30 days.",
      },
      {
        question: "Who is behind StoryLoop?",
        answer:
          "Aria Care, a small New Zealand business based in Ōtautahi Christchurch. StoryLoop is its early childhood product, built around Te Whāriki and the EYLF. You can reach the people who run it at ariacareapp@gmail.com, and the data sheet sets out where information is stored and who processes it.",
      },
      {
        question: "Can a leader see everything an educator writes?",
        answer:
          "No. Beyond what an educator sends or shares, the most a leader sees is activity: how many stories they have written and when they last wrote. A leader reads a story only when the educator has switched sharing on or has sent that one story to be checked. The evidence pack, the radar and the reliever brief count children, not staff.",
      },
      {
        question: "Will it make our next review visit calmer?",
        answer:
          "It cannot make you compliant, and nothing honest claims to. Each educator's evidence pack counts what she already recorded, child by child, and shows the gaps first, so they are found early instead of in the fortnight before a visit. The judgement and the practice stay yours.",
      },
      {
        question: "Is it cheaper than buying individual plans?",
        answer:
          "From about six educators, yes. Ten individual Educator plans are NZ$210 a month; Centre Starter covers ten educators for NZ$109 with unlimited children.",
      },
    ],
    sources: [
      {
        label: "Education Review Office: how ERO reviews early childhood services",
        url: "https://www.ero.govt.nz/how-ero-reviews/how-ero-reviews-early-childhood-services",
      },
      {
        label: "ACECQA: Assessment and rating process",
        url: "https://www.acecqa.gov.au/assessment/assessment-and-rating-process",
      },
      {
        label: "ACECQA Guide to the NQF: Standard 1.3 Assessment and planning",
        url: "https://www.acecqa.gov.au/national-quality-framework/guide-nqf/section-3-national-quality-standard-and-assessment-and-rating/quality-area-1-educational-program-and-practice/standard-13-assessment-and-planning",
      },
    ],
  },
  "family-connection-pack-learning-stories": {
    slug: "family-connection-pack-learning-stories",
    title: "Family Connection Packs for Learning Stories",
    description:
      "Turn educator learning stories into family-ready messages, open questions, home links, photo captions, and pickup handover notes.",
    kicker: "Family communication",
    heading: "A family message from the story you already wrote.",
    intro:
      "StoryLoop's Family Connection Pack helps educators turn a saved learning story into clear family communication without rewriting the whole draft from scratch.",
    sections: [
      {
        title: "More than a shorter version",
        body:
          "The pack can include a family-ready message, an open question, a simple home connection, a photo caption, a pickup handover note, and a teacher check before sharing.",
      },
      {
        title: "Grounded in the saved story",
        body:
          "StoryLoop works from the educator-approved story and metadata, so it should not invent home routines, family background, culture, diagnosis, or extra child quotes.",
      },
      {
        title: "Built for busy pickup and app updates",
        body:
          "Educators can use the pack when they need a quick, respectful way to help families understand the learning behind a moment.",
      },
    ],
    faqs: [
      {
        question: "Does the Family Connection Pack replace educator judgement?",
        answer:
          "No. It gives educators copy-ready options to review, edit, and decide whether to share with families.",
      },
      {
        question: "Which plan includes Family Connection Packs?",
        answer:
          "Family Connection Packs are included on Educator and Centre plans.",
      },
      ...sharedFaqs,
    ],
  },
  "room-planning-brief-early-childhood": {
    slug: "room-planning-brief-early-childhood",
    title: "Room Planning Briefs from Learning Stories",
    description:
      "Use recent learning stories to create emerging-interest summaries, environment ideas, intentional teaching moves, and team reflection prompts.",
    kicker: "Centre planning",
    heading: "Turn learning stories into a weekly room planning conversation.",
    intro:
      "Room Planning Briefs help centre teams look across recent story evidence and decide what to notice, set up, ask families, and discuss next.",
    sections: [
      {
        title: "Planning from evidence already captured",
        body:
          "Instead of asking educators to complete another planning form, StoryLoop uses recent story summaries, next steps, outcomes, and educator observations as the starting point.",
      },
      {
        title: "Practical team prompts",
        body:
          "The brief can suggest emerging interests, environment setups, intentional teaching moves, family partnership prompts, and reflection questions for the next team conversation.",
      },
      {
        title: "A support tool, not a full assessment",
        body:
          "The brief should be reviewed and adapted by educators. It does not rank children, diagnose, or replace local curriculum judgement.",
      },
    ],
    faqs: [
      {
        question: "Who is the Room Planning Brief for?",
        answer:
          "It is designed for centre teams, room leaders, and educational leaders who want recent documentation to feed practical planning.",
      },
      {
        question: "Which plan includes Room Planning Briefs?",
        answer:
          "Room Planning Briefs are included on the Centre plan.",
      },
      ...sharedFaqs,
    ],
  },
  "responsible-ai-ece-documentation": {
    slug: "responsible-ai-ece-documentation",
    image: { src: "/images/scenes/office.jpg", alt: "A centre manager at her desk reading StoryLoop's accuracy report on a laptop", position: "30% 50%" },
    title: "Responsible AI for ECE Documentation",
    description:
      "A practical guide to educator judgement, child privacy, evidence, transparency, and responsible AI use in early childhood learning stories.",
    kicker: "Practice guide",
    heading: "Use AI for the first draft, not the final judgement.",
    intro:
      "Responsible use starts with a clear boundary: educators observe, interpret, reflect, edit, and sign off. AI can help organise a draft, but it should not invent evidence, diagnose a child, or make professional decisions.",
    reviewedAt: "2026-06-14",
    sections: [
      {
        title: "Keep evidence visible",
        body:
          "A useful AI-assisted draft should make it easy to trace interpretation back to the educator’s notes and identify where context is missing.",
      },
      {
        title: "Minimise child information",
        body:
          "Use only the details needed to draft the story. Avoid unnecessary identifying, health, family, or support information, and follow your service’s privacy policy.",
      },
      {
        title: "Make educator review explicit",
        body:
          "Before sharing, check quotes, cultural references, curriculum links, assumptions, and whether the suggested response fits the child and local curriculum.",
      },
    ],
    faqs: [
      {
        question: "Should families know AI supported a draft?",
        answer:
          "Services should decide and document a transparent approach to AI use with educators and families, including what data is used and where professional responsibility remains.",
      },
      {
        question: "Can AI assess a child’s development?",
        answer:
          "StoryLoop is not a diagnostic or developmental assessment system. It supports drafting from educator-provided evidence and requires professional review.",
      },
      ...sharedFaqs,
    ],
    sources: [
      {
        label: "Google Search Central: Helpful, people-first content",
        url: "https://developers.google.com/search/docs/fundamentals/creating-helpful-content",
      },
    ],
  },
  // For Australian approved providers and directors. ACECQA's September 2025
  // information sheets say plainly what documentation law does and does not
  // require, which is the single most useful thing a director can read before
  // setting (or cutting) documentation expectations. Paraphrased with links to
  // the source; short quotes only.
  "acecqa-documentation-guidance": {
    slug: "acecqa-documentation-guidance",
    title: "ACECQA Documentation Guidance, Explained",
    description:
      "What ACECQA's 2025 guidance says services must document, what the law does not require, and the practices it calls misconceptions.",
    kicker: "For approved providers and directors · Australia",
    heading: "The law does not say how much to document. ACECQA says so in writing.",
    intro:
      "ACECQA's information sheets on educational program documentation, updated in September 2025, separate what the National Law and Regulations actually require from the habits services have built on top of them. For a director setting expectations for a team, it is the clearest permission in years to document less, and better.",
    reviewedAt: "2026-09-23",
    sections: [
      {
        title: "What services must do",
        body:
          "Have a program based on the EYLF that contributes to its five outcomes (Regulation 73), document each child's assessments and progress (74), make that documentation understandable to educators and families (74(2)), display information about the program (75) and give families their child's records on request (76). That is the legal floor.",
      },
      {
        title: "What the law does not set",
        body:
          "How much documentation, what it looks like, and which method or tool you use. ACECQA states that the National Law and Regulations do not prescribe the amount or the method. Authorised officers will not decide your templates, apps or tools.",
      },
      {
        title: "The practices ACECQA calls misconceptions",
        body:
          "Quotas of observations per child in a set timeframe, inflexible program templates that duplicate information, always coding observations with EYLF outcome numbers, and requiring a photo or video for every piece of documentation.",
      },
    ],
    faqs: [
      {
        question: "Is there a minimum number of observations per child?",
        answer:
          "No. ACECQA lists quotas of observations per child in a set timeframe as a misconception that puts quantity over quality. Documenting significant moments as they happen, in a way that is meaningful for the child, is what it describes as effective.",
      },
      {
        question: "Do we have to link EYLF outcome numbers to every observation?",
        answer:
          "No. ACECQA asks services to consider whether numbering or coding outcomes actually helps planning and is understandable to families, or whether it only duplicates work. A learning story can carry the planning cycle within the narrative.",
      },
      {
        question: "Will assessors expect lots of photos?",
        answer:
          "No. ACECQA says authorised officers will not expect to see copious photographs or videos. Requiring a photo for every record is listed as a misconception, and images should follow the National Model Code on taking images in early childhood services.",
      },
      {
        question: "Can we use AI or any documentation app?",
        answer:
          "The regulations do not prescribe the tool, and authorised officers will not determine the apps or approaches you use. What matters is that documentation is accurate, meaningful, understandable to families and informs the program, and that your service's privacy and digital safety policies are followed.",
      },
      {
        question: "What should an approved provider actually change?",
        answer:
          "Set expectations that are sustainable, reasonable and achievable, remove duplication, give educators time and professional learning for documentation, and review your documentation processes with your team regularly. Those are ACECQA's own recommendations to approved providers.",
      },
    ],
    sources: [
      {
        label: "ACECQA: QA1 Educational program documentation for approved providers (early childhood)",
        url: "https://www.acecqa.gov.au/nqf/national-quality-standard/quality-area-1-educational-program-and-practice/information-sheets-quality-area-1/qa1-educational-program-documentation-approved-providers-early-childhood",
      },
      {
        label: "ACECQA: QA1 Educational program documentation for educators and teachers (early childhood)",
        url: "https://www.acecqa.gov.au/qa1-educational-program-documentation-educators-and-teachers-early-childhood",
      },
    ],
  },

  // For New Zealand owners and managers. From 1 September 2026 ERO took over
  // regulating early childhood services from the Ministry of Education, after
  // the April 2026 rewrite of the licensing criteria. Only what the Ministry
  // has published is stated as fact; everything else is framed as practice.
  "ero-early-childhood-regulation-2026": {
    slug: "ero-early-childhood-regulation-2026",
    title: "ERO now regulates early childhood: what changes for you",
    description:
      "ERO took over licensing of early childhood services on 1 September 2026. What that means for your documentation and your next review.",
    siblingLinks: {
      heading: "Getting ready for a review? The documentation part",
      links: [
        { label: "Getting documentation out of the evenings", href: "/documentation-workload-early-childhood" },
        { label: "An AI policy for your service in Aotearoa", href: "/ai-policy-nz-early-childhood" },
        { label: "StoryLoop for a whole centre", href: "/for-centres" },
      ],
    },
    kicker: "For owners and managers · Aotearoa New Zealand",
    heading: "ERO regulates early childhood education now. Here is what changed.",
    intro:
      "Two changes landed in 2026. In April the licensing criteria were renumbered, reworded, merged and in places removed, with what the Ministry calls a greater shift toward practice. On 1 September responsibility for regulating early childhood education moved from the Ministry of Education to a Director of Regulation within ERO.",
    reviewedAt: "2026-09-23",
    sections: [
      {
        title: "April 2026: the criteria",
        body:
          "Licensing criteria were renumbered for clarity, reworded, and some were removed or merged. Some criteria that applied to every service are now more targeted. The Ministry publishes comparison tables for centre-based, home-based and hospital-based services.",
      },
      {
        title: "1 September 2026: the regulator",
        body:
          "ERO now has responsibility for regulating early childhood education, including kōhanga reo, licensed early learning services and certified playgroups. Licensing information and application forms have moved to ERO, and the criteria were updated to reflect the transfer.",
      },
      {
        title: "What it means for documentation",
        body:
          "The same organisation now licenses and reviews you. Learning and assessment practice was already central to ERO reviews, so documentation that shows what children are learning and how teaching responds is worth more than documentation that only shows volume.",
      },
    ],
    faqs: [
      {
        question: "Who regulates early childhood education in New Zealand now?",
        answer:
          "From 1 September 2026, ERO. Regulatory functions moved from the Secretary for Education at the Ministry of Education to the Director of Regulation within the Education Review Office.",
      },
      {
        question: "What changed in the April 2026 licensing criteria?",
        answer:
          "The criteria were renumbered and reworded, some were removed or merged, and some that applied to every service became more targeted, with a greater shift toward practice. Check the Ministry's comparison table for your service type to see each change.",
      },
      {
        question: "Do we need to change how we write learning stories?",
        answer:
          "Not because of the transfer itself. Te Whāriki is unchanged. What is worth reviewing is whether your documentation shows children's learning and how teaching responds to it, rather than a volume of observations nobody returns to.",
      },
      {
        question: "Where do we find the licensing forms now?",
        answer:
          "On the ERO website. The Ministry of Education's 2026 changes page links to ERO's licensing information and application forms.",
      },
    ],
    sources: [
      {
        label: "Ministry of Education: 2026 changes to licensing criteria",
        url: "https://www.education.govt.nz/education-professionals/early-learning/licensing-and-certification/2026-changes-licensing-criteria",
      },
      {
        label: "Education Review Office: how ERO reviews early childhood services",
        url: "https://www.ero.govt.nz/how-ero-reviews/how-ero-reviews-early-childhood-services",
      },
    ],
  },
  // ---- Guides added 29 Sep 2026 from search demand (Google autocomplete, NZ and
  // AU): each was a top suggestion with no StoryLoop page. Written by hand from
  // the framework documents; the blog cron must not write competing posts.
  "eylf-principles-and-practices": {
    slug: "eylf-principles-and-practices",
    // Retitled 14 Oct 2026: 214 impressions at position 6.5 and 0 clicks in 28
    // days, because Google's AI Overview lists the principles. The printable
    // is the reason to click.
    // Retitled again 5 Nov 2026 for "eylf principles and practices examples":
    // the page now has a room example for every principle and practice.
    title: "8 EYLF Principles and 7 Practices, With Examples (Printable)",
    description:
      "All 8 EYLF V2.0 principles and 7 practices in plain English, a room example of each, what changed from version 1, and a free one-page printable.",
    kicker: "EYLF V2.0 · Australia",
    heading: "The 8 EYLF principles and 7 practices, with an example of each.",
    intro:
      "The Early Years Learning Framework V2.0 has eight principles and seven practices. The principles are what you believe about children and learning; the practices are what you do because of it; the five learning outcomes are what you are working towards. V2.0 added three principles and merged play-based learning and intentional teaching into one practice, which is why older lists show five principles and eight practices.",
    image: { src: "/images/scenes/classroom.jpg", alt: "An educator in a centre holding a tablet with a learning story draft, children building with blocks behind her", position: "45% 60%" },
    sections: [
      {
        title: "The eight principles",
        body:
          "Secure, respectful and reciprocal relationships. Partnerships. Respect for diversity. Aboriginal and Torres Strait Islander perspectives. Equity, inclusion and high expectations. Sustainability. Critical reflection and ongoing professional learning. Collaborative leadership and teamwork.",
      },
      {
        title: "The seven practices",
        body:
          "Holistic, integrated and interconnected approaches. Responsiveness to children. Play-based learning and intentionality. Learning environments. Cultural responsiveness. Continuity of learning and transitions. Assessment and evaluation for learning, development and wellbeing.",
      },
      {
        title: "What changed from version 1",
        body:
          "Three principles are new: Aboriginal and Torres Strait Islander perspectives, sustainability, and collaborative leadership and teamwork. Learning through play and intentional teaching became one practice, and cultural competence became cultural responsiveness.",
      },
    ],
    faqs: [
      {
        question: "How many principles are in the EYLF V2.0?",
        answer:
          "Eight: secure, respectful and reciprocal relationships; partnerships; respect for diversity; Aboriginal and Torres Strait Islander perspectives; equity, inclusion and high expectations; sustainability; critical reflection and ongoing professional learning; and collaborative leadership and teamwork.",
      },
      {
        question: "How many practices are in the EYLF V2.0?",
        answer:
          "Seven. Many lists still say eight because version 1 had eight: V2.0 combined learning through play and intentional teaching into one practice, play-based learning and intentionality.",
      },
      {
        question: "What are the five EYLF learning outcomes?",
        answer:
          "Children have a strong sense of identity; are connected with and contribute to their world; have a strong sense of wellbeing; are confident and involved learners; and are effective communicators. They did not change in V2.0, though several sub-outcomes were reworded.",
      },
      {
        question: "What is the difference between EYLF principles and practices?",
        answer:
          "Principles are what you believe and commit to, such as secure relationships and partnerships with families. Practices are what you do day to day because of them, such as responding to children's interests, setting up the environment and assessing learning. Both point towards the five learning outcomes.",
      },
      {
        question: "What is an example of an EYLF practice in action?",
        answer:
          "Responsiveness to children: a child keeps drawing maps of the playground, so you bring in a real street map, talk with her about where she lives and plan a mapping walk for the next week. You noticed her interest and built on it, in the moment and in your planning.",
      },
      {
        question: "Do I have to name a principle or practice in every observation?",
        answer:
          "No. The principles and practices describe how you work, not labels for each record. ACECQA is clear there is no one way to document; what matters is that your records show children's learning and how your teaching responds to it.",
      },
      {
        question: "Where do learning stories fit?",
        answer:
          "Mostly in the practice of assessment and evaluation for learning, development and wellbeing: a story records what a child did, what you understood about their learning, and what you will do next. Written with families in mind, they also serve the partnerships principle.",
      },
    ],
    reviewedAt: "2026-11-05",
    sources: [
      { label: "Belonging, Being and Becoming: The Early Years Learning Framework for Australia (V2.0), 2022", url: "https://www.acecqa.gov.au/sites/default/files/2023-01/Belonging_Being_And_Becoming_V2.0.pdf" },
      { label: "ACECQA: EYLF V2.0 Principles (online version)", url: "https://www.acecqa.gov.au/belonging-being-becoming-early-years-learning-framework/eylf-principles" },
      { label: "ACECQA: EYLF V2.0 Practices (online version)", url: "https://www.acecqa.gov.au/belonging-being-becoming-early-years-learning-framework/eylf-practices" },
      { label: "Australian Government Department of Education: Early Years Learning Framework", url: "https://www.education.gov.au/early-childhood/resources/early-years-learning-framework" },
      { label: "AERO practice resources: collaborative leadership and teamwork, play-based learning and intentionality", url: "https://www.edresearch.edu.au/guides-resources/practice-resources/collaborative-leadership-pblai" },
    ],
  },
  "critical-reflection-early-childhood": {
    slug: "critical-reflection-early-childhood",
    // Retitled 10 Nov 2026: "critical reflection in childcare (example)" sat at
    // position 48-60; the page now carries a filled-in template and the 1.3.2
    // evidence list those searches are after.
    title: "Critical Reflection in Childcare: Examples and Template",
    description:
      "Critical reflection in childcare: three examples, a filled-in template, the questions to ask and the evidence assessors look for under NQS element 1.3.2.",
    kicker: "Reflective practice · Australia and Aotearoa",
    heading: "Critical reflection in childcare, with real examples.",
    intro:
      "Critical reflection is looking closely at your own practice, asking why you do things and who they work for, and changing something as a result. In Australia it is an EYLF V2.0 principle, critical reflection and ongoing professional learning, and NQS element 1.3.2 asks whether it drives your program. In Aotearoa, reflecting on and evaluating practice is how services improve, and it is part of what ERO looks at. The test is simple: did anything change because of it?",
    image: { src: "/images/scenes/office.jpg", alt: "A centre manager at her desk reading a StoryLoop report on a laptop", position: "30% 50%" },
    sections: [
      {
        title: "Reflection or critical reflection?",
        body:
          "Reflection asks what happened and how it went. Critical reflection goes further: what did I assume, whose voice is missing, who does this routine suit, and what would I do differently? It looks at the reasons behind practice, not only the event.",
      },
      {
        title: "Questions that make it critical",
        body:
          "Who benefits from the way we do this, and who does not? What do I believe about this child, and where did that come from? Whose knowledge is missing: the child's, the family's, the culture's? What does the evidence in our documentation actually show?",
      },
      {
        title: "What it looks like written down",
        body:
          "Short and specific beats long and general. One noticing, the question it raised, what you tried, and what happened next. A note made in the moment or a two-minute conversation between educators counts, not only a formal journal entry.",
      },
    ],
    faqs: [
      {
        question: "What is critical reflection in early childhood?",
        answer:
          "Thinking deeply about your practice: questioning assumptions, considering different perspectives, including children's and families', and using what you find to change what you do. It is one of the eight EYLF V2.0 principles.",
      },
      {
        question: "Which NQS element covers critical reflection?",
        answer:
          "Element 1.3.2: critical reflection on children's learning and development, both as individuals and in groups, drives program planning and implementation. Assessors may ask how reflection has led to changes.",
      },
      {
        question: "What is an example of critical reflection?",
        answer:
          "An educator notices the same three children fill the documentation while others barely appear. She asks why, finds it is the confident, talkative children, and changes the plan so each quieter child is deliberately noticed at least once a week. The change is what makes it critical reflection.",
      },
      {
        question: "How often should educators critically reflect?",
        answer:
          "There is no set number. What matters is that reflection is ongoing and leads somewhere. Quick notes during the day and short team conversations are valued alongside formal reflections.",
      },
      {
        question: "Can AI help with critical reflection?",
        answer:
          "It can prompt good questions and show patterns, such as which children are rarely documented, but the thinking has to be yours. Reflection an AI wrote for you is not reflection.",
      },
      {
        question: "What is the difference between reflection and critical reflection?",
        answer:
          "Reflection is thinking intentionally about your own and others' practice with a goal in mind. Critical reflection goes deeper: it weighs different perspectives, such as theory, ethics and families' views, asks who is included or left out, and leads to a decision or change. The EYLF V2.0 points out the two terms are often used as if they mean the same thing, but they are different practices.",
      },
      {
        question: "What evidence of critical reflection do assessors look for?",
        answer:
          "Under element 1.3.2, assessors may see reflection journals, jottings, team meeting notes and planning that shows how reflection led to a change. They may also watch educators adjust an experience that is not working, or talk briefly about practice during the day, and ask how children's own comments shape the program.",
      },
      {
        question: "What should a written critical reflection include?",
        answer:
          "What you noticed, what you assumed, whose view was missing, what you changed, and what happened after. Five short parts are enough. If the last two are blank, it is not finished yet.",
      },
    ],
    reviewedAt: "2026-11-10",
    sources: [
      { label: "ACECQA: Element 1.3.2, Critical reflection", url: "https://www.acecqa.gov.au/national-quality-framework/guide-nqf/section-3-national-quality-standard-and-assessment-and-rating/quality-area-1-educational-program-and-practice/standard-13-assessment-and-planning/element-132-critical-reflection" },
      { label: "Belonging, Being and Becoming: The Early Years Learning Framework for Australia (V2.0), 2022", url: "https://www.acecqa.gov.au/sites/default/files/2023-01/Belonging_Being_And_Becoming_V2.0.pdf" },
      { label: "ACECQA: EYLF V2.0 principle, critical reflection and ongoing professional learning", url: "https://www.acecqa.gov.au/belonging-being-becoming-early-years-learning-framework/eylf-principles/eylf-critical-reflection-and-ongoing-professional-learning" },
      { label: "Education Review Office: how ERO reviews early childhood services", url: "https://www.ero.govt.nz/how-ero-reviews/how-ero-reviews-early-childhood-services" },
    ],
  },
  "intentional-teaching": {
    slug: "intentional-teaching",
    title: "Intentional Teaching Examples for Childcare, by Age",
    description:
      "Intentional teaching examples for babies, toddlers and preschoolers, the strategies behind them, and how to show intentional teaching in a learning story.",
    kicker: "Teaching practice · Australia and Aotearoa",
    heading: "Intentional teaching examples, by age.",
    intro:
      "Intentional teaching is what you do on purpose to stretch a child's learning, inside play as much as in planned experiences. It does not mean adult-led lessons: it means knowing why you step in, how, and when to step back. Examples by age are below.",
    image: { src: "/images/scenes/classroom.jpg", alt: "An educator in a centre with a tablet, children building with blocks in the background", position: "45% 60%" },
    sections: [
      {
        title: "Strategies you already use",
        body:
          "Modelling, open questions, thinking aloud, scaffolding a skill just beyond reach, offering a new material, demonstrating, and sustained shared thinking, where you and a child work through an idea together over several turns.",
      },
      {
        title: "Planned and in the moment",
        body:
          "Some intentional teaching is planned from what you noticed last week. Much of it is spontaneous: a child is stuck, and you choose to wait, to ask a question, or to show one step. Both count when you know why you chose it.",
      },
      {
        title: "How it shows in a learning story",
        body:
          "In the responding or where-to-next part: what you did, why, and what happened. \"I added a longer plank to see if Mia would test the gap again\" says more about intentional teaching than any label.",
      },
    ],
    faqs: [
      {
        question: "What is intentional teaching in early childhood?",
        answer:
          "Educators being deliberate, purposeful and thoughtful in their decisions and actions to support children's learning, whether in planned experiences or in the middle of play.",
      },
      {
        question: "Is intentional teaching still in the EYLF V2.0?",
        answer:
          "Yes. In V2.0 it is part of the practice called play-based learning and intentionality, which joined version 1's separate practices of learning through play and intentional teaching.",
      },
      {
        question: "What are examples of intentional teaching strategies?",
        answer:
          "With a baby, naming what they reach for and waiting for their response. With a toddler, offering a scoop when a bucket keeps tipping. With a four-year-old, asking \"How could we find out?\" and planning the test together.",
      },
      {
        question: "What is sustained shared thinking?",
        answer:
          "Two or more people working together on an idea, solving a problem or extending a story, where both contribute and the thinking develops over several exchanges. The term comes from research in England led by Iram Siraj-Blatchford.",
      },
      {
        question: "Does intentional teaching mean less free play?",
        answer:
          "No. It is about how educators take part in play, not replacing it. Often the most intentional choice is to observe and not interrupt.",
      },
    ],
    reviewedAt: "2026-09-29",
    sources: [
      { label: "Belonging, Being and Becoming: The Early Years Learning Framework for Australia (V2.0), 2022", url: "https://www.acecqa.gov.au/sites/default/files/2023-01/Belonging_Being_And_Becoming_V2.0.pdf" },
      { label: "AERO practice resources: play-based learning and intentionality", url: "https://www.edresearch.edu.au/guides-resources/practice-resources/collaborative-leadership-pblai" },
    ],
  },
  "te-whariki-principles": {
    slug: "te-whariki-principles",
    // Retitled 14 Oct 2026: 227 impressions at position 7 and 3 clicks in 28
    // days; searches are "te whariki principles" and "5 strands of te whariki".
    title: "The 4 Te Whāriki Principles and 5 Strands: Free Printable",
    description:
      "Whakamana, Kotahitanga, Whānau tangata and Ngā hononga explained simply, how they weave with the five strands, and a free printable of all 18 strand goals.",
    kicker: "Te Whāriki · Aotearoa",
    heading: "The four principles of Te Whāriki, explained simply.",
    intro:
      "Te Whāriki (2017), the early childhood curriculum of Aotearoa New Zealand, is woven from four principles and five strands. The principles are the foundations of every curriculum decision: Whakamana | Empowerment, Kotahitanga | Holistic development, Whānau tangata | Family and community, and Ngā hononga | Relationships. The strands describe the areas of learning. The 2017 update kept the same principles and strands and reduced the learning outcomes from 118 to 20.",
    image: { src: "/images/scenes/family.jpg", alt: "A parent at home smiling at a StoryLoop wall card on her phone, with a toddler leaning on her arm, seen from behind", position: "50% 35%" },
    sections: [
      {
        title: "The four principles",
        body:
          "Whakamana | Empowerment: the curriculum empowers the child to learn and grow. Kotahitanga | Holistic development: it reflects the holistic way children learn and grow. Whānau tangata | Family and community: the wider world of family and community is an integral part of the curriculum. Ngā hononga | Relationships: children learn through responsive and reciprocal relationships with people, places and things.",
      },
      {
        title: "The five strands",
        body:
          "Mana atua | Wellbeing. Mana whenua | Belonging. Mana tangata | Contribution. Mana reo | Communication. Mana aotūroa | Exploration. Each strand has goals and learning outcomes, and there are 20 learning outcomes across the five.",
      },
      {
        title: "Principles or strands?",
        body:
          "The principles describe how you work with tamariki and whānau. The strands describe what children are learning. A learning story usually links to strands and learning outcomes, while the principles show in how the moment was noticed, whose voice is in it, and how you responded.",
      },
    ],
    faqs: [
      {
        question: "What are the four principles of Te Whāriki?",
        answer:
          "Whakamana | Empowerment, Kotahitanga | Holistic development, Whānau tangata | Family and community, and Ngā hononga | Relationships. They are the foundations for curriculum decisions and a guide for every aspect of teaching and practice.",
      },
      {
        question: "What is the difference between the principles and the strands?",
        answer:
          "The principles are the foundations: how the curriculum treats the child, their whānau and their relationships. The five strands are the areas of learning and development, each with goals and learning outcomes. In Te Whāriki the two are woven together, like the whāriki the curriculum is named after.",
      },
      {
        question: "How many learning outcomes are in Te Whāriki 2017?",
        answer:
          "Twenty, across the five strands. The 1996 version had 118. The principles and strands themselves did not change in 2017.",
      },
      {
        question: "Does a learning story need to name a principle?",
        answer:
          "No. Stories usually link to strands and learning outcomes. The principles show in the story itself: the child's own words and choices (Whakamana), the whole child rather than one skill (Kotahitanga), whānau voice (Whānau tangata), and the people, places and things the learning happened with (Ngā hononga).",
      },
      {
        question: "Why is it called Te Whāriki?",
        answer:
          "A whāriki is a woven mat. The curriculum uses it as a metaphor: four principles interwoven with five strands, and each service weaving its own curriculum from them for its tamariki and community.",
      },
    ],
    reviewedAt: "2026-09-30",
    sources: [
      { label: "Te Whāriki Online: Kaupapa whakahaere | Principles", url: "https://tewhariki.tahurangi.education.govt.nz/kaupapa-whakahaere-principles/5637176829.p" },
      { label: "Te Whāriki Online: Strands, goals and learning outcomes", url: "https://tewhariki.tahurangi.education.govt.nz/te-whariki/our-curriculum/strands/5637145233.c" },
      { label: "Te Whāriki early childhood curriculum document", url: "https://tewhariki.tahurangi.education.govt.nz/te-wh-riki-early-childhood-curriculum-document/5637184332.p" },
    ],
  },
  "observation-methods-early-childhood": {
    slug: "observation-methods-early-childhood",
    // 3 Dec 2026 (F3): AU searchers type "types of observation"; it is in the title and H1 now.
    title: "Types of Observation in Early Childhood: Methods, Examples",
    description:
      "Jottings, anecdotal records, running records and learning stories: when to use each, a worked example of each, and a quick way to write yours up.",
    kicker: "Observation and documentation",
    heading: "Types of observation in early childhood, with an example of each.",
    intro:
      "The main types of observation in early childhood are jottings, anecdotal records, running records, learning stories, photos and work samples, and checklists with time and event samples. Most days you jot something down in the room and write it up later. There is no single required method: ACECQA says there is no one way to meet documentation requirements. Here is each method side by side, and a box below that turns your jotting into a learning story.",
    image: { src: "/images/scenes/kitchen.jpg", alt: "An educator at home reading a learning story draft on her laptop", position: "62% 50%" },
    sections: [
      {
        title: "Jottings",
        body:
          "A few words in the moment: \"Tia, 10:15, lined up 6 cars, counted to 4.\" Fast and easy to lose. Most useful as the raw material for something fuller later the same day.",
      },
      {
        title: "Anecdotal record",
        body:
          "A short, factual account of one significant moment, written soon after: who, where, what they did and said. Example: \"Leo tried the monkey bars three times, reached the third bar, said 'nearly' and went again.\"",
      },
      {
        title: "Running record",
        body:
          "A continuous, detailed account of everything a child does and says over a set time, often 5 to 10 minutes. Useful when you want to understand a pattern, such as how a child joins play.",
      },
      {
        title: "Learning story",
        body:
          "A narrative of a meaningful moment, written to the child or family, with what learning you noticed and where to next. It turns an observation into assessment and a plan, in words families read.",
      },
      {
        title: "Photos and work samples",
        body:
          "A drawing, a construction or a photo of a process, with a line on what the child did and said. Check your service's device policy: in centre-based services ACECQA says images of children should be taken on service devices.",
      },
      {
        title: "Checklists, time and event samples",
        body:
          "A checklist records whether a skill is seen. A time sample notes what a child is doing at set intervals; an event sample records each time a behaviour happens. Good for questions, not for the whole child.",
      },
    ],
    faqs: [
      {
        question: "What are the types of observation in early childhood?",
        answer:
          "The common ones are jottings, anecdotal records, running records, learning stories, photos and work samples, checklists, and time or event samples. Most services use several, chosen for the question they want to answer.",
      },
      {
        question: "What is the difference between an anecdotal record and a running record?",
        answer:
          "An anecdotal record is a short account of one significant moment, written after it happens. A running record captures everything, continuously, over a set time while you watch.",
      },
      {
        question: "What does a running record look like?",
        answer:
          "Timed lines written while you watch, in the present tense, with the child's exact words: \"10:02 Ari stands at the edge of the sandpit holding a spade. 10:03 Walks to Jess, says 'I dig too?' Jess keeps digging. 10:04 Ari starts digging beside her.\" Interpretation goes in a separate section afterwards.",
      },
      {
        question: "How is a learning story different from an anecdotal record?",
        answer:
          "An anecdotal record states what happened. A learning story tells it as a story, usually to the child or family, and adds what learning you noticed and what you will do next, so it is also assessment and planning.",
      },
      {
        question: "How many observations do we need per child?",
        answer:
          "There is no required number. ACECQA lists a set quota of observations as a misconception; what matters is that documentation shows each child's learning over time and how your program responds.",
      },
      {
        question: "How do you write an objective observation?",
        answer:
          "Describe what the child did and said, in order, before any interpretation: \"Sam stacked five blocks, the sixth fell, he said 'too wobbly' and moved the bottom one\" rather than \"Sam was frustrated but persistent\". Interpretation comes after, and separately.",
      },
    ],
    reviewedAt: "2026-10-28",
    sources: [
      { label: "ACECQA: Standard 1.3, Assessment and planning", url: "https://www.acecqa.gov.au/national-quality-framework/guide-nqf/section-3-national-quality-standard-and-assessment-and-rating/quality-area-1-educational-program-and-practice/standard-13-assessment-and-planning" },
      { label: "Te Whāriki Online: assessment, planning and evaluation", url: "https://tewhariki.tahurangi.education.govt.nz/te-whariki-online/assessment-planning-and-evaluation/5637165598.p" },
      { label: "ACECQA: National Model Code for taking images or videos of children", url: "https://www.acecqa.gov.au/national-model-code-images-ecec" },
    ],
  },
  // People search for the PDF itself. This page sends them to the official
  // copy on Te Whāriki Online and tells them what is on which page. Page
  // numbers are the printed ones, checked against the 2017 English web PDF.
  "te-whariki-pdf": {
    slug: "te-whariki-pdf",
    title: "Te Whāriki PDF: Official 2017 Download and Page Guide",
    description:
      "Where to download the official Te Whāriki 2017 PDF, and what is on which page: the principles, the five strands, the 20 learning outcomes, and assessment.",
    kicker: "Te Whāriki · Aotearoa",
    heading: "The Te Whāriki PDF, and where everything is in it.",
    intro:
      "Te Whāriki: He whāriki mātauranga mō ngā mokopuna o Aotearoa Early childhood curriculum was published by the Ministry of Education in 2017. The official PDF is free on Te Whāriki Online. Below is what is on which page, so you can go straight to the strands, goals and learning outcomes.",
    reviewedAt: "2026-10-06",
    sections: [
      {
        title: "Where to download it",
        body:
          "Te Whāriki Online (tewhariki.tahurangi.education.govt.nz), the Ministry of Education's site, has the curriculum document page with the PDF. Download it from there rather than from a copy on another site, so you know you have the current version.",
      },
      {
        title: "The pages most kaiako need",
        body:
          "The principles are on pages 17 to 21. Strands, goals and learning outcomes start on page 22, with all five strands side by side on pages 24 and 25. Assessment, planning and evaluation is on page 63.",
      },
      {
        title: "Two pathways, one framework",
        body:
          "The printed curriculum is a flip book. One side is Te Whāriki for all early childhood services; the other is Te Whāriki a te Kōhanga Reo, for kōhanga reo affiliated to Te Kōhanga Reo National Trust. Neither is a translation of the other.",
      },
    ],
    faqs: [
      {
        question: "Where can I download the Te Whāriki PDF?",
        answer:
          "From Te Whāriki Online, the Ministry of Education's site for the curriculum, on the page for the Te Whāriki early childhood curriculum document. It is free.",
      },
      {
        question: "What page are the Te Whāriki learning outcomes on?",
        answer:
          "All five strands, with their goals and 20 learning outcomes, are side by side on pages 24 and 25. Each strand then has its own section: Wellbeing from page 26, Belonging 30, Contribution 36, Communication 41 and Exploration 46.",
      },
      {
        question: "How many pages is Te Whāriki?",
        answer:
          "The English web PDF is 72 pages including the covers. The printed page numbers run to 69, so your PDF reader's page counter runs two ahead: printed page 24 is page 26 of the file.",
      },
      {
        question: "When was Te Whāriki last updated?",
        answer:
          "It was first published in 1996 and updated in 2017. The update left the principles and strands untouched and added clearer learning outcomes, 20 in all.",
      },
      {
        question: "Is there a te reo Māori version?",
        answer:
          "The other side of the flip book is Te Whāriki a te Kōhanga Reo, a distinct curriculum pathway for kōhanga reo. The document is clear that neither part is a translation of the other.",
      },
    ],
    sources: [
      {
        label: "Te Whāriki Online: Te Whāriki early childhood curriculum document",
        url: "https://tewhariki.tahurangi.education.govt.nz/te-wh-riki-early-childhood-curriculum-document/5637184332.p",
      },
      {
        label: "Te Whāriki Online: Strands, goals and learning outcomes",
        url: "https://tewhariki.tahurangi.education.govt.nz/te-whariki/our-curriculum/strands/5637145233.c",
      },
    ],
  },
  // Searches for "EYLF V2.0 changes" and "EYLF 2.0 vs 1.0". Every fact here is
  // from ACECQA's Approved Learning Frameworks Update FAQ or the V2.0 framework.
  "eylf-v2-changes": {
    slug: "eylf-v2-changes",
    title: "EYLF V2.0 Changes: What Is New Since Version 1",
    description:
      "What changed in EYLF V2.0: three new principles, seven practices instead of eight, reworded sub-outcomes and when it took effect, checked against ACECQA.",
    kicker: "EYLF V2.0 · Australia",
    heading: "What changed in EYLF V2.0, and what it means for your documentation.",
    intro:
      "All Australian Education Ministers approved EYLF V2.0 in December 2022, and it was released in January 2023. From 1 February 2024 the original EYLF stopped being recognised under the National Law, so services are now assessed against V2.0. ACECQA describes it as an update and refresh, not a rewrite.",
    reviewedAt: "2026-10-06",
    sections: [
      {
        title: "Three new principles",
        body:
          "Aboriginal and Torres Strait Islander perspectives, sustainability, and collaborative leadership and teamwork, taking the principles from five to eight. Two existing principles were also strengthened and renamed.",
      },
      {
        title: "Seven practices, not eight",
        body:
          "Learning through play and intentional teaching became one practice, play-based learning and intentionality. Cultural competence became cultural responsiveness, and assessment for learning became assessment and evaluation for learning, development and wellbeing.",
      },
      {
        title: "Same five outcomes",
        body:
          "The five learning outcomes kept their names, but the sub-outcomes beneath them were revised. Outcome 3 now has three instead of two, and others were reworded, so older templates may use outdated codes.",
      },
    ],
    faqs: [
      {
        question: "When did EYLF V2.0 come into effect?",
        answer:
          "It was released in January 2023 and ran alongside the original EYLF through 2023. From 1 February 2024 the original stopped being recognised under the National Law, and services are assessed and rated against V2.0.",
      },
      {
        question: "What are the three new principles in EYLF V2.0?",
        answer:
          "Aboriginal and Torres Strait Islander perspectives; sustainability; and collaborative leadership and teamwork. With the five existing principles, some renamed, there are eight.",
      },
      {
        question: "Did the EYLF learning outcomes change in V2.0?",
        answer:
          "The five outcomes kept their names. The sub-outcomes were revised: outcome 3 grew from two to three, 2.1 now speaks of children as active and informed citizens, 4.1 adds a growth mindset, and 5.5 refers to digital technologies and media.",
      },
      {
        question: "Did the National Quality Standard change with EYLF V2.0?",
        answer:
          "No. ACECQA's FAQ says the National Quality Standard and the National Law were outside the update and did not change because of it. V2.0 does strengthen the links to the NQS in areas like transitions, sustainability and critical reflection.",
      },
      {
        question: "Does EYLF V2.0 apply in Victoria?",
        answer:
          "The EYLF is a national framework. Victoria's own framework, the VEYLDF, was outside the update and remains an approved learning framework under the National Quality Framework.",
      },
    ],
    sources: [
      {
        label: "ACECQA: Approved Learning Frameworks Update, Frequently Asked Questions (V2.0)",
        url: "https://www.acecqa.gov.au/sites/default/files/2023-01/Approved%20Learning%20Frameworks%20Update%20FAQs_V2.0_0.pdf",
      },
      {
        label: "Belonging, Being and Becoming: The Early Years Learning Framework for Australia (V2.0), 2022",
        url: "https://www.acecqa.gov.au/sites/default/files/2023-01/Belonging_Being_And_Becoming_V2.0.pdf",
      },
      {
        label: "ACECQA: Approved learning frameworks",
        url: "https://www.acecqa.gov.au/nqf/national-law-regulations/approved-learning-frameworks",
      },
    ],
  },
};

// Guides added 13 Oct 2026 (see the file for why), with the shared answers.
import { OCT_2026_DEEP_DIVES, OCT_2026_PAGES } from "./seo-pages-2026-10";
for (const page of Object.values(OCT_2026_PAGES)) {
  SEO_PAGES[page.slug] = { ...page, faqs: [...page.faqs, ...sharedFaqs] };
}

// England (EYFS) and Ireland (Aistear) guides, 13 Oct 2026.
import { INTERNATIONAL_DEEP_DIVES, INTERNATIONAL_PAGES } from "./seo-pages-international";
for (const page of Object.values(INTERNATIONAL_PAGES)) {
  SEO_PAGES[page.slug] = { ...page, faqs: [...page.faqs, ...sharedFaqs] };
}

// The questions the November features answer, 12 Nov 2026.
import { NOV_2026_PAGES } from "./seo-pages-2026-11";
for (const page of Object.values(NOV_2026_PAGES)) {
  SEO_PAGES[page.slug] = { ...page, faqs: [...page.faqs, ...sharedFaqs] };
}

// Re-aimed guides built and held, 25 Nov 2026 (lib/seo-pages-held.ts): same URL, new words, only when switched on.
import { ASSESSMENT_AND_RATING_REAIM, EYLF_PLANNING_CYCLE_REAIM } from "./seo-pages-held";
import { heldPageOn } from "./held-pages";
if (heldPageOn("eylf-planning-cycle")) {
  SEO_PAGES["eylf-planning-cycle"] = { ...EYLF_PLANNING_CYCLE_REAIM, faqs: [...EYLF_PLANNING_CYCLE_REAIM.faqs, ...sharedFaqs] };
}
// The live assessment and rating page, re-aimed at "assessment and rating" (builder X3): new opening, live sources kept.
if (heldPageOn("assessment-and-rating-evidence")) {
  const live = SEO_PAGES["assessment-and-rating-evidence"];
  const sections = ASSESSMENT_AND_RATING_REAIM.sections.map((section) =>
    // The QIP page, linked from the QIP section; dropped by liveLinks while that page is held.
    section.title === "Your QIP and your stories" ? { ...section, links: [{ label: "Your QIP for Quality Area 1, with two examples", href: "/qip-childcare" }] } : section,
  );
  SEO_PAGES["assessment-and-rating-evidence"] = { ...live, ...ASSESSMENT_AND_RATING_REAIM, sections, faqs: [...ASSESSMENT_AND_RATING_REAIM.faqs, ...sharedFaqs] };
}

// Two leader and director pages, 3 Dec 2026 (F12, F13; lib/seo-pages-2026-12.ts), each behind its own held switch.
import { DEC_2026_PAGES } from "./seo-pages-2026-12";
for (const page of Object.values(DEC_2026_PAGES)) {
  if (heldPageOn(page.slug as "ero-internal-evaluation" | "choosing-documentation-software")) {
    SEO_PAGES[page.slug] = { ...page, faqs: [...page.faqs, ...sharedFaqs] };
  }
}

// Attach long-form bodies to the pages that have them. Kept separate so the
// heavy prose lives in its own file and this one stays a readable index.
import { SEO_DEEP_DIVES } from "./seo-deep-dives";
for (const [slug, deepDive] of Object.entries({ ...SEO_DEEP_DIVES, ...OCT_2026_DEEP_DIVES, ...INTERNATIONAL_DEEP_DIVES })) {
  if (SEO_PAGES[slug]) {
    SEO_PAGES[slug].deepDive = deepDive;
  }
}

/**
 * Paths that have their own page in app/. The generic [slug] page must never
 * build these: both builds write the same file, and on the September 2026
 * deploy the thin generic "examples" page silently replaced the real one.
 */
export const DEDICATED_ROUTE_SLUGS = new Set(["examples", "te-whariki-learning-outcomes-guide"]);

export const SEO_PAGE_SLUGS = Object.keys(SEO_PAGES).filter((slug) => !DEDICATED_ROUTE_SLUGS.has(slug));
