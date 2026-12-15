import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { getPlanByKey } from "../lib/plans";

/**
 * 15 Dec 2026: a centre manager reading /for-centres saw "for up to 10
 * educators" beside the button and could not tell what a larger team pays.
 * The larger plan now sits on the next line, from lib/plans.ts like the first.
 */

test("both centre plans carry the seats the price line prints", () => {
  assert.equal(getPlanByKey("centre_starter").seats, 10);
  assert.equal(getPlanByKey("centre_growth").seats, 25);
  for (const key of ["centre_starter", "centre_growth"] as const) {
    const plan = getPlanByKey(key);
    assert.ok(plan.price.NZD > 0 && plan.price.AUD > 0, key);
  }
  assert.ok(getPlanByKey("centre_growth").price.NZD > getPlanByKey("centre_starter").price.NZD);
});

test("the centre page states the larger plan straight after the first, and each has its own test id", () => {
  const page = readFileSync("app/[slug]/page.tsx", "utf8");
  assert.match(page, /data-testid="guide-centre-price">\s*<CentrePriceWords \/>, unlimited children\.\s*<\/span>[\s\S]{0,260}data-testid="guide-centre-price-growth">\s*A bigger team: <CentrePriceWords plan="centre_growth" \/>\.\s*<\/span>/);
  const words = readFileSync("components/buyer/CentrePriceWords.tsx", "utf8");
  assert.match(words, /getPlanByKey\(planKey\)/, "the price comes from lib/plans.ts, never typed in");
  assert.match(words, /"centre-growth-price-words" : "centre-price-words"/);
  assert.match(words, /a month for up to \{plan\.seats\} educators/);
});
