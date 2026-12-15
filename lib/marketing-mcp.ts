import { createHash, timingSafeEqual } from "crypto";
import { BLOG_CATEGORIES, slugify } from "@/lib/blog";
import { rivalNames, unsupportedCitations } from "@/lib/blog-topics";

/**
 * The marketing MCP, the pure half (16 Dec 2026). Leo: "create an MCP that has
 * a link and a password where Claude Code can make blog posts, work on SEO,
 * AEO, GEO, Bing". The route is app/api/mcp/marketing/route.ts.
 *
 * Kept apart from the admin MCP (app/api/mcp/route.ts) on purpose: this one
 * never returns a person (no email, name, id or story), so a leaked marketing
 * password cannot leak a customer. It can write only blog posts, and every
 * public word passes the same gates as the daily blog writer, plus the locked
 * prices. Every change keeps the row as it was first (blog_post_revisions), so
 * any edit can be undone.
 */

export const MARKETING_MCP_ENV = "MARKETING_MCP_PASSWORD_SHA256";
export const PUBLISH_PER_DAY = 3;
export const LIVE_EDITS_PER_DAY = 10;
export const INDEXING_CALLS_PER_DAY = 20;
export const MIN_WORDS = 450;
export const MAX_WORDS = 4000;
export const SITE = "https://storyloop.space";

/** True only for the right password, compared as SHA-256 digests in constant time. No hash set means switched off. */
export function passwordMatches(presented: string | null | undefined, expectedSha256Hex: string | undefined): boolean {
  const expectedHex = (expectedSha256Hex ?? "").trim().toLowerCase();
  if (!presented || !/^[a-f0-9]{64}$/.test(expectedHex)) return false;
  const given = createHash("sha256").update(presented, "utf8").digest();
  const expected = Buffer.from(expectedHex, "hex");
  return given.length === expected.length && timingSafeEqual(given, expected);
}

export function bearerToken(header: string | null | undefined): string | null {
  const match = (header ?? "").match(/^Bearer\s+(\S.*)$/i);
  return match ? match[1].trim() : null;
}

/** The only amounts public copy may state: the locked plans (NZ$21/33/109/219, A$19/29/99/199) and free. */
const LOCKED_AMOUNTS = new Set(["0", "19", "21", "29", "33", "99", "109", "199", "219"]);
const REGIONS = new Set(["both", "NZ", "AU", "nz", "au", "uk", "ie"]);
const CATEGORY_KEYS: Set<string> = new Set(BLOG_CATEGORIES.map((c) => c.key));

export type PostFields = {
  title: string;
  slug: string;
  excerpt: string | null;
  body_markdown: string;
  seo_title: string | null;
  seo_description: string | null;
};

export function wordCount(text: string) {
  return text.trim().split(/\s+/).filter(Boolean).length;
}

