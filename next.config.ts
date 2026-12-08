import type { NextConfig } from "next";
import { HTML_LIMITED_BOT_UA_RE } from "next/dist/shared/lib/router/utils/html-bots";
import { STATEMENTS_PAY_TODAY } from "./lib/build-switches";

// AI crawlers and fetchers that read HTML without running JavaScript (RPS-6, 9 Dec 2026). On a page
// rendered per request (/sample-centre), Next streams the title, description, robots and canonical
// into the body for any agent not on its HTML-limited list, so these got no title in the head.
// Setting htmlLimitedBots REPLACES Next's default list, so the value is that default (read from the
// installed Next, so an upgrade keeps its own list) plus these. Googlebot runs JavaScript and stays off.
export const AI_HTML_LIMITED_BOTS = [
  "GPTBot", "ChatGPT-User", "OAI-SearchBot",
  "ClaudeBot", "Claude-User", "Claude-SearchBot",
  "PerplexityBot", "Perplexity-User",
  "meta-externalagent", "meta-externalfetcher", "meta-webindexer",
];

const nextConfig: NextConfig = {
  images: {
    remotePatterns: [
      { protocol: "https", hostname: "**.supabase.co" },
    ],
  },
  reactStrictMode: true,
  htmlLimitedBots: new RegExp(`${HTML_LIMITED_BOT_UA_RE.source}|${AI_HTML_LIMITED_BOTS.join("|")}`, "i"),
  poweredByHeader: false,
  // Links in the 29 Sep 2026 Facebook posts lost the space after them, so the
  // next word became part of the address and the page was a 404 (found 19 Oct
  // 2026). These five are redirected here, cleanly; any other address that is
  // a real page plus stray text is caught in app/[slug] (lib/mangled-paths.ts).
  async redirects() {
    return [
      { source: "/examplesIf", destination: "/examples", permanent: true },
      { source: "/ai-tools-for-learning-storiesFull", destination: "/learning-story-generator", permanent: true },
      { source: "/learning-story-templateStoryLoop", destination: "/learning-story-template", permanent: true },
      { source: "/observation-methods-early-childhoodThere:rest(.*)", destination: "/observation-methods-early-childhood", permanent: true },
      { source: "/ero-early-childhood-regulation-2026Disclosure", destination: "/ero-early-childhood-regulation-2026", permanent: true },
      // Retired 27 Oct 2026. StoryLoop's pages sell StoryLoop: no guides to other
      // AI tools, no comparisons, no "works alongside" a rival. Anyone arriving
      // from an old link or search result lands on what StoryLoop does instead.
      { source: "/chatgpt-for-learning-stories", destination: "/learning-story-generator", permanent: true },
      { source: "/copilot-for-learning-stories", destination: "/learning-story-generator", permanent: true },
      { source: "/gemini-for-learning-stories", destination: "/learning-story-generator", permanent: true },
      { source: "/ai-prompts-for-learning-stories", destination: "/learning-story-generator", permanent: true },
      { source: "/ai-tools-for-learning-stories", destination: "/learning-story-generator", permanent: true },
      { source: "/works-alongside", destination: "/for-educators", permanent: true },
      { source: "/storypark-alternative", destination: "/for-centres", permanent: true },
      { source: "/storypark-educa-export-packs", destination: "/features", permanent: true },
    ];
  },
  // Statements past the free allowance need the first payment (25 Nov 2026,
  // lib/statement-gate.ts). The two statement routes are protected files, so
  // they are not edited: both go through a gate that hands the untouched
  // request to the protected handler. beforeFiles runs after middleware, so the
  // session refresh is unchanged. Switch off: no rewrite at all.
  async rewrites() {
    if (!STATEMENTS_PAY_TODAY) return { beforeFiles: [], afterFiles: [], fallback: [] };
    return {
      beforeFiles: [
        { source: "/api/statement-from-notes", destination: "/api/statement-gate" },
        { source: "/api/children/:id/statement", destination: "/api/statement-gate/child/:id" },
      ],
      afterFiles: [],
      fallback: [],
    };
  },
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), geolocation=(), payment=(self), microphone=(self)" },
          { key: "Content-Security-Policy", value: "frame-ancestors 'none'; base-uri 'self'; form-action 'self' https://checkout.stripe.com" },
          { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
        ],
      },
    ];
  },
};

export default nextConfig;
