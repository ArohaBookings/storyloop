import { NextRequest, NextResponse } from "next/server";
import Stripe from "stripe";
import { checkoutNow, createStripe } from "@/lib/stripe-client";
import { createClient } from "@/lib/supabase/server";
import { getOrCreateProfile } from "@/lib/supabase/profiles";
import { getPlanByKey, normalizePlanKey, type CurrencyCode, type PlanKey } from "@/lib/plans";
import { referredCheckoutTrialDays, getOrCreateReferralCoupon } from "@/lib/referrals";
import { ensureActivationCoupon } from "@/lib/activation-offer";
import { checkoutDiscountParams } from "@/lib/checkout-discount";
import { resolveVerifiedPriceId } from "@/lib/stripe-prices";
import { centreTrialEnd, checkoutTerms, foundingCouponId, foundingSpotsLeft, isCentrePlan, isCouponRefusal } from "@/lib/centre-offer";
import { CHECKOUT_BRANDING, CHECKOUT_PRESENTATION, checkoutAuthorisationMessage, checkoutTermsMessage, isBrandingRefusal } from "@/lib/stripe-branding";
import { OFFER_REASON_COPY, PRO_MONTH_OFFER_ID, PRO_MONTH_PLAN, PRO_MONTH_TRIAL_DAYS, WINBACK_OFFER_ID, ensureWinbackCoupon, proMonthEligibility, winbackEligibility } from "@/lib/offers";
import { createAdminSupabase } from "@/lib/supabase/admin";
import { recordServerEvent } from "@/lib/analytics/server";
import { checkoutReturnPath } from "@/lib/app-wall";
import { paidReturnSuccessUrl } from "@/lib/paid-return";
import { CENTRE_START_NO_CHECKOUT, STATEMENTS_PAY_TODAY } from "@/lib/build-switches";
import { ensureCustomer } from "@/lib/stripe-customer";
import { statementWallPaysToday } from "@/lib/wall-offer";
import { hasLiveStripeSubscription } from "@/lib/admin-guards";
import { isLiveStatus } from "@/lib/centre-start";
import { STATEMENT_WALL_KEY } from "@/lib/start-today";
import { appStoreRefusalFor } from "@/lib/app-store-plan-server";

function getStripe() {
  return createStripe();
}

function normaliseCurrency(value: unknown): CurrencyCode {
  return value === "NZD" ? "NZD" : "AUD";
}

async function buildLineItem(stripe: Stripe, plan: PlanKey, currency: CurrencyCode): Promise<Stripe.Checkout.SessionCreateParams.LineItem> {
  const planDetails = getPlanByKey(plan);
  // Only a price that is verified to charge exactly the advertised amount is
  // used. Otherwise the price is built inline from the plan definition.
  const priceId = await resolveVerifiedPriceId(stripe, plan, currency, planDetails.price[currency] * 100, {
    live: (process.env.STRIPE_SECRET_KEY ?? "").startsWith("sk_live"),
  });
  if (priceId) return { price: priceId, quantity: 1 };

  return {
    quantity: 1,
    price_data: {
      currency: currency.toLowerCase(),
      unit_amount: planDetails.price[currency] * 100,
      recurring: { interval: "month" },
      product_data: {
        name: `StoryLoop ${planDetails.name}`,
        description: planDetails.description,
        metadata: { plan },
      },
    },
  };
}

