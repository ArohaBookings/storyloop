import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import PrivacyPage, { metadata as privacyMetadata } from "../app/app/privacy/page";
import TermsPage, { metadata as termsMetadata } from "../app/app/terms/page";
import { adsTagAllowedOn } from "../lib/analytics/ad-free-pages";
import words from "../lib/app/legal-words.json";

(globalThis as unknown as { React: typeof React }).React = React;

/**
 * The terms and the privacy policy of the iPhone app, at an address anybody can open (Apple asks for one). The words are
 * the app's own, not the website's: what is on the page is what the app says, whole and in order (30 Dec 2026).
 */
const text = (page: () => React.ReactElement) => renderToStaticMarkup(page()).replace(/<[^>]+>/g, " ").replace(/&#x27;/g, "'").replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/\s+/g, " ").trim();
const PAGES: Array<["terms" | "privacy", () => React.ReactElement, typeof privacyMetadata]> = [["terms", TermsPage, termsMetadata], ["privacy", PrivacyPage, privacyMetadata]];

test("the page says what the app says, whole and in order", () => {
  for (const [name, page] of PAGES) {
    const shown = text(page);
    let from = 0;
    assert.ok(words[name].parts.length > 9, name);
    for (const said of [words[name].title, words[name].dated, ...words[name].parts.flatMap((part) => [part.title, part.text])]) {
      const at = shown.indexOf(said.replace(/\s+/g, " ").trim(), from);
      assert.ok(at >= from, `${name}: "${said.slice(0, 60)}" is missing or out of order`);
      from = at + 1;
    }
  }
});

test("StoryLoop is the only name behind the app", () => {
  for (const [name, page] of PAGES) {
    assert.doesNotMatch(text(page), /Aria Care/i, name);
    assert.match(text(page), /StoryLoop/, name);
  }
});

test("no menu, no footer, no link, no price, and nothing that counts the visit", () => {
  for (const [name, page] of PAGES) {
    const markup = renderToStaticMarkup(page());
    assert.doesNotMatch(markup, /<(a|nav|header|footer|script)[\s>]/, name);
    assert.doesNotMatch(markup, /NZ\$|A\$|\/billing|\/pricing|\/signup/, name);
    assert.doesNotMatch(readFileSync(`app/app/${name}/page.tsx`, "utf8") + readFileSync("components/legal/AppWords.tsx", "utf8"), /PageTracker|Navbar|Footer/, name);
    assert.equal(markup.match(/<h1/g)?.length, 1, name);
  }
});

test("they say what is true of paying Apple, of what is sent to an AI and of deleting an account", () => {
  assert.match(text(TermsPage), /Payment is taken from your Apple Account.*renews by itself every month.*at least 24 hours before/);
  const privacy = text(PrivacyPage);
  assert.match(privacy, /your note is sent to OpenAI or Anthropic in the United States/);
  assert.match(privacy, /Me, then Settings, then Delete my account/);
  assert.match(privacy, /a random number this app makes for your device/);
  for (const page of [text(TermsPage), privacy]) assert.doesNotMatch(page, /[—–]/);
});

test("they are kept out of search, where the website's own pages belong, and carry no advertising tag", () => {
  for (const [name, , metadata] of PAGES) {
    assert.deepEqual(metadata.robots, { index: false, follow: false });
    assert.equal(adsTagAllowedOn(`/app/${name}`), false);
  }
  assert.match(readFileSync("components/consent/CookieBanner.tsx", "utf8"), /NOT_ASKED_PREFIXES = \[[^\]]*"\/app\/terms", "\/app\/privacy"/);
});
