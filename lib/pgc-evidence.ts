import { TE_WHARIKI_STRANDS } from "@/lib/te-whariki-strands";

/**
 * /professional-growth-cycle-evidence (9 Dec 2026, held page
 * "professional-growth-cycle-evidence"): for NZ kaiako who write learning
 * stories every week and meet the Professional Growth Cycle (PGC) with their
 * leader. Primary search "professional growth cycle evidence", variant
 * "naturally occurring evidence" (money-seo select, 9 Dec 2026).
 *
 * The angle is the Teaching Council's own: the PGC asks for no evidential
 * documents and speaks of naturally occurring evidence from everyday practice.
 * A learning story she already wrote shows that practice, and she can choose to
 * bring one to a professional conversation with her leader.
 *
 * Rules (storyloop-ops/reports/week-2026-12-08/work/PGC-FACTS.md, checked on
 * teachingcouncil.nz on 9 Dec 2026):
 * - Only the sentences in COUNCIL_QUOTES are attributed to the Council, word
 *   for word, each linked to the page it is on.
 * - Never: that the Council mentions, requires or recommends learning stories;
 *   that she must collect, file or keep evidence; "no paperwork at all"; that
 *   re-certification changes on 1 January 2027; names of individual Standards.
 * - The sheet is a sheet for a conversation: not a Council form, not a record
 *   she must keep, no signature lines, and nothing is typed into the page.
 * - The example is made up and says so; first names only, initials on the sheet.
 */

export const PGC_SLUG = "professional-growth-cycle-evidence";
export const PGC_PATH = `/${PGC_SLUG}`;

export const PGC_TITLE = "Professional Growth Cycle Evidence: What Kaiako Already Have";
export const PGC_DESCRIPTION =
  "The PGC has \"no requirement to create evidential documents\". See how a learning story you already wrote shows your everyday practice.";
export const PGC_H1_LEAD = "Professional Growth Cycle evidence:";
export const PGC_H1_REST = "the practice you already have";

export const COUNCIL_PAGES = {
  elementA: "https://teachingcouncil.nz/en/grow-my-practice/professional-growth/professional-growth-cycle/Element-A",
  elementD: "https://teachingcouncil.nz/en/grow-my-practice/professional-growth/professional-growth-cycle/Element-D",
  elementE: "https://teachingcouncil.nz/en/grow-my-practice/professional-growth/professional-growth-cycle/Element-E",
  move2026: "https://teachingcouncil.nz/en/code-and-standards/our-code-our-standards/move-to-the-2026-standards",
  news2026: "https://teachingcouncil.nz/en/news-and-advocacy/news-and-articles/preparing-for-the-2026-standards-for-the-teaching-profession",
  endorserGuidelines: "https://res.cloudinary.com/dwavcpl93/image/upload/v1754005961/extracted_pdfs_from_sspak/Endorser_Guidelines.pdf",
  examplesList: "https://res.cloudinary.com/dwavcpl93/image/upload/v1762483821/Naturally_occurring_evidence_brainstorm_vhpwgm.pdf",
} as const;

/** Every sentence the page attributes to the Teaching Council, verbatim (PGC-FACTS.md section 4), with its page. */
export const COUNCIL_QUOTES = {
  noDocuments: { text: "no requirement to create evidential documents", url: COUNCIL_PAGES.elementE },
  everyday: { text: "the evidence of the Standards that comes from everyday teaching practice", url: COUNCIL_PAGES.elementA },
  improving: { text: "a focus on 'improving rather than proving' the Standards", url: COUNCIL_PAGES.elementA },
  conversations: { text: "may play a useful role in supporting professional conversations", url: COUNCIL_PAGES.endorserGuidelines },
  settingDocumentation: {
    text: "There will be documentation in each setting that provides visibility of the process for participation in the professional growth cycle for teachers.",
    url: COUNCIL_PAGES.elementE,
  },
  feedback: {
    text: "Feedback might come from an observation. It might come from learners, caregivers or whānau, other teachers, leaders, or Principals",
    url: COUNCIL_PAGES.elementD,
  },
  confirmAnnually: {
    text: "Principals and professional leaders will confirm annually that each teacher has participated in the annual cycle",
    url: COUNCIL_PAGES.elementE,
  },
  standardsDate: { text: "The 2026 Standards will take effect from 1 January 2027.", url: COUNCIL_PAGES.news2026 },
  recertification: { text: "the Professional Growth Cycle, which will form the basis for re-certification from 2027", url: COUNCIL_PAGES.move2026 },
  bothStandards: {
    text: "For a time, this will mean using annual summary statements that reflect both the 2017 and 2026 Standards when making endorsements.",
    url: COUNCIL_PAGES.news2026,
  },
  everyThreeYears: { text: "Endorsement decisions for the renewal of practising certificates are made every three years.", url: COUNCIL_PAGES.move2026 },
} as const;

export type CouncilQuoteKey = keyof typeof COUNCIL_QUOTES;

/** The Te Whāriki outcomes the made-up story links to, from the repo's outcome data (never typed from memory). */
const EXPLORATION = TE_WHARIKI_STRANDS.find((strand) => strand.slug === "mana-aoturoa-exploration")!;
export const PGC_EXAMPLE_STRAND = { maori: EXPLORATION.maori, english: EXPLORATION.english };
export const PGC_EXAMPLE_OUTCOME = EXPLORATION.outcomes.find((outcome) => /working theories/.test(outcome.en))!;

/**
 * The made-up example, written by hand (no AI): a kaiako's note, the short
 * story she wrote from it, and the sheet she filled in for a conversation with
 * her leader. Hana, Tama and Mere are invented. The sheet uses initials only.
 */
