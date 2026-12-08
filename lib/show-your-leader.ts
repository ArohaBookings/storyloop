/**
 * /show-your-leader (8 Dec 2026, held page "show-your-leader"): a page an
 * educator sends her leader today. The week-2026-12-08 meeting: the educator
 * has nothing in hand when she asks, and asking can feel like owning up to AI.
 * So the page gives her a case to forward in her own voice: her note, her
 * words, checked line by line, two minutes to read. It names no other product,
 * promises nothing new (no refund, no longer free period, no setup done for
 * the centre), and gives the centre offer only in the repo's own words
 * (lib/offer-wording.ts) and prices only from lib/plans.ts.
 *
 * Distinct from /ask-your-centre, which is for parents.
 */

export const SHOW_YOUR_LEADER_PATH = "/show-your-leader";

/**
 * The message she copies, in her own voice. `offerLine` is the day's centre
 * offer ("Free until 31 January, no card needed"); the sample centre line is
 * left out while that page is held. {greeting} is filled by CopyMessage. Pure.
 */
export function showLeaderMessage({ offerLine, sampleCentre }: { offerLine: string; sampleCentre: boolean }): string {
  return [
    "{greeting} [your leader's name],",
    "",
    "I've been writing my learning stories with StoryLoop. I jot a short note after play, it drafts the story from my note, and I check every line before I save it. The children's own words stay exactly as I wrote them, and I can show you where each line came from in my note.",
    "",
    "Could I send you one of my stories to read? It takes about two minutes, my note is beside it, and you don't need an account.",
    "",
    `If it would help the team, a whole centre can try it. ${offerLine}.`,
    ...(sampleCentre ? ["A made-up sample centre to look around: storyloop.space/sample-centre"] : []),
    "Where children's information is kept: storyloop.space/data-sheet",
    "An AI policy for our service: storyloop.space/ai-policy",
    "For centres: storyloop.space/for-centres",
    "",
    "[your name]",
  ].join("\n");
}

/** The questions a leader asks, answered in one or two sentences each, all true today. */
export const SHOW_YOUR_LEADER_FAQS: Array<{ q: string; a: string }> = [
  {
    q: "Is using AI for learning stories cutting corners?",
    a: "Not when the educator is still the author. She saw the moment and wrote the note; StoryLoop drafts from that note only, and she checks and edits every line before anything is saved or shared.",
  },
  {
    q: "Where is children's information kept?",
    a: "Notes and stories are stored in Sydney, Australia, and are never used to train AI. Use first names only. The data sheet sets it out on one page for an owner or board.",
  },
  {
    q: "Does my leader need an account to read my story?",
    a: "No. She gets a private link to that one story with your note beside it, and answers Looks good or suggests a change. The link lasts 14 days and you can cancel it.",
  },
  {
    q: "Will my leader see everything I write?",
    a: "No. You choose which story to send. On a centre plan, sharing is off until you turn it on. Apart from what you send or share, the most a leader sees is how many stories you write and when.",
  },
];
