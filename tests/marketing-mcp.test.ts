import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import {
  MARKETING_TOOLS, MARKETING_MCP_INSTRUCTIONS, bearerToken, cleanDraft, pageFacts, passwordMatches,
  publicPath, publishProblems, sitePath, sourceClass, wordCount,
} from "../lib/marketing-mcp";

const sha = (s: string) => createHash("sha256").update(s).digest("hex");
const words = (n: number) => Array.from({ length: n }, (_, i) => `word${i % 50}`).join(" ");
const good = () => ({
  title: "How to write a learning story in ten minutes",
  slug: "learning-story-in-ten-minutes",
  excerpt: "A short way through.",
  body_markdown: `## Start with what you saw\n\n${words(520)}\n\nSee [the plans](https://storyloop.space/pricing): Educator is NZ$21 a month.`,
  seo_title: "Write a learning story in ten minutes",
  seo_description: "A plain guide for early childhood educators: what to notice, what to write and how to link it to the curriculum.",
});

test("the password is checked against its SHA-256 only, and an unset hash lets nobody in", () => {
  assert.equal(passwordMatches("open sesame", sha("open sesame")), true);
  assert.equal(passwordMatches("open sesame", sha("open sesame").toUpperCase()), true);
  assert.equal(passwordMatches("open sesamE", sha("open sesame")), false);
  assert.equal(passwordMatches("open sesame", undefined), false);
  assert.equal(passwordMatches("open sesame", ""), false);
  assert.equal(passwordMatches("", sha("")), false, "an empty password never works");
  assert.equal(passwordMatches(null, sha("x")), false);
  assert.equal(passwordMatches("x", "not-a-hash"), false);
  assert.equal(bearerToken("Bearer abc.def"), "abc.def");
  assert.equal(bearerToken("bearer   abc"), "abc");
  assert.equal(bearerToken("Basic abc"), null);
  assert.equal(bearerToken(null), null);
});

test("a good post passes every gate", () => {
  assert.deepEqual(publishProblems(good()), []);
});

test("each gate stops what it should", () => {
  const has = (p: string[], key: string) => p.some((x) => x.startsWith(key));
  assert.ok(has(publishProblems({ ...good(), body_markdown: words(100) }), "too_short"));
  assert.ok(has(publishProblems({ ...good(), body_markdown: `${words(500)} — then` }), "dashes"));
  assert.ok(has(publishProblems({ ...good(), title: "Better than Storypark for busy teams" }), "names_other_products"));
  assert.ok(has(publishProblems({ ...good(), body_markdown: `${words(500)} Ask ChatGPT for help.` }), "names_other_products"));
  assert.ok(has(publishProblems({ ...good(), body_markdown: `${words(500)} It costs NZ$15 a month.` }), "price_not_locked"));
  assert.ok(!has(publishProblems({ ...good(), body_markdown: `${words(500)} Centre Growth is NZ$219 or A$199.00.` }), "price_not_locked"));
  assert.ok(has(publishProblems({ ...good(), body_markdown: `${words(500)} [plans](/pricing)` }), "links"));
  assert.ok(has(publishProblems({ ...good(), body_markdown: `${words(500)} <script>x</script>` }), "html"));
  assert.ok(has(publishProblems({ ...good(), body_markdown: `${words(500)} [TODO: a number]` }), "placeholder_text"));
  assert.ok(has(publishProblems({ ...good(), seo_title: "x".repeat(61) }), "seo_title"));
  assert.ok(has(publishProblems({ ...good(), seo_description: "too short" }), "seo_description"));
  assert.ok(has(publishProblems({ ...good(), slug: "Bad Slug" }), "slug"));
});