/** Why a post may not be public yet. An empty list means it may go live. */
export function publishProblems(post: PostFields, verifiedFacts: string[] = []): string[] {
  const problems: string[] = [];
  const all = [post.title, post.excerpt ?? "", post.seo_title ?? "", post.seo_description ?? "", post.body_markdown].join("\n");
  const words = wordCount(post.body_markdown);
  if (post.title.trim().length < 10 || post.title.length > 90) problems.push("title_length: 10 to 90 characters");
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(post.slug) || post.slug.length > 80) problems.push("slug: lower-case words joined by hyphens, at most 80 characters");
  if (words < MIN_WORDS) problems.push(`too_short: ${words} words, at least ${MIN_WORDS}`);
  if (words > MAX_WORDS) problems.push(`too_long: ${words} words, at most ${MAX_WORDS}`);
  if (post.seo_title && post.seo_title.length > 60) problems.push("seo_title: at most 60 characters");
  if (post.seo_description && (post.seo_description.length < 70 || post.seo_description.length > 160)) problems.push("seo_description: 70 to 160 characters");
  if (/[—–]/.test(all)) problems.push("dashes: no em or en dashes (house style)");
  const rivals = rivalNames(all);
  if (rivals.length) problems.push(`names_other_products: ${rivals.slice(0, 5).join("; ")} (StoryLoop pages sell StoryLoop only)`);
  const citations = unsupportedCitations(`${post.title}\n${post.body_markdown}`, verifiedFacts);
  if (citations.length) {
    problems.push(`unsupported_citations: ${citations.slice(0, 5).join("; ")} (remove them, or pass the exact wording from the official source in verified_facts)`);
  }
  if (/\[\s*TODO|lorem ipsum|\{\{|\bXXX\b|\bTBD\b/i.test(all)) problems.push("placeholder_text");
  if (/<\/?[a-z][^>]*>/i.test(all)) problems.push("html: write Markdown, not HTML");
  if (/\]\((?!https:\/\/)[^)]*\)/.test(post.body_markdown)) {
    problems.push("links: write full https:// addresses, for example https://storyloop.space/pricing (other links do not render)");
  }
  for (const match of all.matchAll(/(?:NZ\$|AU\$|A\$|US\$|\$)\s?(\d+(?:[.,]\d{1,2})?)/g)) {
    const amount = match[1].replace(/[.,]00$/, "");
    if (!LOCKED_AMOUNTS.has(amount)) {
      problems.push(`price_not_locked: ${match[0]} (the only prices are NZ$21, NZ$33, NZ$109, NZ$219 and A$19, A$29, A$99, A$199)`);
      break;
    }
  }
  return problems;
}

type Existing = {
  title: string;
  slug: string;
  excerpt: string | null;
  body_markdown: string;
  category: string;
  region: string;
  tags: string[];
  cover_emoji: string | null;
  seo_title: string | null;
  seo_description: string | null;
} | null;

export type CleanDraft = {
  slug: string;
  title: string;
  excerpt: string | null;
  body_markdown: string;
  category: string;
  region: string;
  tags: string[];
  cover_emoji: string | null;
  seo_title: string | null;
  seo_description: string | null;
};

const text = (value: unknown, max: number) => (typeof value === "string" ? value.trim().slice(0, max) : undefined);

/**
 * The fields of save_draft, cleaned and merged over the post being edited.
 * Anything not given keeps its current value, so a title-only fix never
 * touches the body.
 */
export function cleanDraft(args: Record<string, unknown>, existing: Existing): { ok: true; draft: CleanDraft } | { ok: false; error: string } {
  const title = text(args.title, 120) ?? existing?.title ?? "";
  if (!title) return { ok: false, error: "A title is required for a new post." };
  const slug = existing?.slug ?? slugify(text(args.slug, 120) || title);
  if (!slug) return { ok: false, error: "Could not make a slug from that title." };
  const body = typeof args.body_markdown === "string" ? args.body_markdown.replace(/\r\n/g, "\n").trim().slice(0, 60000) : existing?.body_markdown ?? "";
  if (!body) return { ok: false, error: "body_markdown is required for a new post." };
  const category = text(args.category, 20) ?? existing?.category ?? "guide";
  if (!CATEGORY_KEYS.has(category)) return { ok: false, error: `category must be one of: ${[...CATEGORY_KEYS].join(", ")}` };
  const region = text(args.region, 8) ?? existing?.region ?? "both";
  if (!REGIONS.has(region)) return { ok: false, error: "region must be both, NZ or AU" };
  const tags = Array.isArray(args.tags)
    ? args.tags.filter((t): t is string => typeof t === "string").map((t) => t.trim().slice(0, 40)).filter(Boolean).slice(0, 8)
    : existing?.tags ?? [];
  const pick = (key: "excerpt" | "seo_title" | "seo_description" | "cover_emoji", max: number) => {
    const given = text(args[key], max);
    if (given === undefined) return existing?.[key] ?? null;
    return given || null;
  };
  return {
    ok: true,
    draft: {
      slug,
      title,
      excerpt: pick("excerpt", 300),
      body_markdown: body,
      category,
      region,
      tags,
      cover_emoji: pick("cover_emoji", 8),
      seo_title: pick("seo_title", 70),
      seo_description: pick("seo_description", 200),
    },
  };
}

