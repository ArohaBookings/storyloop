import { PLAN_DEFINITIONS } from "@/lib/plans";
import { matchSources } from "@/lib/source-lines";
import { sampleQueue, SAMPLE_CHILDREN, SAMPLE_EDUCATORS, type SampleCountry } from "@/lib/sample-team";

/**
 * The sample centre (F9, 3 Dec 2026, held page "sample-centre"): an invented
 * centre a leader opens with no account and explores in a minute, on a phone
 * or a computer. Built only from the invented team in lib/sample-team.ts
 * (read, never changed) plus the rooms below. Constants only: no database,
 * no request, no account, no AI. Every child, educator, note and story here is
 * made up, and the page says so on every card.
 *
 * What a leader should reach inside 60 seconds:
 *  1. this month's stories by room;
 *  2. which children have no story this month;
 *  3. one story with where each line came from (components/app/SourceLines).
 */

/**
 * The walkthrough film's file in public/film (scripts/film/film-walkthrough.html, 3 Dec 2026).
 * The New Zealand file is named here; the Australian one is the same name with "-au"
 * (walkthroughFiles below). null: the slot renders nothing.
 */
export const WALKTHROUGH_FILM: string | null = "storyloop-walkthrough-nz.mp4";
/** Its poster in public/film, shown before play. */
export const WALKTHROUGH_POSTER: string | null = "storyloop-walkthrough-nz-poster.jpg";

/** The walkthrough's film and poster for this country, or null when no film is named. Pure. */
export function walkthroughFiles(country: SampleCountry, film: string | null = WALKTHROUGH_FILM, poster: string | null = WALKTHROUGH_POSTER) {
  if (!film || !/^[a-z0-9-]+-nz\.mp4$/.test(film)) return null;
  const local = (name: string) => (country === "AU" ? name.replace(/-nz(?=[.-])/, "-au") : name);
  return { film: local(film), poster: poster && /^[a-z0-9-]+-nz-poster\.(jpg|png|webp)$/.test(poster) ? local(poster) : null };
}

/** "This month" on the sample: the last 30 days, since the sample's stories are dated from today. */
export const SAMPLE_MONTH_DAYS = 30;

export type SampleRoom = { key: string; name: string; ages: string; childIds: string[] };

/** Two invented rooms per country. Every sample child is in exactly one. */
export const SAMPLE_ROOMS: Record<SampleCountry, SampleRoom[]> = {
  NZ: [
    { key: "kereru", name: "Kererū room", ages: "3 to 5 years", childIds: ["sample-child-mia", "sample-child-theo", "sample-child-ana"] },
    { key: "piwakawaka", name: "Pīwakawaka room", ages: "2 to 3 years", childIds: ["sample-child-kai", "sample-child-isla", "sample-child-sione"] },
  ],
  AU: [
    { key: "wattle", name: "Wattle room", ages: "3 to 5 years", childIds: ["sample-child-mia", "sample-child-theo", "sample-child-ana"] },
    { key: "banksia", name: "Banksia room", ages: "2 to 3 years", childIds: ["sample-child-kai", "sample-child-isla", "sample-child-sione"] },
  ],
};

/** The country from the page's ?country= (au or nz). Pure. */
export function sampleCentreCountry(value: unknown): SampleCountry {
  return typeof value === "string" && value.toLowerCase() === "au" ? "AU" : "NZ";
}

export type SampleCentre = ReturnType<typeof buildSampleCentre>;