test("an edit keeps every field it does not name", () => {
  const existing = { ...good(), category: "guide", region: "NZ", tags: ["eylf"], cover_emoji: null };
  const result = cleanDraft({ title: "A new title for the same post" }, existing);
  assert.ok(result.ok);
  if (!result.ok) return;
  assert.equal(result.draft.title, "A new title for the same post");
  assert.equal(result.draft.slug, existing.slug, "the slug of a post never changes by editing");
  assert.equal(result.draft.body_markdown, existing.body_markdown);
  assert.deepEqual(result.draft.tags, ["eylf"]);
  assert.equal(result.draft.region, "NZ");
  const fresh = cleanDraft({ title: "Te Whāriki strands, in plain words", body_markdown: "x" }, null);
  assert.ok(fresh.ok && /^[a-z0-9-]+$/.test(fresh.draft.slug));
  assert.equal(cleanDraft({ title: "t", body_markdown: "x", category: "nope" }, null).ok, false);
  assert.equal(cleanDraft({ title: "t", body_markdown: "x", region: "US" }, null).ok, false);
  assert.equal(cleanDraft({ body_markdown: "x" }, null).ok, false, "a new post needs a title");
});

test("only storyloop.space paths are fetched or sent for indexing", () => {
  assert.equal(sitePath("/for-centres"), "/for-centres");
  assert.equal(sitePath("https://storyloop.space/blog/x"), "/blog/x");
  assert.equal(sitePath("https://storyloop.space"), "/");
  for (const bad of ["//evil.example/x", "https://evil.example/", "/\\evil", "for-centres", "/a b", 42, null, "https://storyloop.space.evil.example/x"]) {
    assert.equal(sitePath(bad), null, String(bad));
  }
});

test("arrivals are classed by where they came from", () => {
  assert.equal(sourceClass("www.google.co.nz"), "search");
  assert.equal(sourceClass("bing.com"), "search");
  assert.equal(sourceClass("chatgpt.com"), "ai");
  assert.equal(sourceClass("copilot.microsoft.com"), "ai");
  assert.equal(sourceClass("l.facebook.com"), "social");
  assert.equal(sourceClass(null, "resend", "email"), "email");
  assert.equal(sourceClass(null), "direct");
  assert.equal(sourceClass("someblog.example"), "other");
});

test("landing paths never show a private link token", () => {
  assert.equal(publicPath("/family/aB3dE5fG7hJ9kL"), "/family/:id");
  assert.equal(publicPath("/join/0f8a2c4e-1b2d-4c3e-9f00-123456789abc"), "/join/:id");
  assert.equal(publicPath("/blog/eylf-outcomes-explained?utm_source=x"), "/blog/eylf-outcomes-explained");
  assert.equal(publicPath("/learning-story-examples-eylf"), "/learning-story-examples-eylf");
  assert.equal(publicPath(""), "/");
});

test("page facts are read the way a search engine reads them", () => {
  const html = `<html><head><title>Plans &amp; prices | StoryLoop</title><meta name="description" content="What it costs."/>
    <link rel="canonical" href="https://storyloop.space/pricing"/><script type="application/ld+json">{"@type":"FAQPage"}</script></head>
    <body><h1>Plans</h1><p>One two three</p><a href="/signup">x</a><a href="https://example.org">y</a></body></html>`;
  const f = pageFacts(html);
  assert.equal(f.title, "Plans & prices | StoryLoop");
  assert.equal(f.meta_description, "What it costs.");
  assert.equal(f.canonical, "https://storyloop.space/pricing");
  assert.deepEqual(f.h1, ["Plans"]);
  assert.deepEqual(f.json_ld_types, ["FAQPage"]);
  assert.equal(f.internal_links, 1);
  assert.equal(f.external_links, 1);
  assert.equal(f.robots, "(none: indexable)");
  assert.equal(wordCount("  a b\n c "), 3);
});

test("every tool listed has a handler, and nothing returns a person", () => {
  const route = readFileSync("app/api/mcp/marketing/route.ts", "utf8");
  for (const tool of MARKETING_TOOLS) assert.ok(route.includes(`name === "${tool.name}"`), tool.name);
  assert.doesNotMatch(route, /from\("(profiles|stories|children|centre_members)"\)|user_id|full_name|select\("[^"]*email/, "the marketing MCP never reads people");
  assert.match(route, /passwordMatches\(bearerToken/);
  assert.match(MARKETING_MCP_INSTRUCTIONS, /NZ\$21 \(A\$19\)/);
  assert.match(MARKETING_MCP_INSTRUCTIONS, /Never invent anything/);
});
