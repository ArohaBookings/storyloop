import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowDown, ArrowLeft, Sparkles } from "lucide-react";
import Navbar from "@/components/landing/Navbar";
import Footer from "@/components/landing/Footer";
import PageTracker from "@/components/analytics/PageTracker";
import GuideProof from "@/components/marketing/GuideProof";
import { getPublishedPost, listPublishedPosts, renderMarkdown, readingMinutes, plainSummary } from "@/lib/blog";
import AnswerList from "@/components/buyer/AnswerList";
import { answerBlocksFor, splitAfterFirstExample } from "@/lib/answer-blocks";
import { ORGANIZATION_REF } from "@/lib/site-identity";
import { ProductBlockFor } from "@/components/marketing/GuideProductBlock";
// The first answer on four near-win posts, set in code and winning over the row (lib/blog-lead.ts says why).
import { blogLead } from "@/lib/blog-lead";
import { ExamplesHubCrumb } from "@/components/marketing/ExamplesHubLinks";
import { EXAMPLES_HUB, examplesHubChild } from "@/lib/examples-hub";

export const revalidate = 300;

type Params = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { slug } = await params;
  const post = await getPublishedPost(slug);
  if (!post) return { title: "Not found" };

  // Absolute, so the layout's "%s | StoryLoop" template is not added a second
  // time, and the brand only when the whole title still fits Google's ~60 chars.
  const title = blogLead(post.slug)?.seoTitle || post.seo_title || (post.title.length > 48 ? post.title : `${post.title} | StoryLoop`);
  const description = plainSummary(post);
  const url = `https://storyloop.space/blog/${post.slug}`;

  return {
    title: { absolute: title },
    description,
    alternates: { canonical: url },
    openGraph: {
      title,
      description,
      url,
      type: "article",
      publishedTime: post.published_at ?? undefined,
      modifiedTime: post.updated_at,
    },
    twitter: { card: "summary_large_image", title, description },
  };
}

function formatDate(value: string | null) {
  if (!value) return "";
  return new Date(value).toLocaleDateString("en-NZ", { day: "numeric", month: "long", year: "numeric" });
}

