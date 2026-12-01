/**
 * F4 (3 Dec 2026): which guides show the note-and-draft proof beside the
 * intro on a computer. Story guides only: a page that already opens on a
 * drafter, a product hero, a checklist, a centre band, a curriculum demo of
 * its own (England, Ireland) or the price and FAQ pages keeps its own first
 * screen. Derived from the page's other flags, never a hand list (CODEMAP F4:
 * a fifth hand-kept list of slugs would drift).
 */
export type GuideFirstScreen = {
  /** The page has a statement drafter (TRANSITION_DEMOS), at the top or lower down. */
  statementDrafter: boolean;
  productHero: boolean;
  checklist: boolean;
  centre: boolean;
  noProof: boolean;
  international: boolean;
};

export function showsGuideProofChip(page: GuideFirstScreen): boolean {
  return !page.statementDrafter && !page.productHero && !page.checklist && !page.centre && !page.noProof && !page.international;
}

/** Whose example the chip shows: the page's own country, or the visitor's for a page that serves both. */
export function guideProofRegion(slug: string, au: ReadonlySet<string>, nz: ReadonlySet<string>): "AU" | "NZ" | "visitor" {
  return au.has(slug) ? "AU" : nz.has(slug) ? "NZ" : "visitor";
}