/** Everything the page shows, worked out from the invented team. Pure. */
export function buildSampleCentre(now: Date = new Date(), country: SampleCountry = "NZ") {
  const queue = sampleQueue(now, country);
  const since = now.getTime() - SAMPLE_MONTH_DAYS * 86_400_000;
  const thisMonth = queue.filter((item) => Date.parse(item.createdAt) >= since);
  const idByName = new Map(SAMPLE_CHILDREN.map((child) => [child.name, child.id]));
  const storyChildIds = new Set(thisMonth.map((item) => idByName.get(item.childName ?? "")).filter((id): id is string => Boolean(id)));

  const rooms = SAMPLE_ROOMS[country].map((room) => {
    const children = room.childIds.map((id) => SAMPLE_CHILDREN.find((child) => child.id === id)!).filter(Boolean);
    const stories = thisMonth.filter((item) => room.childIds.includes(idByName.get(item.childName ?? "") ?? ""));
    return {
      key: room.key,
      name: room.name,
      ages: room.ages,
      stories: stories.length,
      children: children.length,
      withStory: children.filter((child) => storyChildIds.has(child.id)).length,
      educators: [...new Set(stories.map((item) => item.author))],
    };
  });

  const withoutStory = SAMPLE_CHILDREN.filter((child) => !storyChildIds.has(child.id)).map((child) => ({
    id: child.id,
    name: child.name,
    room: SAMPLE_ROOMS[country].find((room) => room.childIds.includes(child.id))?.name ?? "",
  }));

  // The story to check: the newest one whose lines trace back to its note
  // (lib/source-lines.ts), so step 3 shows the numbers, not plain text.
  // A saved story's first line is its title; the sample's stories have none, so each gets a plain one.
  const titled = (item: (typeof thisMonth)[number]) => `${item.childName ?? "A child"}'s learning story\n\n${item.storyText}`;
  const traced = (item: (typeof thisMonth)[number]) => {
    try {
      const result = matchSources({ note: item.note ?? "", text: titled(item), kind: "story", childName: item.childName ?? undefined });
      return result.blocks.some((block) => block.type === "para" && block.sentences.some((sentence) => sentence.sources.length > 0));
    } catch {
      return false;
    }
  };
  const checked = thisMonth.find((item) => item.note && item.storyText && traced(item)) ?? thisMonth.find((item) => item.note && item.storyText) ?? null;

  return {
    country,
    rooms,
    storiesThisMonth: thisMonth.length,
    children: SAMPLE_CHILDREN.length,
    withoutStory,
    educators: SAMPLE_EDUCATORS.map((educator) => educator.firstName),
    story: checked
      ? { id: checked.id, author: checked.author, childName: checked.childName ?? "", note: checked.note ?? "", text: titled(checked), outcomes: checked.outcomes.slice(0, 3) }
      : null,
  };
}

/**
 * The leader's questions under the three steps (8 Dec 2026): what each check
 * is evidence of, what her educators do, whether she needs an account, and the
 * price after the free period. Prices from lib/plans.ts; the free period only
 * through the {centre_trial} token (lib/offer-wording.ts). Every sentence is
 * already said elsewhere on the site (/for-centres, /data-sheet): nothing new
 * is promised here. Pure.
 */
export function sampleCentreQuestions(): Array<{ question: string; answer: string }> {
  const starter = PLAN_DEFINITIONS.find((plan) => plan.key === "centre_starter")!;
  const growth = PLAN_DEFINITIONS.find((plan) => plan.key === "centre_growth")!;
  return [
    {
      question: "What is each check evidence of?",
      answer:
        "Stories by room show that assessment and planning happen in every room, month by month. The children with no story show that you notice who is being missed. Where each line came from shows that a story rests on what the educator saw and heard, with the child's own words kept. In New Zealand that is evidence you can bring to ERO's review of your service and to your own internal evaluation. In Australia it supports assessment and rating under Quality Area 1, Educational program and practice.",
    },
    {
      question: "What do my educators have to do?",
      answer:
        "Write a short note after play, as they do now. StoryLoop drafts the learning story from it, linked to Te Whāriki or the EYLF. The educator checks every line, edits what she wants and saves it. To show you a story she shares it, or sends you one story to check. Sharing is off until she turns it on.",
    },
    {
      question: "Do I need an account to check a story?",
      answer:
        "No. When an educator sends you a story you get a private link to it, with her note beside it. Checking takes about two minutes, and the link lasts 14 days.",
    },
    {
      question: "What does it cost after the free period?",
      answer: `Centre Starter is NZ$${starter.price.NZD} or A$${starter.price.AUD} a month for up to ${starter.seats} educators. Centre Growth is NZ$${growth.price.NZD} or A$${growth.price.AUD} a month for up to ${growth.seats}. Children are unlimited and there is no per-child fee. A centre starts {centre_trial} with no card. If the free period ends with no card added, nothing is charged: the plan ends and every story is kept.`,
    },
    {
      question: "Is this a real centre?",
      answer:
        "No. The centre, its rooms, educators, children, notes and stories are all made up, so nothing here is about a real child.",
    },
  ];
}
