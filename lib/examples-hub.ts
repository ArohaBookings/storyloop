/**
 * F11 (3 Dec 2026): /examples is the hub for "learning story examples".
 * Five pages split that one search (week of 1 Dec search report: positions
 * 5.4 to 13.3), so the hub links down to each child page by age and
 * curriculum, and each child page links back up with a visible breadcrumb and
 * a three-level BreadcrumbList. No URL moves and no page merges: each child
 * keeps its own intent (NZ = Te Whāriki, EYLF = V2.0 outcomes, preschool =
 * ages 3 to 5, templates = templates). tests/examples-hub.test.ts checks every
 * code child is a live guide and none is held.
 */
export type ExamplesHubChild = { href: string; label: string; line: string; intent: string };

export const EXAMPLES_HUB_CHILDREN: ExamplesHubChild[] = [
  { href: "/learning-story-examples-nz", label: "Aotearoa, Te Whāriki", line: "Six stories from 9 months to 4 years, each linked to a strand and learning outcome.", intent: "learning story examples nz" },
  { href: "/learning-story-examples-eylf", label: "Australia, EYLF V2.0", line: "Six stories from 10 months to 4 years, each with the V2.0 outcome it shows.", intent: "eylf learning story examples" },
  { href: "/learning-story-examples-preschool", label: "Preschool, ages 3 to 5", line: "Seven stories for three to five year olds, from waiata to marble runs.", intent: "learning story examples preschool" },
  { href: "/blog/learning-story-examples-babies", label: "Babies and infants", line: "Short examples written from what a baby's body, gaze and sounds did.", intent: "learning story examples babies" },
  { href: "/blog/learning-story-examples-toddlers", label: "Toddlers", line: "Examples that keep a toddler's one or two words exactly as said.", intent: "learning story examples toddlers" },
  { href: "/learning-story-next-steps-examples", label: "Next steps", line: "Twelve real 'where to next' sections, babies to five year olds.", intent: "learning story next steps examples" },
  { href: "/first-learning-story-of-the-year", label: "A new child's first story", line: "Six settling-in stories, and what to ask families first.", intent: "first learning story" },
  { href: "/blog/learning-story-examples-templates", label: "Examples with templates", line: "Three worked examples beside a structure you can reuse.", intent: "learning story examples templates" },
];

export const EXAMPLES_HUB = { href: "/examples", label: "Learning story examples" } as const;

/** The hub child for a path ("/learning-story-examples-nz", "/blog/..."), or null. */
export function examplesHubChild(path: string): ExamplesHubChild | null {
  return EXAMPLES_HUB_CHILDREN.find((child) => child.href === path) ?? null;
}