export const PGC_EXAMPLE = {
  kaiako: "Hana",
  leader: "Mere",
  note: "Tama, water trough, about 20 min. Poured the big jug into the funnel again and again. Lifted the funnel high, then low, then high. \"It goes faster when it's up high!\" Asked me for a longer tube.",
  story: {
    happened:
      "Tama, today at the water trough you poured the big jug into the funnel again and again. Then you lifted the funnel high, then low, then high again. \"It goes faster when it's up high!\" you told me, and you asked for a longer tube.",
    learning:
      "You had an idea about height and speed, and you kept testing it, changing one thing at a time and watching what the water did.",
    next: "Tomorrow the longer tube will be waiting at the trough. I will ask your whānau whether you test ideas like this at home.",
  },
  sheet: {
    date: "10/12",
    story: "T. at the water trough",
    practice:
      "I waited and watched before I spoke, so the idea about height and speed stayed T.'s own. I wrote down his exact words. I followed his question with a longer tube the next day.",
    next: "Ask T.'s whānau about water play at home and add their words to the story.",
    leader: "Mere and I talked about how long to wait before stepping in. Next time I will note how long I waited.",
  },
} as const;

/** The blank sheet's lines, in order. Printed and written on by hand: the page has no field to type into. */
export const PGC_SHEET_FIELDS = [
  { key: "date", label: "Date", lines: 1 },
  { key: "story", label: "The story (a few words)", lines: 1 },
  { key: "practice", label: "What this story shows about my practice", lines: 4 },
  { key: "next", label: "What I would try next", lines: 3 },
  { key: "leader", label: "My leader's comment, or notes from our conversation (optional)", lines: 4 },
] as const;

export const PGC_SHEET_TITLE = "A one-page sheet for your professional conversation";
export const PGC_SHEET_NAME_RULE = "No child's name: use initials or none.";
export const PGC_SHEET_FOOTER = "From storyloop.space/professional-growth-cycle-evidence. This is not a Teaching Council form, and you do not have to keep it.";

/**
 * The questions a kaiako asks, each answer standing on its own so a search
 * answer can quote it. Each is true today: the Council lines are quoted from
 * PGC-FACTS.md; the StoryLoop lines match the app (shares_stories defaults to
 * false in supabase/migrations/20260917_centre_team_model.sql; "Send this story
 * to your leader" under a saved story; 3 free stories a month).
 */
export const PGC_FAQS: Array<{ q: string; a: string }> = [
  {
    q: "What evidence does the Professional Growth Cycle need?",
    a: "The Teaching Council's Element E page says there is \"no requirement to create evidential documents\". The same page notes: \"There will be documentation in each setting that provides visibility of the process for participation in the professional growth cycle for teachers.\" So your setting keeps a record of the process, and you do not have to build evidence documents of your own.",
  },
  {
    q: "What is naturally occurring evidence?",
    a: "The Council's Element A page says naturally occurring evidence \"refers to the evidence of the Standards that comes from everyday teaching practice\", and asks for \"a focus on 'improving rather than proving' the Standards\". In plain words: the teaching you already do. A learning story you wrote is one record of that everyday teaching.",
  },
  {
    q: "Do I have to bring a learning story to my Professional Growth Cycle conversation?",
    a: "No. Bringing one is your choice, and this page is StoryLoop's suggestion, not Teaching Council guidance. A story you wrote this term is a simple place to start because it already shows what you noticed, what you made of it and what you did next.",
  },
  {
    q: "Is the one-page sheet a Teaching Council form?",
    a: "No. It is a sheet from StoryLoop to jot your thoughts before, or during, a conversation with your leader. It is not a record you have to keep. Use initials or no name for the child, and print it or save it as a PDF.",
  },
  {
    q: "Who confirms my Professional Growth Cycle each year?",
    a: "Your leader. The Council's Element E page says: \"Principals and professional leaders will confirm annually that each teacher has participated in the annual cycle\". In an early childhood service that is your professional leader.",
  },
  {
    q: "Can my leader see the stories I write in StoryLoop?",
    a: "Only the ones you send or share. Under a saved story, Send this story to your leader gives them that one story with your note beside it. On a centre plan, sharing your stories is off until you turn it on. Apart from what you send or share, the most a leader sees is how many stories you write and when.",
  },
  {
    q: "Does StoryLoop write the story for me?",
    a: "StoryLoop drafts the learning story from your own note, with the Te Whāriki strands and outcomes the moment shows, and you check every line before you save it. Three stories a month are free.",
  },
];

/** The Council pages behind the page, shown as its sources. */
export const PGC_SOURCES = [
  { label: "Teaching Council: Professional Growth Cycle, Element A (naturally occurring evidence)", url: COUNCIL_PAGES.elementA },
  { label: "Teaching Council: Professional Growth Cycle, Element D (feedback)", url: COUNCIL_PAGES.elementD },
  { label: "Teaching Council: Professional Growth Cycle, Element E (annual confirmation)", url: COUNCIL_PAGES.elementE },
  { label: "Teaching Council: Move to the 2026 Standards", url: COUNCIL_PAGES.move2026 },
  { label: "Teaching Council: Preparing for the 2026 Standards (news, 21 August 2026)", url: COUNCIL_PAGES.news2026 },
  { label: "Teaching Council: Endorser Guidelines (download linked from Element E)", url: COUNCIL_PAGES.endorserGuidelines },
];

/** The llms.txt line, present exactly while the page is on (tests/pgc-evidence.test.ts). */
export const PGC_LLMS_LINE =
  "- Professional Growth Cycle evidence for kaiako: the Teaching Council says there is no requirement to create evidential documents; how a learning story you already wrote shows your everyday practice in a conversation with your leader: https://storyloop.space/professional-growth-cycle-evidence";
