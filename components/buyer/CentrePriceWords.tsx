"use client";

import { useEffect, useState } from "react";
import { getPlanByKey, type CurrencyCode } from "@/lib/plans";
import { browserCurrency, priceLabel } from "@/lib/offer-wording";

/**
 * Centre Starter's flat price in the visitor's own currency: "NZ$109 a month
 * for up to 10 educators" in New Zealand, "A$99 ..." everywhere else, chosen
 * the way the pricing page, signup and checkout choose it (lib/offer-wording.ts
 * browserCurrency). From lib/plans.ts, so it is always what checkout charges.
 *
 * The page is built ahead of time, so the server renders the Australian price
 * (checkout's own fallback) and the browser swaps it after the page loads.
 *
 * `plan="centre_growth"` (15 Dec 2026) says the same for the larger plan:
 * "NZ$219 a month for up to 25 educators". Its own test id, so a page may show both.
 */
export default function CentrePriceWords({ plan: planKey = "centre_starter" }: { plan?: "centre_starter" | "centre_growth" }) {
  const plan = getPlanByKey(planKey);
  const [currency, setCurrency] = useState<CurrencyCode>("AUD");
  useEffect(() => setCurrency(browserCurrency()), []);
  return (
    <span data-testid={planKey === "centre_growth" ? "centre-growth-price-words" : "centre-price-words"} data-currency={currency}>
      {priceLabel(plan.price[currency], currency)} a month for up to {plan.seats} educators
    </span>
  );
}
