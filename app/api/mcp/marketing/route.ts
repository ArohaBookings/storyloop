import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import sitemap from "@/app/sitemap";
import { createAdminSupabase } from "@/lib/supabase/admin";
import { consumeRateLimit } from "@/lib/rate-limit";
import { submitToIndexNow } from "@/lib/indexnow";
import {
  INDEXING_CALLS_PER_DAY,
  LIVE_EDITS_PER_DAY,
  MARKETING_MCP_ENV,
  MARKETING_MCP_INSTRUCTIONS,
  MARKETING_TOOLS,
  PUBLISH_PER_DAY,
  SITE,
  bearerToken,
  cleanDraft,
  pageFacts,
  passwordMatches,
  publicPath,
  publishProblems,
  sitePath,
  sourceClass,
  wordCount,
  type SourceClass,
} from "@/lib/marketing-mcp";

/**
 * The marketing MCP (16 Dec 2026): blog posts, indexing and search facts for
 * any Claude Code given the password. lib/marketing-mcp.ts holds the rules and
 * says why it is separate from the admin MCP. Streamable HTTP, JSON replies,
 * no server-sent stream.
 */
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const PROTOCOLS = ["2025-11-25", "2025-06-18", "2025-03-26"];
const POST_FIELDS = "id, slug, title, excerpt, body_markdown, category, tags, region, author_name, cover_emoji, seo_title, seo_description, published, published_at, updated_at, created_at";
const DAY = 24 * 60 * 60;

type Rpc = { jsonrpc?: string; id?: string | number | null; method?: string; params?: Record<string, unknown> };
type Post = {
  id: string; slug: string; title: string; excerpt: string | null; body_markdown: string; category: string; tags: string[];
  region: string; author_name: string | null; cover_emoji: string | null; seo_title: string | null; seo_description: string | null;
  published: boolean; published_at: string | null; updated_at: string | null; created_at: string | null;
};

const reply = (id: Rpc["id"], result: unknown) => NextResponse.json({ jsonrpc: "2.0", id: id ?? null, result });
const rpcError = (id: Rpc["id"], code: number, message: string, status = 200) =>
  NextResponse.json({ jsonrpc: "2.0", id: id ?? null, error: { code, message } }, { status });

const ok = (value: Record<string, unknown>) => ({ content: [{ type: "text", text: JSON.stringify(value, null, 2) }], structuredContent: value, isError: false });
const refuse = (message: string, extra: Record<string, unknown> = {}) => {
  const value = { refused: message, ...extra };
  return { content: [{ type: "text", text: JSON.stringify(value, null, 2) }], structuredContent: value, isError: true };
};

function clientKey(request: NextRequest) {
  return (request.headers.get("x-forwarded-for") ?? "").split(",")[0].trim() || request.headers.get("x-real-ip") || "unknown";
}

function stringList(value: unknown, maxItems: number, maxLength: number) {
  return Array.isArray(value) ? value.filter((v): v is string => typeof v === "string").map((v) => v.slice(0, maxLength)).slice(0, maxItems) : [];
}

async function cap(scope: string, limit: number) {
  return consumeRateLimit({ scope: `mcp_marketing_${scope}`, key: "all", limit, windowSeconds: DAY });
}

function refreshBlog(slug: string) {
  for (const path of ["/blog", `/blog/${slug}`, "/sitemap.xml"]) {
    try { revalidatePath(path); } catch { /* outside a request scope in tests */ }
  }
}

async function loadPost(slug: string): Promise<Post | null> {
  const { data, error } = await createAdminSupabase().from("blog_posts").select(POST_FIELDS).eq("slug", slug).maybeSingle();
  if (error) throw new Error(error.message);
  return (data as Post | null) ?? null;
}

/** Keeps the row as it is now, before anything changes it. Throws if it cannot, so nothing changes unkept. */
async function keep(post: Post, reason: string) {
  const { error } = await createAdminSupabase().from("blog_post_revisions").insert({ post_id: post.id, slug: post.slug, reason, snapshot: post });
  if (error) throw new Error(`Could not keep the current version, so nothing was changed: ${error.message}`);
}

