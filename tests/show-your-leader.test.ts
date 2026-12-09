import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import test from "node:test";
import { rivalNames } from "../lib/blog-topics";
import { HELD_ROUTE_SLUGS, isHeldPath, liveLinks } from "../lib/buyer-pages";
import { LEADER_SOURCES_ON } from "../lib/build-switches";
import { heldPageOn, HELD_PAGE_ON } from "../lib/held-pages";
import { centreOfferLine } from "../lib/offer-wording";
import { SEO_PAGES } from "../lib/seo-pages";
import { showLeaderMessage, SHOW_YOUR_LEADER_FAQS } from "../lib/show-your-leader";

// 8 Dec 2026 (P5): /show-your-leader, the two-minute case an educator forwards to her leader.

const DEC = new Date("2026-12-10T09:00:00+13:00");
const FEB = new Date("2027-02-10T09:00:00+13:00");

test("the message is in her voice, carries the centre offer in the repo's words, and follows the sample centre's switch", () => {
  for (const at of [DEC, FEB]) {
    const message = showLeaderMessage({ offerLine: centreOfferLine(at), sampleCentre: true });
    assert.ok(message.includes(`${centreOfferLine(at)}.`), "the offer line exactly");
    assert.match(message, /^\{greeting\} \[your leader's name\],/);
    assert.match(message, /I check every line/);
    assert.match(message, /children's own words stay exactly as I wrote them/);
    // P1 (10 Dec 2026): a leader sees where each line came from only when the educator ticks "Show my leader where
    // each line came from" as she sends (components/app/SendToLeader.tsx SOURCES_WORDS, off by default), so she offers it.
    assert.match(message, /and I can show you where each line came from in my note\./);
    assert.ok(!message.includes("you can see where each line came from"), "never as if every leader sees it");
    assert.match(message, /about two minutes/);
    for (const path of ["sample-centre", "data-sheet", "ai-policy", "for-centres"]) assert.ok(message.includes(`storyloop.space/${path}`), path);
  }
  assert.ok(!showLeaderMessage({ offerLine: centreOfferLine(DEC), sampleCentre: false }).includes("sample-centre"));
  assert.equal(centreOfferLine(DEC), "Free until 31 January, no card needed");
});

test("its words promise nothing new, name no other product and use no em dash", () => {
  const page = readFileSync("app/show-your-leader/page.tsx", "utf8");
  const words = [showLeaderMessage({ offerLine: centreOfferLine(DEC), sampleCentre: true }), JSON.stringify(SHOW_YOUR_LEADER_FAQS), page].join("\n");
  assert.deepEqual(rivalNames(words), []);
  assert.ok(!words.includes("—"));
  assert.ok(!/refund|money back|45 days|working days|set it up for|we set up|guarantee/i.test(words), "no new promise");
  // Prices only from lib/plans.ts.
  assert.doesNotMatch(page, /\$\d/);
  assert.match(page, /getPlanByKey\("centre_starter"\)/);
  // The copy-message component, and the in-app send described, not built.
  assert.match(page, /<ShowLeaderMessage \/>/);
  assert.match(readFileSync("components/buyer/ShowLeaderMessage.tsx", "utf8"), /<CopyMessage/);
  assert.match(page, /Send this story to your leader/);
});

test("held: 404, sitemap, llms.txt and every link follow its switch", () => {
  const on = HELD_PAGE_ON["show-your-leader"];
  assert.equal(on, true);
  assert.ok((HELD_ROUTE_SLUGS as readonly string[]).includes("show-your-leader"));
  assert.equal(isHeldPath("/show-your-leader"), !heldPageOn("show-your-leader"));
  assert.equal(liveLinks([{ href: "/show-your-leader" }]).length, on ? 1 : 0);
  assert.match(readFileSync("app/show-your-leader/page.tsx", "utf8"), /if \(!heldPageOn\("show-your-leader"\)\) notFound\(\);/);
  assert.match(readFileSync("app/sitemap.ts", "utf8"), /\.\.\.\(heldPageOn\("show-your-leader"\) \? \["show-your-leader"\] : \[\]\)/);
  assert.equal(readFileSync("public/llms.txt", "utf8").includes("https://storyloop.space/show-your-leader"), on);
  assert.match(readFileSync("app/for-educators/page.tsx", "utf8"), /\{heldPageOn\("show-your-leader"\) && \([\s\S]*href="\/show-your-leader"/);
  const educator = SEO_PAGES.pricing.sections.find((section) => section.title.startsWith("Educator:"));
  assert.deepEqual(educator?.links?.map((link) => link.href), ["/show-your-leader"]);
});

test("RRM-2: the 'see everything' answer says a centre leader sees her story count and when she writes", () => {
  const faq = SHOW_YOUR_LEADER_FAQS.find((item) => item.q === "Will my leader see everything I write?");
  // app/(app)/centre/page.tsx: each member's row shows "{n} stories in 30 days · last wrote ...".
  // RP2-1 (9 Dec 2026): never for everyone. A member with a ticked "add me" on a check claimed in her centre
  // (added by the tick, OR invited after it) shows "Joined from her check. Her activity shows if she turns on
  // sharing." (lib/centre-roster-privacy.ts tickJoinedIds), so the answer gives the most a leader sees.
  assert.equal(faq?.a, "No. You choose which story to send. On a centre plan, sharing is off until you turn it on. Apart from what you send or share, the most a leader sees is how many stories you write and when.");
});

test("RPS-1: /show-your-leader has its own share card, held with the page, and twitter words", () => {
  const card = readFileSync("app/show-your-leader/opengraph-image.tsx", "utf8");
  assert.match(card, /if \(!heldPageOn\("show-your-leader"\)\) notFound\(\);/);
  // P4 (10 Dec 2026): "leader, in" rendered with a wide gap after the comma; the card's words now draw with one space.
  assert.match(card, /title: "Show your leader how you write, in two minutes\."/);
  assert.ok(!card.includes("Show your leader, in two minutes."), "no title that renders the wide gap");
  assert.doesNotMatch(card, /\$\d|NZ\$|A\$/, "no price on the card");
  assert.match(readFileSync("app/show-your-leader/page.tsx", "utf8"), /twitter: \{\s*card: "summary_large_image",\s*title: "[^"]+",\s*description: "[^"]+",/);
});

/**
 * Every public copy source (P2, 10 Dec 2026): pages, their components and the lib copy they read, and llms.txt.
 * Left out: the signed-in app (app/(app), components/app), admin, API routes, emails and non-copy lib folders,
 * and lib/notifications.ts (shown only inside the app). Comment lines and comment blocks are dropped. Lower case.
 */
const NOT_PUBLIC = new Set(["app/(app)", "app/(admin)", "app/api", "components/app", "components/admin", "lib/ai", "lib/auth", "lib/email", "lib/supabase", "lib/analytics", "lib/notifications.ts"]);
function publicCopyFiles(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const path = `${dir}/${name}`;
    if (NOT_PUBLIC.has(path)) continue;
    if (statSync(path).isDirectory()) publicCopyFiles(path, out);
    else if (/\.tsx?$/.test(name)) out.push(path);
  }
  return out;
}
function copyLines(file: string): string[] {
  const lines: string[] = [];
  let inBlock = false;
  for (const line of readFileSync(file, "utf8").split("\n")) {
    const trimmed = line.trim();
    if (inBlock) { if (trimmed.includes("*/")) inBlock = false; continue; }
    if (/^(\{?\/\*)/.test(trimmed)) { if (!trimmed.includes("*/")) inBlock = true; continue; }
    if (/^(\*|\/\/)/.test(trimmed)) continue;
    lines.push(line.toLowerCase());
  }
  return lines;
}
const PUBLIC_COPY_FILES = [...publicCopyFiles("app"), ...publicCopyFiles("components"), ...publicCopyFiles("lib"), "public/llms.txt"];
/** A leader sees every educator's activity, said without the ceiling (lib/centre-roster-privacy.ts tickJoinedIds hides some). */
const EVERYONE_ACTIVITY_CLAIMS = [
  /\bsees? who\b/,
  /\bshows? (leadership|leaders?|you|the leader|management) who\b/,
  /\bshares? who is (writing|documenting)\b/,
  /\bwho on the team is writing\b/,
  /\bsees? that (an educator|you|they|she) (is|are) (documenting|writing)\b/,
  /\balways sees?\b/,
  /\bsees? activity\b/,
  /\bwho is documenting\b/,
  /your leader can see how many stories/,
  /invited educator|who invites you|educator you invite/,
];
/**
 * Known and left on purpose: the home page's pricing block, which this release may not touch (Leo, 9 Dec:
 * the home page must not change). Listed for Leo in FIX-PUBLIC-4-DONE.md. Nothing else may match.
 */
const KNOWN_OUT_OF_BOUNDS = [{ file: "components/landing/Pricing.tsx", words: "a centre plan shows leadership who is writing and when, never what they wrote, unless that" }];
/**
 * True for every reader of this one page, so production's words stay (9 Dec 2026, conductor). Only an invited
 * educator reaches /join: app/api/centres/invites/accept/route.ts inserts her with shares_stories false and
 * answers 409 for an existing member, and the leader who invited her does see her story count and last date
 * (if she had ticked "add me" on a check first, lib/centre-roster-privacy.ts maskOfferMembers hides them: the
 * leader then sees less than the sentence says, never more). The "joined" sentence is shown
 * to a signed-in educator, and nothing she sees after sign-up changes in this release. Exact phrases, this file
 * only: the same words anywhere else, or any other claim on /join, still fail the sweep.
 */
const JOIN_LIVE_SENTENCES = [
  // F4 (9 Dec 2026): "how many stories", as the leader sees a count (the deliberate rewording).
  "Your centre can see how many stories you write and when, and nothing more, unless you choose to share.",
  "Leadership sees that you are documenting, not what you documented, until you turn sharing on yourself.",
];
const KNOWN_TRUE_FOR_EVERY_READER = JOIN_LIVE_SENTENCES.map((words) => ({ file: "app/join/page.tsx", words: words.toLowerCase() }));

function everyoneActivityHits(files: readonly string[] = PUBLIC_COPY_FILES): string[] {
  const hits: string[] = [];
  for (const file of files) {
    // One string per file, every run of whitespace one space, so a sentence wrapped across JSX lines is still read whole.
    let text = copyLines(file).join(" ").replace(/\s+/g, " ");
    for (const known of [...KNOWN_OUT_OF_BOUNDS, ...KNOWN_TRUE_FOR_EVERY_READER]) if (known.file === file) text = text.split(known.words).join(" ");
    for (const claim of EVERYONE_ACTIVITY_CLAIMS) {
      const found = claim.exec(text);
      if (found) hits.push(`${file}: ...${text.slice(Math.max(0, found.index - 60), found.index + 60).trim()}... (${claim})`);
    }
  }
  return hits;
}

test("RP2-1: no public page says a leader always sees an educator's story count, nor that inviting her is enough", () => {
  // lib/centre-roster-privacy.ts tickJoinedIds hides the counts of any member with a ticked "add me" on a check
  // claimed in her centre until she turns sharing on: the one added by the tick AND the one the leader invited
  // after the tick could not add her (a copied link: lib/leader-offer-server.ts joinFromLeaderOffer). So every
  // sentence gives the most a leader sees; none says "invited" educators always show counts (9 Dec, tester).
  // P2 (10 Dec 2026): case-insensitive, and over every public copy source, not a list of seven.
  assert.ok(PUBLIC_COPY_FILES.length > 300, `${PUBLIC_COPY_FILES.length} public copy files`);
  for (const file of ["app/data-sheet/page.tsx", "app/join/page.tsx", "lib/seo-pages.ts", "lib/buyer-pages.ts", "lib/feature-catalogue.ts", "components/policy/PolicyGenerator.tsx", "app/sample-centre/page.tsx", "public/llms.txt"]) {
    assert.ok(PUBLIC_COPY_FILES.includes(file), file);
  }
  for (const file of ["app/(app)/centre/page.tsx", "components/app/TeamCard.tsx", "lib/notifications.ts"]) assert.ok(!PUBLIC_COPY_FILES.includes(file), `${file} is signed-in`);
  assert.deepEqual(everyoneActivityHits(), []);
  const files = ["lib/show-your-leader.ts", "lib/pgc-evidence.ts", "lib/seo-pages-2026-12.ts", "lib/seo-pages.ts", "lib/seo-deep-dives.ts", "components/centre/CentreProofLine.tsx", "app/sample-centre/page.tsx"];
  const text = files.flatMap(copyLines).join("\n");
  assert.ok(!text.includes("leadership always sees activity"), "the /for-centres deep dive");
  assert.ok(!text.includes("a leader sees who on the team is writing"), "/for-centres, what a leader gets");
  assert.equal(text.split("apart from what you send or share, the most a leader sees is how many stories you write and when.").length - 1, 2, "/show-your-leader and /professional-growth-cycle-evidence");
  const forCentres = JSON.stringify(SEO_PAGES["for-centres"]);
  for (const words of [
    "A leader reads a story when an educator shares it or sends it to be checked, and beyond that sees no more than who is writing and when each last wrote.",
    "Beyond what an educator sends or shares, the most a leader sees is whether they are writing and when they last wrote, never the words of a story they were not given.",
    "No. Beyond what an educator sends or shares, the most a leader sees is activity: how many stories they have written and when they last wrote.",
    "Beyond what an educator sends or shares, the most leadership sees is activity, counts and recency, which is what a director actually needs to support a team.",
  ]) assert.ok(forCentres.includes(words), words);
  assert.ok(JSON.stringify(SEO_PAGES["choosing-documentation-software"]).includes("the leader sees the stories her team chooses to share, and beyond those no more than how many stories each educator writes and when."));
});

test("P2: each rewritten sentence gives the most a leader sees, in its own voice", () => {
  const read = (file: string) => readFileSync(file, "utf8");
  assert.ok(read("app/data-sheet/page.tsx").includes(`"Apart from what an educator sends or shares, the most a centre leader sees is how many stories she writes and when."`));
  const seo = read("lib/seo-pages.ts");
  assert.ok(seo.includes("On StoryLoop centre plans, leadership reads only what an educator sends or shares, and sharing is off until she turns it on. Beyond that, the most leadership sees is how many stories she writes and when."));
  assert.ok(seo.includes("On StoryLoop, only what an educator sends to be checked or shares by turning sharing on, which she can turn off at any time. Beyond that, the most centre leadership sees is how many stories she writes and when."));
  const buyer = read("lib/buyer-pages.ts");
  assert.ok(buyer.includes("As a leader on a centre plan you read a story when an educator shares it or sends it to you to check. Beyond those, the most you see is how many stories each educator writes and when."));
  assert.ok(buyer.includes("On a centre plan you read any story an educator shares or sends you to check, and beyond those the most you see is how many stories each educator writes and when."));
  assert.match(read("components/policy/PolicyGenerator.tsx"), /On a centre plan a leader reads only what an\s+educator sends or shares\. Beyond that, the most she sees is how many stories each educator writes and when\./);
  assert.ok(read("lib/feature-catalogue.ts").includes("Invite your team and manage seats. Drafts stay private unless an educator shares them. Apart from what she sends or shares, the most you see is how many stories she writes and when."));
});

test("RP2-1 allowance: /join keeps production's two sentences, so a later rewording is deliberate", () => {
  // One string, every run of whitespace one space: the second sentence wraps across two JSX lines.
  const join = readFileSync("app/join/page.tsx", "utf8").replace(/\s+/g, " ");
  for (const words of JOIN_LIVE_SENTENCES) assert.ok(join.includes(words), words);
  assert.ok(!join.includes("the most your centre sees"), "the reworded joined-state line is gone");
  assert.ok(!join.includes("the most your leader sees"), "the reworded needs-account line is gone");
});

test("P1: /show-your-leader ties where each line came from to the tick she makes when she sends", () => {
  const page = readFileSync("app/show-your-leader/page.tsx", "utf8");
  const sends = readFileSync("components/app/SendToLeader.tsx", "utf8");
  assert.match(sends, /export const SOURCES_WORDS = "Show my leader where each line came from";/, "the tick's words, as the page names them");
  assert.match(sends, /const \[sources, setSources\] = useState\(false\);/, "off by default");
  // The tick exists only while LEADER_SOURCES_ON is on: switch it off and these sentences (and her message) must change too.
  assert.equal(LEADER_SOURCES_ON, true);
  assert.match(page, /Once you have seen\s+their page, you can tick <strong>Show my leader where each line came from<\/strong>, and they see the part of your note\s+behind each line\./);
  assert.ok(!/can see where each line came from, and answers/.test(page), "the unconditional claim is gone");
});
