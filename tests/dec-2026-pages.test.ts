import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DEC_2026_PAGES } from "../lib/seo-pages-2026-12";
import { SEO_PAGES, SEO_PAGE_SLUGS } from "../lib/seo-pages";
import { heldPageOn } from "../lib/held-pages";
import { HELD_GUIDE_SLUGS, isHeldPath, liveLinks } from "../lib/buyer-pages";
import { HELD_GUIDE_PRODUCT as GUIDE_PRODUCT } from "../lib/guide-product";
import { rivalNames } from "../lib/blog-topics";

const SLUGS = ["ero-internal-evaluation", "choosing-documentation-software"] as const;

test("the two December pages are served exactly when their switch is on", () => {
  assert.deepEqual([...HELD_GUIDE_SLUGS].sort(), [...SLUGS].sort());
  for (const slug of SLUGS) {
    assert.equal(Boolean(SEO_PAGES[slug]), heldPageOn(slug), slug);
    assert.equal(SEO_PAGE_SLUGS.includes(slug), heldPageOn(slug), slug);
    assert.equal(isHeldPath(`/${slug}`), !heldPageOn(slug), slug);
    assert.equal(liveLinks([{ href: `/${slug}` }]).length, heldPageOn(slug) ? 1 : 0, slug);
  }
});

test("their words fit search, name no other product, carry no price and no dash", () => {
  for (const slug of SLUGS) {
    const page = DEC_2026_PAGES[slug];
    assert.ok(page.title.length <= 60, `${slug} title ${page.title.length}`);
    assert.ok(page.description.length <= 155, `${slug} description ${page.description.length}`);
    const words = JSON.stringify(page) + JSON.stringify(GUIDE_PRODUCT[slug]);
    assert.deepEqual(rivalNames(words), [], slug);
    assert.ok(!/[—–]/.test(words), `${slug}: no dashes`);
    assert.ok(!/(NZ|A)?\$\s?\d/.test(words), `${slug}: no price written in (prices come from the centre button)`);
    assert.ok(page.intro.split(/[.!?]\s/)[0].length < 260, `${slug}: the first answer is one plain sentence`);
  }
  assert.match(DEC_2026_PAGES["ero-internal-evaluation"].intro, /^Internal evaluation is /);
  assert.equal(DEC_2026_PAGES["choosing-documentation-software"].sections.length, 8);
});

test("both are leader pages with the centre start button, and the ERO page is Aotearoa's", () => {
  const page = readFileSync(new URL("../app/[slug]/page.tsx", import.meta.url), "utf8");
  const centre = page.slice(page.indexOf("const CENTRE_SLUGS"), page.indexOf("]);", page.indexOf("const CENTRE_SLUGS")));
  const nz = page.slice(page.indexOf("const NZ_SLUGS"), page.indexOf("]);", page.indexOf("const NZ_SLUGS")));
  for (const slug of SLUGS) assert.ok(centre.includes(`"${slug}"`), slug);
  assert.ok(nz.includes('"ero-internal-evaluation"'));
  for (const slug of SLUGS) assert.equal(GUIDE_PRODUCT[slug]?.kind, "leader");
});
