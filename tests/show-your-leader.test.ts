import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { rivalNames } from "../lib/blog-topics";
import { HELD_ROUTE_SLUGS, isHeldPath, liveLinks } from "../lib/buyer-pages";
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
  assert.match(card, /title: "Show your leader, in two minutes\."/);
  assert.doesNotMatch(card, /\$\d|NZ\$|A\$/, "no price on the card");
  assert.match(readFileSync("app/show-your-leader/page.tsx", "utf8"), /twitter: \{\s*card: "summary_large_image",\s*title: "[^"]+",\s*description: "[^"]+",/);
});

test("RP2-1: no public page says a leader always sees an educator's story count, nor that inviting her is enough", () => {
  // lib/centre-roster-privacy.ts tickJoinedIds hides the counts of any member with a ticked "add me" on a check
  // claimed in her centre until she turns sharing on: the one added by the tick AND the one the leader invited
  // after the tick could not add her (a copied link: lib/leader-offer-server.ts joinFromLeaderOffer). So every
  // sentence gives the most a leader sees; none says "invited" educators always show counts (9 Dec, tester).
  const files = ["lib/show-your-leader.ts", "lib/pgc-evidence.ts", "lib/seo-pages-2026-12.ts", "lib/seo-pages.ts", "lib/seo-deep-dives.ts", "components/centre/CentreProofLine.tsx", "app/sample-centre/page.tsx"];
  const text = files.map((file) => readFileSync(file, "utf8").split("\n").filter((line) => !/^\s*(\*|\/\/|\{?\/\*)/.test(line)).join("\n")).join("\n");
  assert.ok(!text.includes("your leader can see how many stories"), "the educator pages");
  assert.ok(!text.includes("Leadership always sees activity"), "the /for-centres deep dive");
  assert.ok(!text.includes("A leader sees who on the team is writing"), "/for-centres, what a leader gets");
  for (const claim of ["who invites you", "invited educator", "educator you invite", "each educator you invite"]) assert.ok(!text.includes(claim), claim);
  assert.equal(text.split("Apart from what you send or share, the most a leader sees is how many stories you write and when.").length - 1, 2, "/show-your-leader and /professional-growth-cycle-evidence");
  const forCentres = JSON.stringify(SEO_PAGES["for-centres"]);
  for (const words of [
    "A leader reads a story when an educator shares it or sends it to be checked, and beyond that sees no more than who is writing and when each last wrote.",
    "Beyond what an educator sends or shares, the most a leader sees is whether they are writing and when they last wrote, never the words of a story they were not given.",
    "No. Beyond what an educator sends or shares, the most a leader sees is activity: how many stories they have written and when they last wrote.",
    "Beyond what an educator sends or shares, the most leadership sees is activity, counts and recency, which is what a director actually needs to support a team.",
  ]) assert.ok(forCentres.includes(words), words);
  assert.ok(JSON.stringify(SEO_PAGES["choosing-documentation-software"]).includes("the leader sees the stories her team chooses to share, and beyond those no more than how many stories each educator writes and when."));
});

test("P1: /show-your-leader ties where each line came from to the tick she makes when she sends", () => {
  const page = readFileSync("app/show-your-leader/page.tsx", "utf8");
  const sends = readFileSync("components/app/SendToLeader.tsx", "utf8");
  assert.match(sends, /export const SOURCES_WORDS = "Show my leader where each line came from";/, "the tick's words, as the page names them");
  assert.match(sends, /const \[sources, setSources\] = useState\(false\);/, "off by default");
  assert.match(page, /Once you have seen\s+their page, you can tick <strong>Show my leader where each line came from<\/strong>, and they see the part of your note\s+behind each line\./);
  assert.ok(!/can see where each line came from, and answers/.test(page), "the unconditional claim is gone");
});