/** A path on storyloop.space, or null. Only site paths are fetched or submitted. */
export function sitePath(value: unknown): string | null {
  if (typeof value !== "string") return null;
  let path = value.trim();
  if (path.startsWith(SITE)) path = path.slice(SITE.length) || "/";
  if (!path.startsWith("/") || path.startsWith("//") || path.length > 300 || /[\s\\]/.test(path)) return null;
  return path;
}

/**
 * A landing path safe to show: no query, and any segment that could be a
 * private link token (family, invite, join or share links) becomes ":id".
 */
export function publicPath(path: string): string {
  const bare = (path || "/").split(/[?#]/)[0] || "/";
  const segments = bare.split("/").map((segment) =>
    /^[0-9a-f]{8}-[0-9a-f]{4}-/i.test(segment) || (segment.length >= 12 && /\d/.test(segment) && /^[A-Za-z0-9_-]+$/.test(segment)) ? ":id" : segment
  );
  return segments.join("/") || "/";
}

const AI_HOSTS = ["chatgpt.com", "chat.openai.com", "perplexity.ai", "copilot.microsoft.com", "gemini.google.com", "claude.ai", "you.com", "phind.com", "meta.ai"];
const SEARCH_HOSTS = [/(^|\.)google\.[a-z.]+$/, /(^|\.)bing\.com$/, /(^|\.)duckduckgo\.com$/, /(^|\.)yahoo\.com$/, /(^|\.)ecosia\.org$/, /(^|\.)yandex\.[a-z]+$/, /^search\.brave\.com$/, /(^|\.)startpage\.com$/, /(^|\.)baidu\.com$/];
const SOCIAL_HOSTS = [/(^|\.)facebook\.com$/, /(^|\.)instagram\.com$/, /(^|\.)pinterest\.[a-z.]+$/, /(^|\.)linkedin\.com$/, /^t\.co$/, /(^|\.)x\.com$/, /(^|\.)reddit\.com$/, /(^|\.)youtube\.com$/, /(^|\.)tiktok\.com$/];

export type SourceClass = "search" | "ai" | "social" | "email" | "direct" | "other";

/** Where a visit came from, by referrer and campaign tag. No person is involved. */
export function sourceClass(referrerHost: string | null | undefined, utmSource?: string | null, utmMedium?: string | null): SourceClass {
  const host = (referrerHost ?? "").toLowerCase().replace(/^www\./, "");
  const utm = `${utmSource ?? ""} ${utmMedium ?? ""}`.toLowerCase();
  if (/\bemail\b|resend|newsletter/.test(utm) || host === "mail.google.com" || host.endsWith("mail.yahoo.com") || host === "outlook.live.com") return "email";
  if (AI_HOSTS.some((h) => host === h || host.endsWith(`.${h}`)) || /chatgpt|perplexity|copilot|gemini/.test(utm)) return "ai";
  if (SEARCH_HOSTS.some((re) => re.test(host))) return "search";
  if (SOCIAL_HOSTS.some((re) => re.test(host)) || /facebook|instagram|pinterest|linkedin/.test(utm)) return "social";
  if (!host) return "direct";
  return "other";
}

/** The facts of a page a search engine reads first. */
const ENTITIES: Record<string, string> = { "&amp;": "&", "&quot;": '"', "&#x27;": "'", "&#39;": "'", "&lt;": "<", "&gt;": ">", "&nbsp;": " " };
const decode = (text: string) => text.replace(/&(?:amp|quot|#x27|#39|lt|gt|nbsp);/g, (e) => ENTITIES[e] ?? e);

export function pageFacts(html: string) {
  const first = (re: RegExp) => decode((html.match(re)?.[1] ?? "").replace(/\s+/g, " ").trim());
  const attr = (tag: RegExp, name: string) => {
    const found = html.match(tag)?.[0] ?? "";
    return decode((found.match(new RegExp(`\\b${name}\\s*=\\s*["']([^"']*)["']`, "i"))?.[1] ?? "").trim());
  };
  const metaDescription = attr(/<meta[^>]+name=["']description["'][^>]*>/i, "content");
  const robots = attr(/<meta[^>]+name=["']robots["'][^>]*>/i, "content");
  const canonical = attr(/<link[^>]+rel=["']canonical["'][^>]*>/i, "href");
  const h1s = [...html.matchAll(/<h1[^>]*>([\s\S]*?)<\/h1>/gi)].map((m) => m[1].replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim()).filter(Boolean);
  const jsonLdTypes = [...html.matchAll(/<script[^>]+application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)].flatMap((m) =>
    [...m[1].matchAll(/"@type"\s*:\s*"([^"]+)"/g)].map((t) => t[1])
  );
  const visible = html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&[a-z#0-9]+;/gi, " ");
  const links = [...html.matchAll(/<a[^>]+href=["']([^"']+)["']/gi)].map((m) => m[1]);
  return {
    title: first(/<title[^>]*>([\s\S]*?)<\/title>/i),
    meta_description: metaDescription,
    meta_description_length: metaDescription.length,
    canonical,
    robots: robots || "(none: indexable)",
    h1_count: h1s.length,
    h1: h1s.slice(0, 3),
    json_ld_types: [...new Set(jsonLdTypes)].slice(0, 20),
    words: wordCount(visible),
    internal_links: links.filter((href) => href.startsWith("/") || href.startsWith(SITE)).length,
    external_links: links.filter((href) => /^https?:\/\//.test(href) && !href.startsWith(SITE)).length,
  };
}

/** What any Claude using this server is told before it writes a word. */
export const MARKETING_MCP_INSTRUCTIONS = [
  "StoryLoop (https://storyloop.space) helps early childhood educators in New Zealand and Australia write learning stories, and lets centres give their whole team the same tool.",
  "Write for the people who pay: educators who write learning stories every week, and centre owners, managers and head teachers who choose tools for a team. Not for people who only want free material.",
  "Never name or hint at another product, platform or AI chatbot. The server refuses any post that does.",
  "Never invent anything: no made-up numbers, quotes, reviews, customers, centres, studies or rules. Cite a law or regulation only with its exact wording in verified_facts.",
  "Prices are locked: free plan 3 stories a month; Educator NZ$21 (A$19) a month; Educator Pro NZ$33 (A$29); Centre Starter NZ$109 (A$99) for up to 10 educators; Centre Growth NZ$219 (A$199) for up to 25. For the centre free offer, link to https://storyloop.space/for-centres rather than stating dates.",
  "Never use a real child's or real centre's name. Examples are made up and say so.",
  "House style: New Zealand English, short plain sentences, no em or en dashes. Answer the reader's question in the first two sentences, then explain. Headings that match how people search. Link with full https://storyloop.space/... addresses.",
  "What gets a page quoted in AI answers: link the official source for any fact you state (Ministry of Education, ERO, ACECQA, the Te Whāriki or EYLF documents), checked live before you link it; date anything that can change (\"prices as at December 2026\"); and end with two or three questions the reader would ask next, each answered directly in two or three sentences, only where the page truly answers them.",
  "Work order: site_pages and list_posts first (no duplicate topics); search_traffic to see what brings visitors; save_draft; fix every problem it reports; publish_post (at most 3 a day). After changing a live page, request_indexing. Every change is kept; list_revisions and restore_revision undo one.",
].join("\n");

const READ = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false };
const WRITE = { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false };

export const MARKETING_TOOLS = [
  {
    name: "site_pages",
    title: "Every page in the sitemap",
    description: "List every URL in storyloop.space's sitemap with its last-modified date, so you know what already exists before writing.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    annotations: READ,
  },
  {
    name: "list_posts",
    title: "Blog posts",
    description: "List blog posts, live and draft: slug, title, words, category, region, dates, SEO title and description.",
    inputSchema: { type: "object", properties: { include_drafts: { type: "boolean", default: true } }, additionalProperties: false },
    annotations: READ,
  },
  {
    name: "get_post",
    title: "One blog post",
    description: "Read one blog post in full, including its Markdown.",
    inputSchema: { type: "object", properties: { slug: { type: "string" } }, required: ["slug"], additionalProperties: false },
    annotations: READ,
  },
  {
    name: "save_draft",
    title: "Save a draft, or edit a post",
    description:
      "Create a draft or change one. Give only the fields you want to change when editing. A new post is always a draft until publish_post. Editing a LIVE post changes the live page at once, so the edit must pass every publish gate (at most 10 live edits a day). Returns the problems that would stop publishing.",
    inputSchema: {
      type: "object",
      properties: {
        slug: { type: "string", description: "Existing slug to edit, or the slug for a new post (made from the title if left out)." },
        title: { type: "string" },
        body_markdown: { type: "string", description: "Markdown: ## and ### headings, paragraphs, - lists, 1. lists, > quotes, **bold**, *italic*, [text](https://...) links. No HTML." },
        excerpt: { type: "string", description: "One or two sentences for the blog list." },
        seo_title: { type: "string", description: "At most 60 characters." },
        seo_description: { type: "string", description: "70 to 160 characters: will this page answer what was searched?" },
        category: { type: "string", enum: [...CATEGORY_KEYS] },
        region: { type: "string", enum: ["both", "NZ", "AU"] },
        tags: { type: "array", items: { type: "string" }, maxItems: 8 },
        cover_emoji: { type: "string" },
        verified_facts: { type: "array", items: { type: "string" }, description: "Exact wording from official sources for any law or regulation the post cites." },
      },
      additionalProperties: false,
    },
    annotations: WRITE,
  },
  {
    name: "publish_post",
    title: "Publish a draft",
    description: "Make a draft live after it passes every gate (length, house style, locked prices, no other products, no unsupported citations). At most 3 a day. Tells Bing and the IndexNow engines at once.",
    inputSchema: {
      type: "object",
      properties: { slug: { type: "string" }, verified_facts: { type: "array", items: { type: "string" } } },
      required: ["slug"],
      additionalProperties: false,
    },
    annotations: WRITE,
  },
  {
    name: "unpublish_post",
    title: "Take a post down",
    description: "Make a live post a draft again. Nothing is deleted.",
    inputSchema: { type: "object", properties: { slug: { type: "string" } }, required: ["slug"], additionalProperties: false },
    annotations: WRITE,
  },
  {
    name: "list_revisions",
    title: "Earlier versions of a post",
    description: "List the kept versions of a post, newest first.",
    inputSchema: { type: "object", properties: { slug: { type: "string" } }, required: ["slug"], additionalProperties: false },
    annotations: READ,
  },
  {
    name: "restore_revision",
    title: "Undo a change",
    description: "Put a post back exactly as it was in a kept version (the current version is kept first).",
    inputSchema: { type: "object", properties: { revision_id: { type: "string" } }, required: ["revision_id"], additionalProperties: false },
    annotations: WRITE,
  },
  {
    name: "request_indexing",
    title: "Ask search engines to read pages again",
    description: "Send up to 100 storyloop.space pages to IndexNow (Bing, which feeds Copilot, and the engines that share it). Use after a page is new or changed. Google reads the sitemap.",
    inputSchema: {
      type: "object",
      properties: { paths: { type: "array", items: { type: "string" }, minItems: 1, maxItems: 100, description: "Paths like /blog/my-post or full https://storyloop.space/... URLs." } },
      required: ["paths"],
      additionalProperties: false,
    },
    annotations: { ...WRITE, idempotentHint: true, openWorldHint: true },
  },
  {
    name: "search_traffic",
    title: "Where visitors come from",
    description: "Arrivals on each page from search, AI answers, social, email and direct, over the last N days. Counts only, never a person. Scripted visits are removed; some bots may remain.",
    inputSchema: { type: "object", properties: { days: { type: "integer", minimum: 1, maximum: 90, default: 28 } }, additionalProperties: false },
    annotations: READ,
  },
  {
    name: "check_page",
    title: "Check a page like a search engine",
    description: "Fetch one storyloop.space page and report its title, meta description, canonical, robots, H1s, structured data types, words and links.",
    inputSchema: { type: "object", properties: { path: { type: "string" } }, required: ["path"], additionalProperties: false },
    annotations: READ,
  },
] as const;
