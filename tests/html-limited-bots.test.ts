import assert from "node:assert/strict";
import test from "node:test";
import { HTML_LIMITED_BOT_UA_RE } from "next/dist/shared/lib/router/utils/html-bots";
import * as config from "../next.config";

// RPS-6 (9 Dec 2026): htmlLimitedBots replaces Next's default list, so it must be that list plus the AI crawlers.
const nextConfig = ((config as { default: unknown }).default as { default?: unknown }).default ?? (config as { default: unknown }).default;
const bots = (nextConfig as { htmlLimitedBots: RegExp }).htmlLimitedBots;

test("htmlLimitedBots is Next's own default list plus the AI crawlers, case-insensitive", () => {
  assert.ok(bots instanceof RegExp);
  assert.ok(bots.source.startsWith(`${HTML_LIMITED_BOT_UA_RE.source}|`), "the installed default comes first, whole");
  assert.equal(bots.flags, "i");
  for (const ua of ["GPTBot/1.2", "OAI-SearchBot/1.0", "ChatGPT-User/1.0", "ClaudeBot/1.0", "Claude-SearchBot/1.0", "PerplexityBot/1.0", "bingbot/2.0", "facebookexternalhit/1.1", "LinkedInBot/1.0", "WhatsApp/2.23"]) {
    assert.ok(bots.test(ua), ua);
  }
  for (const ua of [
    "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)",
    "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1",
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
  ]) {
    assert.ok(!bots.test(ua), `a browser, or Googlebot (it runs JavaScript), streams as before: ${ua.slice(0, 40)}`);
  }
});
