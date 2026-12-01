import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { EXAMPLES_HUB_CHILDREN, examplesHubChild } from "../lib/examples-hub";
import { SEO_PAGES } from "../lib/seo-pages";
import { GUIDE_TOPICS, rivalNames } from "../lib/blog-topics";
import { isHeldPath } from "../lib/buyer-pages";

test("every hub child is a live guide or a known post, and none is held", () => {
  const posts = new Set(GUIDE_TOPICS.map((t) => t.slug));
  for (const child of EXAMPLES_HUB_CHILDREN) {
    if (child.href.startsWith("/blog/")) assert.ok(posts.has(child.href.slice(6)), `${child.href} is a known post`);
    else assert.ok(SEO_PAGES[child.href.slice(1)], `${child.href} is a live guide`);
    assert.ok(!isHeldPath(child.href), `${child.href} is not held`);
    assert.deepEqual(rivalNames(child.label + child.line), [], child.href);
    assert.ok(!/[—–]/.test(child.line), child.href);
  }
  assert.equal(new Set(EXAMPLES_HUB_CHILDREN.map((c) => c.href)).size, EXAMPLES_HUB_CHILDREN.length);
});

test("each child page links up to the hub, in the page and in its breadcrumb", () => {
  assert.equal(examplesHubChild("/learning-story-examples-nz")?.label, "Aotearoa, Te Whāriki");
  assert.equal(examplesHubChild("/examples"), null);
  const guide = readFileSync(new URL("../app/[slug]/page.tsx", import.meta.url), "utf8");
  assert.match(guide, /hubChild && <ExamplesHubCrumb/);
  assert.match(guide, /position: 2, name: EXAMPLES_HUB\.label/);
  const blog = readFileSync(new URL("../app/blog/[slug]/page.tsx", import.meta.url), "utf8");
  assert.match(blog, /hubChild && <ExamplesHubCrumb/);
  const hub = readFileSync(new URL("../app/examples/page.tsx", import.meta.url), "utf8");
  assert.match(hub, /<ExamplesHubCards \/>/);
  assert.match(hub, /title: \{ absolute: "Learning story examples: 12 real notes and drafts" \}/);
});
