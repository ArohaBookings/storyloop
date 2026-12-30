import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import * as switches from "../lib/build-switches";
import { joinFromLeaderOffer } from "../lib/leader-offer-server";
import SendToLeader from "../components/app/SendToLeader";
import SourceLines from "../components/app/SourceLines";
import GuideProductBlock from "../components/marketing/GuideProductBlock";
import StatementGuideHero from "../components/marketing/StatementGuideHero";
import type { SeoPage } from "../lib/seo-pages";

(globalThis as unknown as { React: typeof React }).React = React; // the components use the classic JSX runtime

// The builds' switches (lib/build-switches.ts) and the groundwork stubs: the
// behaviour switches (five from 25 Nov, five from the 3 Dec build's
// groundwork G0) and one per held page (HELD_PAGE_ON), every one of them in
// lib/build-switches.ts. The rule: with EVERY switch in that file false, the
// site behaves exactly as the live commit 776e537.

test("the behaviour switches exist, are plain booleans, and are set as ruled", () => {
  assert.deepEqual(switches.BUILD_SWITCHES, {
    STATEMENTS_PAY_TODAY: true,
    LEADER_EMAIL_ON: true,
    CLASS_SET_ON: true,
    CENTRE_START_NO_CHECKOUT: true,
    // A4 passed its gate on 25 Nov (tests/source-lines-accuracy.test.ts), so it is on.
    LEADER_SOURCES_ON: true,
    // 3 Dec 2026 (storyloop-ops/build-2026-12-01/plan/BUILD-PLAN.md "Order of work").
    WELCOME_OPENS_ON: true,
    LEADER_PUSH_ON: true,
    WORDS_KEPT_ON: true,
    SEASON_PUSH_ON: true,
    TEAM_MONTH_ON: false,
    // 30 Dec 2026: read only by the iPhone app's routes; the website's own parts come with January.
    ONE_FREE_STATEMENT_ON: true,
    CHILD_THREAD_ON: true,
    EDUCATOR_THANKS_ON: true,
    TEAM_KIT_ON: true,
    WRITING_DAY_ON: false,
    LEADER_MONDAY_ON: false,
  });
  const source = readFileSync("lib/build-switches.ts", "utf8");
  for (const name of Object.keys(switches.BUILD_SWITCHES)) {
    assert.match(source, new RegExp(`export const ${name} = (true|false);`), `${name} is a one-line switch`);
  }
});

