import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { BLOG_LEAD } from "../lib/blog-lead";
import { GUIDE_TOPICS, rivalNames } from "../lib/blog-topics";

test("every blog lead belongs to a known post, fits the title limit and names no other product", () => {
  const slugs = new Set(GUIDE_TOPICS.map((t) => t.slug));
  assert.deepEqual(Object.keys(BLOG_LEAD).sort(), ["group-learning-story", "learning-dispositions-guide", "notice-recognise-respond", "working-theories-early-childhood"]);
  for (const [slug, entry] of Object.entries(BLOG_LEAD)) {
    assert.ok(slugs.has(slug), `${slug} is in lib/blog-topics.ts`);
    if (entry.seoTitle) assert.ok(entry.seoTitle.length <= 60, `${slug} title ${entry.seoTitle.length}`);
    const words = JSON.stringify(entry);
    assert.deepEqual(rivalNames(words), [], slug);
    assert.ok(!/[—–]/.test(words), `${slug}: no dashes`);
    assert.ok(!/StoryLoop/.test(entry.lead), `${slug}: the lead is a definition, not a product claim`);
    assert.ok(entry.lead.split(/\s+/).length <= 80, `${slug}: the lead is a short first answer`);
  }
});

test("the first answers say what the searcher typed", () => {
  assert.match(BLOG_LEAD["notice-recognise-respond"].lead, /^Notice, recognise, respond is /);
  assert.match(BLOG_LEAD["working-theories-early-childhood"].lead, /^A working theory is /);
  for (const d of ["courage", "trust", "perseverance", "confidence", "responsibility"]) assert.match(BLOG_LEAD["learning-dispositions-guide"].lead, new RegExp(d));
  assert.match(BLOG_LEAD["group-learning-story"].lead, /For example/);
});

test("the blog page lets the code lead win over the row, in the title, the heading and above the excerpt", () => {
  const page = readFileSync(new URL("../app/blog/[slug]/page.tsx", import.meta.url), "utf8");
  assert.match(page, /blogLead\(post\.slug\)\?\.seoTitle \|\| post\.seo_title/);
  assert.match(page, /blogLead\(post\.slug\)\?\.h1 \?\? post\.title/);
  assert.ok(page.indexOf('data-testid="blog-lead"') < page.indexOf("post.excerpt &&"));
});