async function callTool(name: string, args: Record<string, unknown>) {
  const admin = createAdminSupabase();

  if (name === "site_pages") {
    const entries = await sitemap();
    return ok({ count: entries.length, pages: entries.map((e) => ({ url: e.url, last_modified: e.lastModified ?? null })) });
  }

  if (name === "list_posts") {
    let query = admin.from("blog_posts").select(POST_FIELDS).order("updated_at", { ascending: false }).limit(300);
    if (args.include_drafts === false) query = query.eq("published", true);
    const { data, error } = await query;
    if (error) throw new Error(error.message);
    const posts = ((data ?? []) as Post[]).map((p) => ({
      slug: p.slug, title: p.title, status: p.published ? "live" : "draft", url: p.published ? `${SITE}/blog/${p.slug}` : null,
      words: wordCount(p.body_markdown ?? ""), category: p.category, region: p.region, tags: p.tags,
      seo_title: p.seo_title, seo_description: p.seo_description, published_at: p.published_at, updated_at: p.updated_at,
    }));
    return ok({ count: posts.length, live: posts.filter((p) => p.status === "live").length, posts });
  }

  if (name === "get_post") {
    const post = await loadPost(String(args.slug ?? ""));
    if (!post) return refuse("No post with that slug.");
    return ok({ ...post, status: post.published ? "live" : "draft", words: wordCount(post.body_markdown), problems: publishProblems(post) });
  }

  if (name === "save_draft") {
    const requested = typeof args.slug === "string" ? args.slug.trim() : "";
    const existing = requested ? await loadPost(requested) : null;
    const cleaned = cleanDraft(args, existing);
    if (!cleaned.ok) return refuse(cleaned.error);
    const draft = cleaned.draft;
    const facts = stringList(args.verified_facts, 20, 1200);
    const problems = publishProblems(draft, facts);

    if (existing?.published) {
      if (problems.length) return refuse("This post is live, so an edit must pass every gate first. Nothing was changed.", { problems });
      if (!(await cap("live_edit", LIVE_EDITS_PER_DAY))) return refuse(`At most ${LIVE_EDITS_PER_DAY} live edits a day. Try again tomorrow.`);
      await keep(existing, "edit_live");
      const { error } = await admin.from("blog_posts").update({ ...draft, updated_at: new Date().toISOString() }).eq("id", existing.id);
      if (error) throw new Error(error.message);
      refreshBlog(draft.slug);
      const indexnow = await submitToIndexNow([`/blog/${draft.slug}`]);
      console.info("[mcp-marketing] live edit", draft.slug);
      return ok({ slug: draft.slug, status: "live", url: `${SITE}/blog/${draft.slug}`, words: wordCount(draft.body_markdown), indexnow, kept_previous_version: true });
    }

    if (existing) {
      await keep(existing, "edit_draft");
      const { error } = await admin.from("blog_posts").update({ ...draft, updated_at: new Date().toISOString() }).eq("id", existing.id);
      if (error) throw new Error(error.message);
    } else {
      if (!(await cap("new_draft", 20))) return refuse("At most 20 new drafts a day.");
      const { error } = await admin.from("blog_posts").insert({ ...draft, published: false, author_name: "The StoryLoop team" });
      if (error?.code === "23505") return refuse(`The slug "${draft.slug}" is taken. Pass a different slug, or edit that post.`);
      if (error) throw new Error(error.message);
    }
    console.info("[mcp-marketing] draft saved", draft.slug);
    return ok({
      slug: draft.slug, status: "draft", words: wordCount(draft.body_markdown), problems,
      next: problems.length ? "Fix every problem with save_draft, then publish_post." : "Ready: call publish_post with this slug.",
    });
  }

  if (name === "publish_post") {
    const post = await loadPost(String(args.slug ?? ""));
    if (!post) return refuse("No post with that slug. Save it with save_draft first.");
    if (post.published) return ok({ slug: post.slug, status: "live", url: `${SITE}/blog/${post.slug}`, note: "Already live." });
    const problems = publishProblems(post, stringList(args.verified_facts, 20, 1200));
    if (problems.length) return refuse("Not published: fix these with save_draft first.", { problems });
    if (!(await cap("publish", PUBLISH_PER_DAY))) return refuse(`At most ${PUBLISH_PER_DAY} posts go live a day. Publish this one tomorrow.`);
    await keep(post, "publish");
    const now = new Date().toISOString();
    const { error } = await admin.from("blog_posts").update({ published: true, published_at: post.published_at ?? now, updated_at: now }).eq("id", post.id);
    if (error) throw new Error(error.message);
    refreshBlog(post.slug);
    const indexnow = await submitToIndexNow([`/blog/${post.slug}`, "/blog"]);
    console.info("[mcp-marketing] published", post.slug);
    return ok({ slug: post.slug, status: "live", url: `${SITE}/blog/${post.slug}`, indexnow, google: "Google reads the sitemap; ask Leo's daily indexing run to request this URL in Search Console." });
  }

  if (name === "unpublish_post") {
    const post = await loadPost(String(args.slug ?? ""));
    if (!post) return refuse("No post with that slug.");
    if (!post.published) return ok({ slug: post.slug, status: "draft", note: "Already a draft." });
    await keep(post, "unpublish");
    const { error } = await admin.from("blog_posts").update({ published: false, updated_at: new Date().toISOString() }).eq("id", post.id);
    if (error) throw new Error(error.message);
    refreshBlog(post.slug);
    const indexnow = await submitToIndexNow([`/blog/${post.slug}`]);
    console.info("[mcp-marketing] unpublished", post.slug);
    return ok({ slug: post.slug, status: "draft", indexnow });
  }

  if (name === "list_revisions") {
    const { data, error } = await admin.from("blog_post_revisions").select("id, reason, created_at, snapshot").eq("slug", String(args.slug ?? "")).order("created_at", { ascending: false }).limit(50);
    if (error) throw new Error(error.message);
    const revisions = (data ?? []).map((r) => {
      const s = r.snapshot as Partial<Post>;
      return { revision_id: r.id, kept_at: r.created_at, reason: r.reason, title: s.title ?? null, status_then: s.published ? "live" : "draft", words_then: wordCount(s.body_markdown ?? "") };
    });
    return ok({ count: revisions.length, revisions });
  }

  if (name === "restore_revision") {
    const id = String(args.revision_id ?? "");
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) return refuse("revision_id must be an id from list_revisions.");
    const { data: revision, error } = await admin.from("blog_post_revisions").select("post_id, slug, snapshot").eq("id", id).maybeSingle();
    if (error) throw new Error(error.message);
    if (!revision) return refuse("No kept version with that id.");
    const s = revision.snapshot as Post;
    const fields = {
      slug: s.slug, title: s.title, excerpt: s.excerpt, body_markdown: s.body_markdown, category: s.category, tags: s.tags ?? [], region: s.region,
      cover_emoji: s.cover_emoji, seo_title: s.seo_title, seo_description: s.seo_description, published: Boolean(s.published), published_at: s.published_at,
    };
    const { data: current, error: currentError } = await admin.from("blog_posts").select(POST_FIELDS).eq("id", revision.post_id).maybeSingle();
    if (currentError) throw new Error(currentError.message);
    if ((current as Post | null)?.published || fields.published) {
      if (!(await cap("live_edit", LIVE_EDITS_PER_DAY))) return refuse(`At most ${LIVE_EDITS_PER_DAY} live edits a day. Try again tomorrow.`);
    }
    if (current) {
      await keep(current as Post, "before_restore");
      const { error: updateError } = await admin.from("blog_posts").update({ ...fields, updated_at: new Date().toISOString() }).eq("id", revision.post_id);
      if (updateError) throw new Error(updateError.message);
    } else {
      const { error: insertError } = await admin.from("blog_posts").insert({ ...fields, published: false, author_name: "The StoryLoop team" });
      if (insertError) throw new Error(insertError.message);
    }
    refreshBlog(fields.slug);
    if ((current as Post | null)?.slug && (current as Post).slug !== fields.slug) refreshBlog((current as Post).slug);
    const indexnow = await submitToIndexNow([`/blog/${fields.slug}`]);
    console.info("[mcp-marketing] restored", fields.slug, id);
    return ok({ slug: fields.slug, status: current ? (fields.published ? "live" : "draft") : "draft", restored_from: id, indexnow });
  }

  if (name === "request_indexing") {
    const given = stringList(args.paths, 100, 300);
    const paths = [...new Set(given.map(sitePath).filter((p): p is string => Boolean(p)))];
    const rejected = given.filter((p) => !sitePath(p));
    if (!paths.length) return refuse("No storyloop.space paths given.", { rejected });
    if (!(await cap("indexing", INDEXING_CALLS_PER_DAY))) return refuse(`At most ${INDEXING_CALLS_PER_DAY} indexing requests a day.`);
    const indexnow = await submitToIndexNow(paths);
    return ok({ sent: paths, rejected, indexnow, google: "Google has no general indexing API: it reads the sitemap, and Search Console requests are made by the daily indexing run." });
  }

  if (name === "search_traffic") {
    const days = Math.max(1, Math.min(90, Number.isInteger(args.days) ? Number(args.days) : 28));
    const since = new Date(Date.now() - days * DAY * 1000).toISOString();
    const firstView = new Map<string, { path: string; source: SourceClass }>();
    for (let page = 0; page < 40; page++) {
      const { data, error } = await admin
        .from("page_events")
        .select("session_id, path, referrer_host, utm_source, utm_medium, metadata, created_at")
        .eq("event_type", "page_view")
        .gte("created_at", since)
        .order("created_at", { ascending: true })
        .range(page * 1000, page * 1000 + 999);
      if (error) throw new Error(error.message);
      for (const row of data ?? []) {
        if (!row.session_id || firstView.has(row.session_id)) continue;
        if ((row.metadata as Record<string, unknown> | null)?.auto === true) continue;
        firstView.set(row.session_id, { path: publicPath(row.path ?? "/"), source: sourceClass(row.referrer_host, row.utm_source, row.utm_medium) });
      }
      if (!data || data.length < 1000) break;
    }
    const bySource: Record<SourceClass, number> = { search: 0, ai: 0, social: 0, email: 0, direct: 0, other: 0 };
    const byPage = new Map<string, Record<SourceClass | "total", number>>();
    for (const { path, source } of firstView.values()) {
      bySource[source] += 1;
      const row = byPage.get(path) ?? { total: 0, search: 0, ai: 0, social: 0, email: 0, direct: 0, other: 0 };
      row.total += 1;
      row[source] += 1;
      byPage.set(path, row);
    }
    const pages = [...byPage.entries()].sort((a, b) => b[1].total - a[1].total).slice(0, 60).map(([path, counts]) => ({ path, ...counts }));
    return ok({ days, arrivals: firstView.size, by_source: bySource, landing_pages: pages, note: "Arrivals = the first page of each browser session. Scripted visits removed; some bots remain. Counts only." });
  }

  if (name === "check_page") {
    const path = sitePath(args.path);
    if (!path) return refuse("Give a storyloop.space path such as /for-centres.");
    const url = new URL(path, SITE);
    if (url.host !== "storyloop.space") return refuse("Only storyloop.space pages.");
    const response = await fetch(url, { redirect: "manual", signal: AbortSignal.timeout(10_000), headers: { "User-Agent": "StoryLoop-marketing-check/1.0" } });
    const location = response.headers.get("location");
    if (response.status >= 300 && response.status < 400) return ok({ url: url.toString(), status: response.status, redirects_to: location });
    const html = (await response.text()).slice(0, 2_000_000);
    return ok({ url: url.toString(), status: response.status, x_robots_tag: response.headers.get("x-robots-tag"), ...pageFacts(html) });
  }

  return refuse("Unknown tool.");
}