export async function POST(request: NextRequest) {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const stripe = getStripe();
    const origin = request.nextUrl.origin;
    // The real clock (a test-only override exists against the local payments mock, see lib/stripe-client.ts).
    const now = checkoutNow(request.headers.get("x-storyloop-test-now"));

    const body = await request.json();
    const { currency, activationOffer } = body;
    const offer = body.offer === "pro_month" ? "pro_month" : body.offer === "winback" ? "winback" : null;
    const browserSession = typeof body.sessionId === "string" ? body.sessionId.slice(0, 60) : null;
    // A wall's one tap (lib/app-wall.ts): back to the same page, never anywhere
    // else. Only a path on the short list is used; the plan is still granted by
    // the webhook alone.
    const returnPath = checkoutReturnPath(body.returnTo);
    const fromWall = body.wall === "story" || body.wall === "statement" ? body.wall : null;
    const selectedCurrency = normaliseCurrency(currency);
    // The free-month offer is always Educator Pro, whatever the page sent.
    const selectedPlan = offer === "pro_month" ? PRO_MONTH_PLAN : normalizePlanKey(body.plan);
    if (selectedPlan === "free") {
      return NextResponse.json({ error: "Choose a paid plan before starting checkout" }, { status: 400 });
    }

    const profile = await getOrCreateProfile(user);
    const admin = createAdminSupabase();

    // Somebody who pays in the iPhone app never pays here as well (29 Dec 2026). Asked before a
    // customer or a page is made; when it cannot be answered, nothing is sold.
    const appStore = await appStoreRefusalFor(admin, user.id);
    if (appStore) return NextResponse.json({ error: appStore, reason: "already_subscribed" }, { status: 409 });

    // The offer is only honoured for the account it was granted to, once, and
    // before it expires. Everything else gets the normal terms or a clear no.
    let offerGrantId: string | null = null;
    if (offer === "pro_month") {
      const [{ data: grant }, { data: memberships }] = await Promise.all([
        admin.from("offer_grants").select("id, expires_at, redeemed_at").eq("user_id", user.id).eq("offer_id", PRO_MONTH_OFFER_ID).maybeSingle(),
        admin.from("centre_members").select("centre_id").eq("user_id", user.id).eq("status", "active").limit(1),
      ]);
      const eligibility = proMonthEligibility({ profile, grant, isCentreMember: Boolean(memberships?.length) });
      if (!eligibility.eligible) {
        return NextResponse.json({ error: OFFER_REASON_COPY[eligibility.reason], reason: eligibility.reason }, { status: 409 });
      }
      offerGrantId = grant?.id ?? null;
    }
    // Welcome back (lib/offers.ts): half price for two months, only for the
    // account the email went to, before it expires, once, and never on a centre plan.
    let winbackCoupon: string | undefined;
    if (offer === "winback") {
      if (isCentrePlan(selectedPlan)) {
        return NextResponse.json({ error: "The welcome-back offer is for Educator and Educator Pro.", reason: "centre_plan" }, { status: 409 });
      }
      const { data: grant } = await admin.from("offer_grants").select("id, expires_at, redeemed_at").eq("user_id", user.id).eq("offer_id", WINBACK_OFFER_ID).maybeSingle();
      const eligibility = winbackEligibility({ profile, grant });
      if (!eligibility.eligible) {
        return NextResponse.json({ error: OFFER_REASON_COPY[eligibility.reason], reason: eligibility.reason }, { status: 409 });
      }
      try {
        winbackCoupon = await ensureWinbackCoupon(stripe.coupons as never);
      } catch (error) {
        // Never charge full price to someone promised half: stop and say so.
        console.error("Welcome-back coupon unavailable:", error);
        return NextResponse.json({ error: "The welcome-back discount could not be applied just now. Nothing was charged. Try again in a minute.", reason: "coupon_unavailable" }, { status: 503 });
      }
      offerGrantId = grant?.id ?? null;
    }

    const customerId = await ensureCustomer({ stripe, supabase, user, profile });

    // Someone who signed up through a referral link gets their first month
    // free (Oct 2026; it was 10%). It goes ahead of the early-educator offer,
    // because Stripe accepts only one coupon per checkout and the referral is
    // also what earns the referrer their month. Only on an educator plan (centres already get a
    // free month) and only on their first StoryLoop subscription ever, so
    // cancelling and checking out again cannot collect it twice.
    let referralCoupon: string | undefined;
    if (!offer && !isCentrePlan(selectedPlan)) {
      // The admin client: row security lets only the referrer read a referral,
      // so the referred person's own client never finds it and the discount
      // silently never applied.
      const { data: referralRow } = await admin
        .from("referrals")
        .select("id")
        .eq("referred_user_id", user.id)
        .maybeSingle();
      let firstSubscription = true;
      if (referralRow && profile?.stripe_customer_id) {
        try {
          const previous = await stripe.subscriptions.list({ customer: customerId, status: "all", limit: 1 });
          firstSubscription = previous.data.length === 0;
        } catch {
          // Unknown history: no free month rather than a second one.
          firstSubscription = false;
        }
      }
      if (referralRow && firstSubscription) {
        try {
          const coupon = await getOrCreateReferralCoupon(stripe);
          referralCoupon = coupon.id;
        } catch (error) {
          // A missing discount must never block someone from subscribing.
          console.error("Referral coupon unavailable:", error);
        }
      }
    }

    // The early-educator offer (lib/activation-offer.ts): half price for the
    // first two months of Educator or Educator Pro, for a free account. Like
    // welcome back, it stops rather than charging full price to someone an
    // email promised half.
    let activationCoupon: string | undefined;
    if (!offer && !referralCoupon && activationOffer === true && profile.plan === "free" && !isCentrePlan(selectedPlan)) {
      try {
        activationCoupon = await ensureActivationCoupon(stripe.coupons as never);
      } catch (error) {
        console.error("Early-educator coupon unavailable:", error);
        return NextResponse.json({ error: "The early-educator discount could not be applied just now. Nothing was charged. Try again in a minute.", reason: "coupon_unavailable" }, { status: 503 });
      }
    }

    // Centres: a free trial with no card needed (until the end of 31 January
    // 2027 for a centre that starts in 2026, otherwise 30 days), and a founding
    // spot (50% off the first three paid months) while any of the ten remain. A centre that has
    // had a centre subscription before is not a new centre. See
    // lib/centre-offer.ts for the reasoning behind each number.
    let hadCentreBefore = false;
    let liveCentre = false;
    if (isCentrePlan(selectedPlan) && profile?.stripe_customer_id) {
      try {
        const previous = await stripe.subscriptions.list({ customer: customerId, status: "all", limit: 20 });
        hadCentreBefore = previous.data.some((sub) => isCentrePlan(sub.metadata?.plan));
        liveCentre = previous.data.some((sub) => isCentrePlan(sub.metadata?.plan) && isLiveStatus(sub.status));
      } catch {
        hadCentreBefore = false;
      }
    }
    // A centre started with no payment page (start-free) whose answer was lost must not be sent
    // through checkout into a second centre subscription (R1-9).
    if (CENTRE_START_NO_CHECKOUT && liveCentre && !offer) {
      return NextResponse.json({ error: "Your centre is already started. See Billing.", reason: "already_started" }, { status: 409 });
    }
    const baseTerms = offer === "pro_month"
      ? { trialDays: PRO_MONTH_TRIAL_DAYS, noCardNeeded: false, foundingCoupon: null }
      : offer === "winback"
        // They know StoryLoop: no second trial, the discount starts today.
        ? { trialDays: 0, noCardNeeded: false, foundingCoupon: null }
        : checkoutTerms({
          plan: selectedPlan,
          spotsLeft: isCentrePlan(selectedPlan) ? await foundingSpotsLeft(stripe) : null,
          hadCentreBefore,
          couponId: foundingCouponId(),
          now,
        });
    // The statement wall (25 Nov 2026, lib/build-switches.ts STATEMENTS_PAY_TODAY):
    // statements past the free allowance need the first payment, so this checkout
    // has no free week and charges the first month today. Stories keep theirs.
    const paysToday = statementWallPaysToday({ switchOn: STATEMENTS_PAY_TODAY, wall: fromWall, specialOffer: Boolean(offer), centrePlan: isCentrePlan(selectedPlan) });
    // Never a second plan from the statement wall (R1-1, 25 Nov review): an account with a
    // subscription Stripe may still charge starts or checks it on Billing instead.
    if (paysToday && hasLiveStripeSubscription(profile)) {
      return NextResponse.json({ error: "You already have a plan. Start or check it on Billing.", reason: "already_subscribed" }, { status: 409 });
    }
    // A referred educator's free month is the first invoice itself, so their
    // checkout has no separate free week (lib/referrals.ts referredCheckoutTrialDays).
    const terms = paysToday
      ? { ...baseTerms, trialDays: 0 }
      : { ...baseTerms, trialDays: referredCheckoutTrialDays(baseTerms.trialDays, Boolean(referralCoupon)) };
    // A centre starting in 2026 is free until the end of 31 January 2027 (New
    // Zealand time). Stripe is given that exact moment rather than a count of
    // days, so finishing checkout later the same day cannot move the date.
    const trialEndsAt = !offer && isCentrePlan(selectedPlan) && terms.noCardNeeded && terms.trialDays > 0 ? centreTrialEnd(now) : null;
    const lineItem = await buildLineItem(stripe, selectedPlan, selectedCurrency);

    const createSession = (founding: string | null, branded = true) => {
      // One coupon per checkout. The founding offer is the strongest, then the
      // referral's free month, then the activation offer.
      const appliedCoupon = founding ?? winbackCoupon ?? referralCoupon ?? activationCoupon;
      const metadata = {
        // Marks StoryLoop's own checkouts on the shared Stripe account.
        app: "storyloop",
        user_id: user.id,
        plan: selectedPlan,
        currency: selectedCurrency,
        activation_offer: !founding && !referralCoupon && activationCoupon ? "true" : "false",
        referral_discount: !founding && referralCoupon ? "true" : "false",
        founding_centre: founding ? "true" : "false",
        // The terms this checkout offered, so a follow-up email can restate
        // them exactly instead of guessing.
        trial_days: String(terms.trialDays),
        ...(trialEndsAt ? { trial_end: trialEndsAt.toISOString() } : {}),
        no_card: terms.noCardNeeded ? "true" : "false",
        // Counted as statement_plan_started when it completes (app/api/stripe/webhook).
        ...(paysToday ? { [STATEMENT_WALL_KEY]: "true" } : {}),
        ...(offer === "pro_month" ? { offer_id: PRO_MONTH_OFFER_ID } : {}),
        ...(offer === "winback" ? { offer_id: WINBACK_OFFER_ID } : {}),
      };
      // StoryLoop's own authorisation line, in place of Stripe's (which names the
      // shared account). Only with the presentation, since that is what hides Stripe's.
      const firstMonthFree = !founding && Boolean(referralCoupon);
      const authorisation = branded ? checkoutAuthorisationMessage({ trialDays: terms.trialDays, noCardNeeded: terms.noCardNeeded, firstMonthFree, now, currency: selectedCurrency }) : null;
      return stripe.checkout.sessions.create({
        ...(branded ? { branding_settings: CHECKOUT_BRANDING, ...CHECKOUT_PRESENTATION } : {}),
        custom_text: {
          submit: {
            message: checkoutTermsMessage({
              plan: selectedPlan,
              currency: selectedCurrency,
              trialDays: terms.trialDays,
              noCardNeeded: terms.noCardNeeded,
              founding: Boolean(founding),
              offer: offer === "pro_month" ? "pro_month" : null,
              winback: offer === "winback",
              activation: !founding && Boolean(activationCoupon),
              firstMonthFree,
              trialEndsAt,
              now,
            }),
          },
          ...(authorisation ? { after_submit: { message: authorisation } } : {}),
        },
        customer: customerId,
        mode: "subscription",
        client_reference_id: user.id,
        payment_method_types: ["card"],
        ...(terms.noCardNeeded ? { payment_method_collection: "if_required" as const } : {}),
        line_items: [lineItem],
        // The plan rides along so the dashboard can greet a centre's free month
        // differently from a paid upgrade, before the webhook has landed.
        // First /upgraded (no child content: the Google Ads conversion is sent there), then the
        // page she came from with ?upgraded=true&plan=...&session_id=... (lib/paid-return.ts).
        success_url: paidReturnSuccessUrl(origin, returnPath, selectedPlan),
        cancel_url: returnPath ? `${origin}${returnPath}?checkout=cancelled&plan=${selectedPlan}` : `${origin}/billing?checkout=cancelled&plan=${selectedPlan}`,
        // A coupon or the promotion code box, never both: Stripe refuses the pair.
        ...checkoutDiscountParams(appliedCoupon, offer),
        subscription_data: {
          // Stripe rejects trial_period_days: 0, so a returning centre simply
          // has no trial rather than a zero-length one. A fixed end (the end of
          // 31 January 2027) goes as trial_end; Stripe takes one or the other.
          ...(trialEndsAt
            ? { trial_end: Math.floor(trialEndsAt.getTime() / 1000) }
            : terms.trialDays > 0 ? { trial_period_days: terms.trialDays } : {}),
          // With no card on file, the trial ends in a clean cancellation, never
          // a failed charge or a past-due account.
          ...(terms.noCardNeeded ? { trial_settings: { end_behavior: { missing_payment_method: "cancel" as const } } } : {}),
          metadata,
        },
        metadata,
      });
    };

    // Branding first; if Stripe ever refuses it, the same checkout without it.
    const createBrandedSession = async (founding: string | null) => {
      try {
        return await createSession(founding, true);
      } catch (error) {
        if (!isBrandingRefusal(error)) throw error;
        console.error("Checkout branding refused, continuing without it:", error);
        return createSession(founding, false);
      }
    };

    let session: Stripe.Checkout.Session;
    try {
      session = await createBrandedSession(terms.foundingCoupon);
    } catch (error) {
      // The last founding spot can go between reading the count and this
      // request. Stripe then refuses the coupon; the centre still gets the
      // free month, just without the founding discount.
      if (!terms.foundingCoupon || !isCouponRefusal(error)) throw error;
      session = await createBrandedSession(null);
    }

    // The funnel: who opened Stripe, for which plan, on which terms. Stamped
    // after the session exists and never allowed to fail the checkout.
    await Promise.allSettled([
      recordServerEvent(admin, {
        event: "checkout_started",
        userId: user.id,
        sessionId: browserSession,
        path: "/api/stripe/checkout",
        metadata: {
          plan: selectedPlan,
          currency: selectedCurrency,
          trial_days: terms.trialDays,
          no_card: terms.noCardNeeded,
          offer: offer ?? undefined,
          wall: fromWall ?? undefined,
          checkout_session: session.id,
        },
      }),
      offerGrantId
        ? admin.from("offer_grants").update({ checkout_started_at: new Date().toISOString(), checkout_session_id: session.id }).eq("id", offerGrantId)
        : Promise.resolve(),
    ]);

    return NextResponse.json({ url: session.url, trialDays: terms.trialDays, trialEndsAt: trialEndsAt?.toISOString() ?? null, noCardNeeded: terms.noCardNeeded, founding: Boolean(session.metadata?.founding_centre === "true") });
  } catch (error) {
    console.error("Checkout error:", error);
    return NextResponse.json({ error: "Failed to create checkout" }, { status: 500 });
  }
}