test("every switch of this build is in one file, and turning every true there to false turns every switch off (MERGE2 2g)", () => {
  const source = readFileSync("lib/build-switches.ts", "utf8");
  // The release, as the conductor ruled on 25 Nov after Leo's approval at 17:50.
  assert.deepEqual(switches.HELD_PAGE_ON, {
    "educational-leader-checklist": true,
    "documentation-workload-early-childhood": true,
    "exceeding-nqs-documentation": false,
    "ask-your-centre": true,
    "eylf-planning-cycle": true,
    "assessment-and-rating-evidence": true,
    "qip-childcare": false,
    // 3 Dec 2026: /trust waits for Leo to read the documents; the other three are on.
    "trust": false,
    "sample-centre": true,
    "ero-internal-evaluation": true,
    "choosing-documentation-software": true,
    // 8 Dec 2026 (the 10 Dec release, P5): the page an educator sends her leader, on.
    "show-your-leader": true,
    // 9 Dec 2026 (BUILD-PLAN-2 A1): Professional Growth Cycle evidence, on.
    "professional-growth-cycle-evidence": true,
  });
  const names = Object.keys(switches.EVERY_SWITCH);
  assert.equal(names.length, Object.keys(switches.BUILD_SWITCHES).length + Object.keys(switches.HELD_PAGE_ON).length);
  // Each switch is one line ending in true or false, so the switches-off check is one edit of this file.
  const lines = source.split("\n").filter((line) => /(=|:) (true|false)[;,]$/.test(line.trim()) && !line.trim().startsWith("*") && !line.trim().startsWith("//"));
  assert.equal(lines.length, names.length, "every switch line, and only switch lines, end in true or false");
  for (const name of Object.keys(switches.BUILD_SWITCHES)) assert.match(source, new RegExp(`export const ${name} = (true|false);`));
  for (const slug of Object.keys(switches.HELD_PAGE_ON)) assert.match(source, new RegExp(`  "${slug}": (true|false),`));
  const off = source.replace(/(=|:) true([;,])$/gm, "$1 false$2");
  assert.ok(!/(=|:) true[;,]$/m.test(off), "nothing left on after the one edit");
  // The held pages' own file only re-exports: no second place to forget.
  const held = readFileSync("lib/held-pages.ts", "utf8");
  assert.ok(!/(true|false),\s*$/m.test(held.replace(/\/\*[\s\S]*?\*\//g, "")), "lib/held-pages.ts holds no switch values");
  assert.match(held, /import \{ HELD_PAGE_ON \} from "@\/lib\/build-switches";/);
  // The older switches that are off on the live site stay off: this build never turns them on.
  assert.match(readFileSync("lib/buyer-pages.ts", "utf8"), /export const HELD_BUYER_PAGES_ON = false;/);
  assert.match(readFileSync("lib/family-tell-centre.ts", "utf8"), /export const TELL_CENTRE_ON = false;/);
  assert.match(readFileSync("lib/auth/signup-link.ts", "utf8"), /export const SIGNUP_EMAIL_LINK_ON = false;/);
});

// Every file that reads a switch, and the test that proves what it does with
// that switch false. A reader missing from this list fails the build. This
// file is frozen after the 3 Dec groundwork (G0), so the files the lanes are
// expected to make read the new switches are listed ahead, each with the test
// its lane must write for the switch off (an entry whose file does not read a
// switch costs nothing). A file reading two switches lists both tests.
// Held pages read heldPageOn() from lib/held-pages.ts and need no entry.
const SWITCH_READERS: Record<string, string | string[]> = {
  // The iPhone app's routes (30 Dec 2026).
  ...(JSON.parse(readFileSync("tests/switch-readers/app-stories.json", "utf8")) as Record<string, string[]>),
  // Lane A (leader path). Off: no cover, the offer under the story from the start, the site's own bar.
  [path.join("components", "marketing", "LeaderCheckPage.tsx")]: "tests/leader-check-page.test.ts",
  [path.join("app", "check", "page.tsx")]: "tests/leader-check-page.test.ts",
  [path.join("components", "app", "SendToLeader.tsx")]: "tests/leader-switches-off.test.ts",
  [path.join("components", "marketing", "TransitionDemo.tsx")]: "tests/leader-switches-off.test.ts",
  [path.join("app", "(app)", "statement", "page.tsx")]: "tests/leader-switches-off.test.ts",
  [path.join("app", "api", "leader-sets", "route.ts")]: "tests/leader-switches-off.test.ts",
  [path.join("app", "api", "leader-email", "route.ts")]: "tests/leader-switches-off.test.ts",
  [path.join("lib", "email", "leader-check.ts")]: "tests/leader-switches-off.test.ts",
  // Lane B (statements pay today). Off: no rewrite, the old wall, checkout keeps the free week.
  [path.join("lib", "statement-gate-server.ts")]: "tests/statements-pay-today-off.test.ts",
  [path.join("components", "app", "AppLimitWall.tsx")]: "tests/statements-pay-today-off.test.ts",
  [path.join("app", "api", "stripe", "start-today", "route.ts")]: "tests/statements-pay-today-off.test.ts",
  [path.join("app", "api", "stripe", "checkout", "route.ts")]: "tests/checkout-terms-statement.test.ts",
  // Lane B (centre start with no payment page). Off: today's checkout page, nobody joined by the route.
  [path.join("app", "api", "centres", "start-free", "route.ts")]: "tests/centre-start.test.ts",
  [path.join("app", "api", "centres", "route.ts")]: "tests/centre-start.test.ts",
  [path.join("lib", "centre-start-client.ts")]: "tests/centre-start.test.ts",
  [path.join("app", "(auth)", "signup", "SignupForm.tsx")]: "tests/centre-start.test.ts",
  // A4 (where each line came from). Off: the story and the note exactly as before, nothing stored, no tick.
  [path.join("components", "app", "SourceLines.tsx")]: "tests/source-lines-off.test.ts",
  [path.join("lib", "story-check.ts")]: "tests/source-lines-off.test.ts",
  [path.join("lib", "leader-sets.ts")]: "tests/source-lines-off.test.ts",
  [path.join("lib", "leader-sets-server.ts")]: "tests/source-lines-off.test.ts",
  [path.join("app", "api", "stories", "[id]", "check", "route.ts")]: "tests/source-lines-off.test.ts",
  // The held pages (MERGE2 2g, 2h). Off: 404, out of the sitemap, the live words on a re-aimed URL.
  [path.join("lib", "held-pages.ts")]: "tests/release-switches.test.ts",
  // 3 Dec 2026, lane B. F2c WELCOME_OPENS_ON. Off: the welcome email exactly as before, no pixel, no tracked links.
  [path.join("lib", "email", "send.ts")]: "tests/email-tracking.test.ts",
  [path.join("lib", "email", "tracking.ts")]: "tests/email-tracking.test.ts",
  [path.join("app", "api", "email", "o", "route.ts")]: "tests/email-tracking.test.ts",
  [path.join("app", "privacy", "page.tsx")]: "tests/email-tracking.test.ts",
  // F5 LEADER_PUSH_ON. Off: the card only after a copy, no Billing line. F6 WORDS_KEPT_ON. Off: no chip.
  [path.join("app", "(app)", "generate", "page.tsx")]: ["tests/leader-card.test.ts", "tests/check-my-story.test.ts"],
  [path.join("components", "app", "LeaderCard.tsx")]: "tests/leader-card.test.ts",
  [path.join("lib", "leader-card.ts")]: "tests/leader-card.test.ts",
  [path.join("app", "api", "leader-card", "route.ts")]: "tests/leader-card.test.ts",
  [path.join("app", "(app)", "billing", "page.tsx")]: "tests/leader-card.test.ts",
  [path.join("components", "app", "WordsKept.tsx")]: "tests/check-my-story.test.ts",
  [path.join("components", "app", "StoryHistoryItem.tsx")]: "tests/check-my-story.test.ts",
  [path.join("lib", "check-my-story.ts")]: "tests/check-my-story.test.ts",
  // F7 SEASON_PUSH_ON. Off: no dashboard card, no next-child link, /year as before.
  [path.join("lib", "season.ts")]: "tests/season.test.ts",
  [path.join("app", "(app)", "dashboard", "page.tsx")]: "tests/season.test.ts",
  [path.join("app", "(app)", "year", "page.tsx")]: "tests/season.test.ts",
  [path.join("app", "(app)", "children", "[id]", "transition", "page.tsx")]: "tests/season.test.ts",
  [path.join("components", "app", "ChildStatementDrafter.tsx")]: "tests/season.test.ts",
  [path.join("components", "app", "SeasonCard.tsx")]: "tests/season.test.ts",
  [path.join("lib", "year-board.ts")]: "tests/year-board.test.ts",
  // F10 TEAM_MONTH_ON (not in the 3 Dec release). Off: /team as before.
  [path.join("app", "(app)", "team", "page.tsx")]: "tests/centre-team.test.ts",
  [path.join("lib", "centre-team.ts")]: "tests/centre-team.test.ts",
};

/** The 3 Dec 2026 behaviour switches: a reader's off test must name the one it reads. */
const DEC3_SWITCHES = ["WELCOME_OPENS_ON", "LEADER_PUSH_ON", "WORDS_KEPT_ON", "SEASON_PUSH_ON", "TEAM_MONTH_ON"];

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((entry) => {
    const full = path.join(dir, entry);
    if (statSync(full).isDirectory()) return entry === "node_modules" ? [] : sourceFiles(full);
    return /\.(ts|tsx)$/.test(entry) ? [full] : [];
  });
}

test("every file that reads a switch has a test for the switch off", () => {
  const readers = ["app", "components", "lib"]
    .flatMap(sourceFiles)
    .filter((file) => file !== path.join("lib", "build-switches.ts"))
    .filter((file) => /from "@\/lib\/build-switches"|from "\.\.?\/.*build-switches"/.test(readFileSync(file, "utf8")));
  for (const file of readers) {
    const proof = SWITCH_READERS[file];
    assert.ok(proof, `${file} reads a build switch: add it to SWITCH_READERS with the test that proves the switch off`);
    for (const proofFile of [proof].flat()) assert.ok(existsSync(proofFile), `${proofFile} (the off test for ${file}) exists`);
    // 3 Dec 2026 (G0 review): an off test that already exists for another reason is not proof.
    // Every 3 Dec switch the file imports must be named in one of its off tests.
    const imported = readFileSync(file, "utf8").match(/import\s*\{([^}]*)\}\s*from\s*"(?:@\/lib\/|\.\.?\/.*)build-switches"/)?.[1] ?? "";
    const names = imported.split(",").map((name) => name.trim().replace(/^type\s+/, "").split(/\s+as\s+/)[0]).filter(Boolean);
    const proofText = [proof].flat().map((proofFile) => readFileSync(proofFile, "utf8")).join("\n");
    for (const name of names.filter((name) => DEC3_SWITCHES.includes(name))) assert.ok(proofText.includes(name), `${file} reads ${name}: its off test (${[proof].flat().join(", ")}) must name ${name}`);
  }
});

test("the stubs change nothing a person sees", async () => {
  // SendToLeader is built now (lane A): an empty set still renders nothing.
  assert.equal(renderToStaticMarkup(React.createElement(SendToLeader, { kind: "set", pieces: [] })), "");
  // SourceLines is built now (A4): a story with no observation shows its words and no marks. Off: tests/source-lines-off.test.ts.
  const lines = renderToStaticMarkup(React.createElement(SourceLines, { note: "n", text: "Mia & the tower", kind: "story" }));
  assert.match(lines, /Mia &amp; the tower/);
  assert.doesNotMatch(lines, /source-chip|source-not-in-note/);
  assert.equal(renderToStaticMarkup(React.createElement(GuideProductBlock, { page: { slug: "x" } as SeoPage })), "");
  assert.deepEqual(await joinFromLeaderOffer("a", "b"), { joined: false });
  // start-free is built now (lane B): tests/centre-start.test.ts.
});

test("the guide slot renders the official links as the page did", () => {
  const officialLinks = { heading: "The official form", links: [{ label: "The form", url: "https://example.org/form", note: "Opens in a new tab." }] };
  const html = renderToStaticMarkup(
    React.createElement(StatementGuideHero, {
      slug: "x",
      drafter: null,
      example: null,
      officialLinks,
      tryLink: { href: "#transition-try", label: "Draft yours" },
      hasExample: true,
    }, React.createElement("i", { id: "between" })),
  );
  assert.ok(html.indexOf('id="between"') < html.indexOf('id="official-links"'), "the plan chooser slot stays above the official links");
  assert.match(html, /data-testid="official-links"/);
  assert.match(html, /href="https:\/\/example.org\/form" target="_blank" rel="noopener noreferrer" data-track="guide_official_link"/);
  assert.match(html, /data-track="guide_official_try" href="#transition-try">Draft yours</);
  assert.match(html, /data-track="guide_official_example" href="#transition-example">Or see a finished example first</);
  const bare = renderToStaticMarkup(React.createElement(StatementGuideHero, { slug: "x", drafter: null, example: null, tryLink: null, hasExample: false }));
  assert.equal(bare, "");
});
