import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import test from "node:test";
import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ResourcesPage from "../app/resources/page";
import sitemap from "../app/sitemap";
import { ALL_RESOURCE_CARDS, resourceShelves } from "../lib/resources-hub";
import { HELD_PAGE_ON } from "../lib/held-pages";
import { isHeldPath } from "../lib/buyer-pages";
import { rivalNames } from "../lib/blog-topics";

(globalThis as unknown as { React: typeof React }).React = React;

// B3 (9 Dec 2026): /resources regrouped, leaders and owners first.

const html = () => renderToStaticMarkup(React.createElement(ResourcesPage));
const hrefs = (cards: { href: string }[]) => cards.map((card) => card.href);

test("#leaders comes before #educators, and the H1 is unchanged", () => {
  const page = html();
  assert.ok(page.indexOf('id="leaders"') > 0 && page.indexOf('id="leaders"') < page.indexOf('id="educators"'));
  assert.match(page, /For leaders and owners/);
  assert.match(page, /For educators who write/);
  assert.match(page, /<h1[^>]*>\s*Practical ECE documentation guides, grounded in official sources\.\s*<\/h1>/);
  const { leaders } = resourceShelves();
  assert.ok(leaders.length >= 6 && leaders.length <= 11, String(leaders.length));
  assert.equal(leaders[0].href, "/ai-policy");
  assert.equal(leaders[0].title, "AI policy, family notice and staff briefing");
  for (const card of leaders) assert.ok(page.includes(`data-track="resources_leaders_${card.href.slice(1).replace(/-/g, "_")}"`), card.href);
});

test("a card sits on one shelf only", () => {
  const { leaders, educators } = resourceShelves();
  const all = [...hrefs(leaders), ...hrefs(educators)];
  assert.equal(new Set(all).size, all.length);
});

test("every href on the page is a live page: in the sitemap, or an own route", async () => {
  const urls = new Set((await sitemap()).map((entry) => new URL(entry.url).pathname));
  const { leaders, educators } = resourceShelves();
  for (const href of [...hrefs(leaders), ...hrefs(educators)]) {
    const path = href.split("#")[0];
    assert.ok(urls.has(path) || existsSync(`app${path}/page.tsx`), `${href} is not a live page`);
  }
});

test("with each held switch off, its link is absent (the release-switch test cannot see these objects)", () => {
  const switches = HELD_PAGE_ON as Record<string, boolean>;
  // The switches that take a page away (404) when off; a re-aim switch (eylf-planning-cycle) leaves its page live.
  const heldHere = Object.keys(switches).filter((slug) => {
    if (!ALL_RESOURCE_CARDS.some((card) => card.href === `/${slug}`)) return false;
    const before = switches[slug];
    switches[slug] = false;
    const held = isHeldPath(`/${slug}`);
    switches[slug] = before;
    return held;
  });
  assert.ok(heldHere.includes("sample-centre") && heldHere.includes("professional-growth-cycle-evidence"), heldHere.join(","));
  for (const slug of heldHere) {
    const before = switches[slug];
    try {
      switches[slug] = false;
      const { leaders, educators } = resourceShelves();
      assert.ok(![...hrefs(leaders), ...hrefs(educators)].includes(`/${slug}`), `${slug} still linked while off`);
      assert.ok(!html().includes(`href="/${slug}"`), `${slug} still on the page while off`);
      switches[slug] = true;
      assert.ok([...hrefs(resourceShelves().leaders), ...hrefs(resourceShelves().educators)].includes(`/${slug}`), `${slug} missing while on`);
    } finally {
      switches[slug] = before;
    }
  }
});

test("the shelf words: no em dash, no product named, and no new page sold as free, a template, a printable or a download", () => {
  const { leaders } = resourceShelves();
  const words = leaders.map((card) => `${card.kicker} ${card.title} ${card.description} ${card.cta ?? ""}`).join(" ");
  assert.ok(!words.includes("—"));
  assert.deepEqual(rivalNames(words), []);
  assert.ok(!/\bfree\b|template|printable|download/i.test(words), "leader shelf sells the free material");
});

test("the header and footer are byte-identical to the live commit b62c891", () => {
  const hash = (file: string) => createHash("sha256").update(readFileSync(file)).digest("hex");
  assert.equal(hash("components/landing/Navbar.tsx"), "0107de36d01c9d9ae9d1dd88c744fef3fdd270acc4d2cb626bbac73952acf4ae");
  assert.equal(hash("components/landing/Footer.tsx"), "83f2d159957967912d3ad49cf373c30aff1b5b162aea4efe12918e801c897536");
  assert.ok(!readFileSync("app/resources/page.tsx", "utf8").includes("components/landing/Pricing"));
});