export async function POST(request: NextRequest) {
  if (!(await consumeRateLimit({ scope: "mcp_marketing_requests", key: clientKey(request), limit: 600, windowSeconds: 3600 }))) {
    return rpcError(null, -32000, "Too many requests", 429);
  }
  if (!passwordMatches(bearerToken(request.headers.get("authorization")), process.env[MARKETING_MCP_ENV])) {
    return new NextResponse(JSON.stringify({ jsonrpc: "2.0", id: null, error: { code: -32000, message: "Unauthorized" } }), {
      status: 401,
      headers: { "Content-Type": "application/json", "WWW-Authenticate": 'Bearer realm="StoryLoop marketing"' },
    });
  }

  const body = (await request.json().catch(() => null)) as Rpc | null;
  if (!body || Array.isArray(body) || body.jsonrpc !== "2.0" || typeof body.method !== "string") return rpcError(body?.id, -32600, "Invalid Request", 400);
  if (body.method.startsWith("notifications/")) return new NextResponse(null, { status: 202 });

  if (body.method === "initialize") {
    const asked = typeof body.params?.protocolVersion === "string" ? body.params.protocolVersion : "";
    return reply(body.id, {
      protocolVersion: PROTOCOLS.includes(asked) ? asked : PROTOCOLS[0],
      capabilities: { tools: { listChanged: false } },
      serverInfo: { name: "storyloop-marketing", title: "StoryLoop marketing", version: "1.0.0" },
      instructions: MARKETING_MCP_INSTRUCTIONS,
    });
  }
  if (body.method === "ping") return reply(body.id, {});
  if (body.method === "tools/list") return reply(body.id, { tools: MARKETING_TOOLS });
  if (body.method === "tools/call") {
    const name = typeof body.params?.name === "string" ? body.params.name : "";
    const args = body.params?.arguments && typeof body.params.arguments === "object" && !Array.isArray(body.params.arguments)
      ? (body.params.arguments as Record<string, unknown>)
      : {};
    try {
      return reply(body.id, await callTool(name, args));
    } catch (error) {
      console.error("[mcp-marketing] tool failed", name, error);
      return reply(body.id, refuse(error instanceof Error ? error.message : "Tool failed"));
    }
  }
  return rpcError(body.id, -32601, "Method not found");
}

export async function GET() {
  return NextResponse.json({ error: "StoryLoop marketing MCP: authenticated Streamable HTTP POST only." }, { status: 405, headers: { Allow: "POST" } });
}