export default async function BlogPostPage({ params }: Params) {
  const { slug } = await params;
  const post = await getPublishedPost(slug);
  if (!post) notFound();

  const others = (await listPublishedPosts(4)).filter((p) => p.slug !== post.slug).slice(0, 3);
  // Microsoft Copilot cited these posts 269 times from 1 to 24 Oct 2026 (202 of
  // them this site's learning story examples post), yet the 61 visits that
  // began on a post in the 60 days to 27 Oct reached signup 0 times: the post
  // ended in a button, with no product to see. So educators get what the guides
  // have: a real note and the real draft, then their own note, no signup. Posts
  // written for families (tagged "parent") keep the plain ending.
  const forFamilies = post.tags.some((tag) => /parent|famil/i.test(tag));
  const url = `https://storyloop.space/blog/${post.slug}`;
  // StoryLoop's plain answer for assistants (correction C17, 18 Nov 2026): on
  // the examples post, directly after its first worked example.
  const answers = answerBlocksFor(`/blog/${post.slug}`);
  const answerSplit = answers.length ? splitAfterFirstExample(post.body_markdown) : null;

  // Article schema so search engines and answer engines can attribute and cite
  // this correctly, which is what actually earns a mention in an AI answer.
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "BlogPosting",
    headline: post.title,
    description: plainSummary(post),
    datePublished: post.published_at,
    dateModified: post.updated_at,
    author: { "@type": "Organization", name: post.author_name, url: "https://storyloop.space" },
    publisher: ORGANIZATION_REF,
    mainEntityOfPage: { "@type": "WebPage", "@id": url },
    keywords: post.tags.join(", "),
    inLanguage: post.region === "AU" ? "en-AU" : "en-NZ",
  };

  // F11 (3 Dec 2026): an examples post sits under the /examples hub.
  const hubChild = examplesHubChild(`/blog/${post.slug}`);
  const breadcrumbJsonLd = hubChild
    ? {
        "@context": "https://schema.org",
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "StoryLoop", item: "https://storyloop.space" },
          { "@type": "ListItem", position: 2, name: EXAMPLES_HUB.label, item: `https://storyloop.space${EXAMPLES_HUB.href}` },
          { "@type": "ListItem", position: 3, name: post.title, item: url },
        ],
      }
    : null;

  return (
    <div className="min-h-screen overflow-x-hidden bg-paper">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      {breadcrumbJsonLd && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd) }} />}
      <PageTracker />
      <Navbar />
      <main>
        <article className="py-14 md:py-20">
          <div className="mx-auto w-full max-w-3xl px-4 sm:px-6">
            <Link href="/blog" className="inline-flex items-center gap-1.5 text-sm text-ink-500 hover:text-ink-900">
              <ArrowLeft className="h-3.5 w-3.5" /> All guides
            </Link>
            {hubChild && <ExamplesHubCrumb child={hubChild} className="mt-3" />}

            <div className="mt-6 mb-8">
              {post.cover_emoji && <p className="mb-3 text-4xl" aria-hidden="true">{post.cover_emoji}</p>}
              <h1 className="font-display text-3xl font-bold leading-tight text-ink-900 md:text-5xl">{blogLead(post.slug)?.h1 ?? post.title}</h1>
              {blogLead(post.slug) && (
                <p className="mt-4 text-lg leading-relaxed text-ink-800" data-testid="blog-lead">{blogLead(post.slug)!.lead}</p>
              )}
              {post.excerpt && <p className="mt-4 text-lg leading-relaxed text-ink-600">{post.excerpt}</p>}
              <p className="mt-4 text-xs text-ink-500">
                {formatDate(post.published_at)} · {readingMinutes(post.body_markdown)} min read · {post.author_name}
              </p>
              {!forFamilies && (
                <a
                  href="#try"
                  className="mt-5 inline-flex items-center gap-1.5 rounded-full bg-cream-100 px-4 py-2 text-sm font-semibold text-clay-800 hover:bg-cream-200"
                  data-track="blog_try_jump"
                >
                  Try it on your own note, no signup <ArrowDown className="h-3.5 w-3.5" />
                </a>
              )}
            </div>

            {answerSplit ? (
              // The post's own answer first: its opening and its first worked example, untouched.
              // Then StoryLoop's plain answer (lib/answer-blocks.ts), then the rest of the post.
              <>
                <div className="story-prose max-w-none text-ink-700" dangerouslySetInnerHTML={{ __html: renderMarkdown(answerSplit.before) }} />
                <AnswerList blocks={answers} heading="About StoryLoop" variant="inline" />
                <div className="story-prose max-w-none text-ink-700" dangerouslySetInnerHTML={{ __html: renderMarkdown(answerSplit.after) }} />
              </>
            ) : (
              <div
                className="story-prose max-w-none text-ink-700"
                dangerouslySetInnerHTML={{ __html: renderMarkdown(post.body_markdown) }}
              />
            )}

            {forFamilies && (
              <div className="mt-12 rounded-3xl border border-clay-200 bg-gradient-to-br from-cream-50 via-white to-sage-50 p-6 text-center md:p-8">
                <h2 className="font-display text-2xl font-bold text-ink-900">Stop starting from a blank page.</h2>
                <p className="mx-auto mt-2 max-w-lg text-sm text-ink-600">
                  Turn a rough note or a voice memo into an editable learning story draft with Te Whāriki or EYLF
                  links already mapped. You review and edit every word.
                </p>
                <Link href="/signup" className="btn-primary mt-5">
                  <Sparkles className="h-4 w-4" /> Try 3 stories free
                </Link>
                <p className="mt-2 text-xs text-ink-500">No credit card required.</p>
              </div>
            )}
          </div>
        </article>

        {/* A post with an answer block but no worked example to follow: the block follows the whole post. */}
        {!answerSplit && <AnswerList blocks={answers} heading="About StoryLoop" />}

        {/* The sentence assistants quote, just above the note box (25 Nov 2026, lib/guide-product.ts; nothing for other posts). */}
        {!forFamilies && <ProductBlockFor slug={`blog/${post.slug}`} className="" wrapperClassName="mx-auto w-full max-w-3xl px-4 pt-6 sm:px-6" />}
        {!forFamilies && <GuideProof framework={post.region === "AU" ? "AU" : "NZ"} demo="visitor" />}

        {others.length > 0 && (
          <div className="mx-auto w-full max-w-3xl px-4 py-14 sm:px-6">
            <p className="section-title mb-4">Keep reading</p>
            <div className="grid gap-4 sm:grid-cols-3">
              {others.map((other) => (
                <Link key={other.id} href={`/blog/${other.slug}`} className="card p-4 transition-all hover:border-clay-300">
                  <p className="mb-1 text-xl" aria-hidden="true">{other.cover_emoji ?? "📝"}</p>
                  <p className="font-display text-sm font-bold leading-snug text-ink-900">{other.title}</p>
                </Link>
              ))}
            </div>
          </div>
        )}
      </main>
      <Footer />
    </div>
  );
}
