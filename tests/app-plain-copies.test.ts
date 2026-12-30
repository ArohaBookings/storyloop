import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { AppRouterContext } from "next/dist/shared/lib/app-router-context.shared-runtime";
import { PathnameContext, SearchParamsContext } from "next/dist/shared/lib/hooks-client-context.shared-runtime";
import PrivacyCopy, { metadata as privacyMetadata } from "../app/app/privacy/page";
import TermsCopy, { metadata as termsMetadata } from "../app/app/terms/page";
import Privacy from "../app/privacy/page";
import Terms from "../app/terms/page";
import { adsTagAllowedOn } from "../lib/analytics/ad-free-pages";

(globalThis as unknown as { React: typeof React }).React = React;

/**
 * The terms and the privacy policy as the iPhone app opens them (29 Dec 2026): the website's own words, whole, with
 * no menu, no footer and no way on to a page that sells.
 */
const router = { push() {}, replace() {}, refresh() {}, back() {}, forward() {}, prefetch() {} } as never;
const html = (page: React.ReactElement) =>
  renderToStaticMarkup(React.createElement(AppRouterContext.Provider, { value: router }, React.createElement(PathnameContext.Provider, { value: "/terms" }, React.createElement(SearchParamsContext.Provider, { value: new URLSearchParams() as never }, page))));
const words = (markup: string) => markup.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
const PAGES: Array<[string, () => React.ReactElement, () => React.ReactElement]> = [["terms", TermsCopy, Terms], ["privacy", PrivacyCopy, Privacy]];

test("every word of the website's page is there, in order, and the app's own part comes after", () => {
  for (const [name, copy, page] of PAGES) {
    const main = /<main[\s\S]*<\/main>/.exec(html(page()))![0];
    const theirs = words(main).replace("← Back to home ", "");
    assert.ok(theirs.length > 2_000, name);
    const ours = words(html(copy()));
    assert.ok(ours.startsWith(theirs), `${name}: the website's words come first and whole`);
    assert.match(ours.slice(theirs.length), /^ ?The iPhone app/, name);
  }
});

test("no menu, no footer, no link, no price, and nothing that counts the visit", () => {
  for (const [name, copy] of PAGES) {
    const markup = html(copy());
    assert.doesNotMatch(markup, /<(a|nav|header|footer)[\s>]/, name);
    assert.doesNotMatch(markup, /NZ\$|A\$|\/billing|\/pricing|\/signup/, name);
    assert.doesNotMatch(readFileSync(`app/app/${name}/page.tsx`, "utf8"), /PageTracker|Navbar|Footer/, name);
  }
});

test("the app's own part says what is true of paying Apple and of deleting an account", () => {
  const terms = words(html(TermsCopy()));
  assert.match(terms, /Apple takes the payment.*renews every month until you stop it in Settings on your iPhone/);
  assert.match(terms, /does not stop a plan you pay Apple for/);
  const privacy = words(html(PrivacyCopy()));
  assert.match(privacy, /never see your card/);
  assert.match(privacy, /deleted straight away/);
  for (const text of [terms.slice(terms.lastIndexOf("The iPhone app")), privacy.slice(privacy.lastIndexOf("The iPhone app"))]) assert.doesNotMatch(text, /[—–]/);
});

test("they are kept out of search, where the website's own page belongs, and carry no advertising tag", () => {
  for (const [metadata, page] of [[termsMetadata, "/terms"], [privacyMetadata, "/privacy"]] as const) {
    assert.deepEqual(metadata.robots, { index: false, follow: false });
    assert.deepEqual(metadata.alternates, { canonical: page });
    assert.equal(adsTagAllowedOn(`/app${page}`), false);
  }
  assert.match(readFileSync("components/consent/CookieBanner.tsx", "utf8"), /NOT_ASKED_PREFIXES = \[[^\]]*"\/app\/terms", "\/app\/privacy"/);
});
