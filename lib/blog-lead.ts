/**
 * The first answer on four blog posts that sit just outside Google's top
 * three (week of 1 Dec 2026 search report, rankings_push), set in code.
 *
 * TWO SOURCES OF TRUTH, on purpose and contained. These posts live in the
 * production table blog_posts; editing a row there is a production write and
 * needs Leo's yes. So the words that win the search sit here instead, and
 * app/blog/[slug]/page.tsx lets them WIN over the row: seoTitle over
 * seo_title/title in the <title>, h1 over post.title, and the lead paragraph
 * above the excerpt. Leo can copy these words into the rows later and delete
 * the entries here. tests/blog-lead.test.ts fails if a slug here has no
 * lib/blog-topics.ts entry, if a title runs past 60 characters, or if a lead
 * names another product.
 *
 * Every lead is a plain definition or worked example, true of the frameworks,
 * with no product claim (CODEMAP F3). Children named are made up.
 */
export type BlogLead = { seoTitle?: string; h1?: string; lead: string };

export const BLOG_LEAD: Record<string, BlogLead> = {
  "notice-recognise-respond": {
    seoTitle: "Notice, Recognise, Respond in ECE: The Te Whāriki Cycle",
    lead:
      "Notice, recognise, respond is the assessment cycle in Te Whāriki: you notice what a child does, recognise the learning in it, and respond by planning what comes next. For example, you notice Mia rebuild a tower three times and say \"it falls when it's wonky\"; you recognise a working theory about balance; you respond by adding wider blocks and asking what she thinks will happen.",
  },
  "group-learning-story": {
    seoTitle: "Group Learning Story: An Example and When to Write One",
    lead:
      "A group learning story tells one moment that several children shared, and names what each child did. For example: \"Ari, Lily and Sam built a bridge for the trucks this morning. Ari found the long plank, Lily held it steady and Sam said 'it needs a ramp'.\" Write a group story when the learning belongs to the group; give a child their own story when the moment showed something new for them.",
  },
  "learning-dispositions-guide": {
    seoTitle: "Learning Dispositions in Early Childhood: The Five Explained",
    lead:
      "Learning dispositions are the habits of mind a child brings to learning. In the learning story approach there are five, each seen in something a child does: courage and curiosity (taking an interest), trust and playfulness (being involved), perseverance (persisting with difficulty), confidence (expressing an idea or a feeling) and responsibility (taking responsibility).",
  },
  "working-theories-early-childhood": {
    seoTitle: "Working Theories in Te Whāriki: Meaning and Examples",
    lead:
      "A working theory is a child's current idea about how something works, which they test and change as they play. When a child pours water down the same pipe twenty times, changing the angle each time, they are testing a theory about how water moves, and Te Whāriki asks kaiako to notice and support that thinking.",
  },
};

export function blogLead(slug: string): BlogLead | null {
  return BLOG_LEAD[slug] ?? null;
}
