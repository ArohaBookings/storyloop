"use client";
import { useState, useEffect, useRef } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { AlertTriangle, Check, Loader2, CreditCard, ExternalLink, FileText, LifeBuoy, ShieldCheck } from "lucide-react";
import { getMonthlyStoryLimit, getRemainingStories, getStoryAllowanceLabel } from "@/lib/story-limits";
import { billingStatusLabel, isBillingBlocked, isBillingPastDue } from "@/lib/billing-access";
import { ACTIVATION_OFFER_LABEL } from "@/lib/activation-offer";
import { canOfferInAppSwitch } from "@/lib/plan-change";
import { appStorePlanRefusal, isAppStorePlan } from "@/lib/plan-source";
import AppStorePlanNote from "@/components/app/AppStorePlanNote";
import { billingDay } from "@/lib/billing-dates";
import { CANCELLATION_REASONS, type BillingSummary } from "@/lib/billing-manage";
import { getSessionId, track } from "@/lib/analytics/client";
import { getNextPlan, getPlanByKey, getPlanDefinitions, hasFeatureAccess, normalizePlanKey, planRank, requiredPlanForFeature, resolveFeatureParam, type CurrencyCode, type FeatureKey, type PlanKey } from "@/lib/plans";
import CentreTrialWords from "@/components/centre/CentreTrialWords";
import { LEADER_PUSH_ON } from "@/lib/build-switches";
import { BILLING_CENTRE_LINE } from "@/lib/leader-card";
import { trackEvent } from "@/lib/analytics/track-event";

// A charge or trial end is a moment; it is named in the customer's own part of
// the world (lib/billing-dates.ts), as checkout, the emails and the bell name it.

function formatMoney(cents: number, currency: string) {
  const symbol = currency.toLowerCase() === "nzd" ? "NZ$" : currency.toLowerCase() === "aud" ? "A$" : `${currency.toUpperCase()} `;
  return `${symbol}${(cents / 100).toFixed(2)}`;
}

// Appealing, benefit-led copy for a feature a user clicked while locked.
const FEATURE_UPSELL: Partial<Record<FeatureKey, { title: string; blurb: string }>> = {
  unlimitedTodayLoop: {
    title: "Unlimited Today Loop",
    blurb: "Capture real moments as they happen, close unfinished loops, and decide later what deserves a full story. Educator and every higher plan remove the monthly capture limit.",
  },
  storyAssistant: {
    title: "Quill, your writing assistant",
    blurb: "Highlight any line to refine it in your own words, or ask Quill for advice and changes in plain English. Included on Educator, unlimited on Educator Pro.",
  },
  learningThreads: {
    title: "Learning threads",
    blurb: "Follow each child's learning over time — every story, reflection, and next step connected into one living thread you can share with whānau.",
  },
  planningBoard: {
    title: "Planning brief",
    blurb: "Turn the stories you already wrote into a room planning brief: emerging interests, environment ideas, and intentional teaching moves — no extra paperwork.",
  },
  adminOversight: {
    title: "Centre tools",
    blurb: "Shared centre voice, a documentation radar, and light admin oversight so every room stays consistent without surveillance.",
  },
  observationCoach: {
    title: "Observation Coach",
    blurb: "Prompts for the details a rough note is missing, such as what the child said or who was involved, so the draft is specific to what you saw.",
  },
  familyReplyLoop: {
    title: "Family Reply Loop",
    blurb: "Record what whānau said back about a story and carry it into the next one, so families see their words shaping their child's learning.",
  },
  childContinuityProfiles: {
    title: "Child continuity profiles",
    blurb: "Each child's interests, languages, family aspirations and recent learning feed into their next story, so it builds on the last one instead of starting cold.",
  },
  quietChildRadar: {
    title: "Quiet child radar",
    blurb: "See which children have had no captured moments lately, counted in working days and skipping school holidays, so nobody quietly slips through a term.",
  },
  termWeather: {
    title: "Term report",
    blurb: "One printable page per child showing how learning dispositions showed up across the term, built only from the stories you saved. No scores and no comparisons.",
  },
  transitionPack: {
    title: "Transition pack",
    blurb: "Choose up to six moments and get one printable page for the next teacher or the family, with the child's voice, what they love and the next steps still open. Nothing is generated.",
  },
  relieverBrief: {
    title: "Reliever brief",
    blurb: "One page a relief teacher can read before the children arrive: who to notice today, what each child is into, languages at home and the next steps your team already planned.",
  },
  wallCards: {
    title: "Wall cards",
    blurb: "Print a small code beside a display. A family scans it at pickup and reads the learning behind what they are looking at, with no app and no login. The page carries no names, no photographs and no dates.",
  },
  childVoice: {
    title: "Children's own words",
    blurb: "One big button a three-year-old can press to tell you about their own work. Kept exactly as they said it, never tidied into adult grammar. StoryLoop never keeps the recording.",
  },
  learningPassport: {
    title: "Learning passport",
    blurb: "One file a family keeps: who their child is as a learner, in their own words and their educators'. It opens on any computer, offline, with no account, and keeps working whatever happens to StoryLoop.",
  },
  pickupBrief: {
    title: "Pickup brief",
    blurb: "Before the door opens, the specific true thing next to each child's name. Not a script, and never invented: where nothing was recorded it says so rather than dressing it up.",
  },
  practiceSignals: {
    title: "What you came back to",
    blurb: "Every platform stores the plan. This is what happened when you went back to it: the next steps you revisited and the ones you decided were worth keeping.",
  },
  evidencePack: {
    title: "Evidence pack",
    blurb: "One page showing how every child is covered, where the planning cycle closes, where reflection and family voice are recorded, and which gaps to fix, counted from the stories you already saved.",
  },
  centreQualityCalibration: {
    title: "Centre Quality Calibration",
    blurb: "Set your centre's philosophy, preferred and avoided phrases, an approved example story and privacy rules once, so every educator's drafts start from the same standard.",
  },
  directorRoiDashboard: {
    title: "Director ROI dashboard",
    blurb: "Show time saved, backlog cleared, and documentation health across rooms: the proof that StoryLoop pays for itself.",
  },
};

export default function BillingPage() {
  const searchParams = useSearchParams();
  const [currency, setCurrency] = useState<CurrencyCode>("AUD");
  const [profile, setProfile] = useState<any>(null);
  const [loading, setLoading] = useState<string>("");
  // In-app plan switching for paying customers.
  const [switchPreview, setSwitchPreview] = useState<{ plan: PlanKey; title: string; detail: string } | null>(null);
  const [switchNotice, setSwitchNotice] = useState<{ tone: "ok" | "error"; text: string } | null>(null);
  // A centre's free month: whether a card is on file yet (from Stripe).
  const [trialStatus, setTrialStatus] = useState<{ centreTrial: boolean; cardOnFile: boolean | null; founding: boolean; trialEndsAt: string | null; currency?: string | null } | null>(null);
  // StoryLoop's own billing management (card, cancel or keep, receipts). Stripe's
  // portal is never used: it shows the shared Stripe account's business name.
  const [billing, setBilling] = useState<BillingSummary | null>(null);
  // The welcome-back offer, shown only once the server confirms this account holds it (lib/offers.ts).
  const wantsWinback = searchParams.get("offer") === "winback";
  const [winback, setWinback] = useState<{ eligible: boolean; label?: string; expiresOn?: string | null; message?: string } | null>(null);
  useEffect(() => {
    if (!wantsWinback) return;
    fetch("/api/offers/winback", { cache: "no-store" })
      .then((res) => res.json())
      .then((data) => setWinback(data))
      .catch(() => setWinback({ eligible: false }));
  }, [wantsWinback]);
  const [cardNotice, setCardNotice] = useState<{ tone: "ok" | "error"; text: string } | null>(null);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [pauseOpen, setPauseOpen] = useState(false);
  const [cancelReason, setCancelReason] = useState<string>("");
  const [cancelComment, setCancelComment] = useState("");
  // The centre offer as it stands (founding spots counted from Stripe).
  // F5 (3 Dec 2026, LEADER_PUSH_ON): "Your centre can pay for this", under the Educator plan only,
  // for the same people as the leader card; the server decides and names her newest story.
  const [centreLine, setCentreLine] = useState<{ href: string } | null>(null);
  const [centreOffer, setCentreOffer] = useState<{ trialDays: number; founding: { spotsLeft: number | null; totalSpots: number; discountPercent: number; discountMonths: number } } | null>(null);

  const loadProfile = () =>
    fetch("/api/me").then(r => r.json()).then(data => setProfile(data.profile));
  const loadBilling = () =>
    fetch("/api/stripe/billing")
      .then((r) => r.json())
      .then((data) => {
        setBilling(data);
        if (data?.error) setCardNotice({ tone: "error", text: data.error });
      })
      .catch(() => {});

  useEffect(() => {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (tz?.includes("Auckland")) setCurrency("NZD");
    void loadProfile();
    void loadBilling();
    fetch("/api/stripe/trial-status").then((r) => (r.ok ? r.json() : null)).then(setTrialStatus).catch(() => {});
    fetch("/api/centre-offer").then((r) => (r.ok ? r.json() : null)).then(setCentreOffer).catch(() => {});
    if (LEADER_PUSH_ON) {
      fetch("/api/leader-card", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "billing" }) })
        .then((r) => (r.ok ? r.json() : null))
        .then((data) => { if (data?.show === true && typeof data.href === "string" && data.href.startsWith("/history#leader-")) setCentreLine({ href: data.href }); })
        .catch(() => {});
    }
  }, []);

  // Pause is always offered before Cancel, here and again inside the cancel
  // dialog (Leo, 20 Oct and 10 Nov 2026: pause first, then cancel, on this page
  // only, never in an email). It shows wherever a pause is possible.
  const canPause = Boolean(
    billing?.subscription &&
      !billing.subscription.endsAt &&
      !billing.subscription.paused &&
      !billing.subscription.trialEndsAt &&
      billing.subscription.status === "active" &&
      (billing.subscription.nextPayment?.amount ?? 0) > 0,
  );

  // Back from Stripe without starting: say plainly that nothing happened, and
  // count it, because a checkout left half way is the most expensive exit.
  const checkoutCancelled = searchParams.get("checkout") === "cancelled";
  useEffect(() => {
    if (checkoutCancelled) track("checkout_cancelled", { plan: searchParams.get("plan") ?? undefined });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [checkoutCancelled]);

  // Back from StoryLoop's card page: make that card the one charged (the webhook
  // does the same), say what happened, and refresh what the page shows.
  const cardReturn = searchParams.get("card");
  const cardSession = searchParams.get("session_id");
  useEffect(() => {
    if (cardReturn === "cancelled") {
      setCardNotice({ tone: "ok", text: "No change made. Your card on file is the same as before." });
      return;
    }
    if (cardReturn !== "updated" || !cardSession) return;
    fetch("/api/stripe/card/confirm", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ sessionId: cardSession }) })
      .then((r) => r.json())
      .then((data) => {
        if (data.ok && data.overdueFailed > 0) {
          setCardNotice({ tone: "error", text: "Your new card is saved, but the overdue payment didn't go through on it. Try another card, or contact your bank." });
        } else if (data.ok && data.paidOverdue > 0) {
          setCardNotice({ tone: "ok", text: "Your new card is saved and the overdue payment has gone through. You're all set." });
        } else if (data.ok) {
          setCardNotice({ tone: "ok", text: "Your new card is saved. StoryLoop will use it from your next payment." });
        } else {
          setCardNotice({ tone: "error", text: "We couldn't confirm that card. If you saved one, refresh in a minute; otherwise try again." });
        }
      })
      .catch(() => setCardNotice({ tone: "error", text: "We couldn't confirm that card. Refresh in a minute to check." }))
      .finally(() => { void loadProfile(); void loadBilling(); });
  }, [cardReturn, cardSession]);

  const handleCheckout = async (plan: string) => {
    setLoading(plan);
    track("checkout_click", { plan, currency, from: "billing" });
    const res = await fetch("/api/stripe/checkout", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        plan,
        currency,
        activationOffer: searchParams.get("offer") === "activation",
        ...(winback?.eligible && !plan.startsWith("centre") ? { offer: "winback" } : {}),
        sessionId: getSessionId(),
      }),
    });
    const data = await res.json();
    if (data.url) window.location.href = data.url;
    else { setLoading(""); alert(data.error ?? "Checkout failed"); }
  };

  // StoryLoop's card page: Stripe Checkout in setup mode, branded as StoryLoop.
  const handleCard = async () => {
    setLoading("card");
    try {
      const res = await fetch("/api/stripe/card", { method: "POST" });
      const data = await res.json();
      if (data.url) { window.location.href = data.url; return; }
      setCardNotice({ tone: "error", text: data.error ?? "Could not open the card page. Please try again." });
    } catch {
      setCardNotice({ tone: "error", text: "Could not open the card page. Please try again." });
    }
    setLoading("");
  };

  // One tap from the app's card banner (lib/card-banner.ts): when her card has
  // failed, Billing opens the card page straight away. Only for a failed card;
  // anyone else just sees Billing.
  const fixCard = searchParams.get("fix") === "card";
  const fixStarted = useRef(false);
  useEffect(() => {
    if (!fixCard || fixStarted.current || !profile) return;
    if (!isBillingBlocked(profile) && !isBillingPastDue(profile)) return;
    if (isAppStorePlan(profile)) return;
    fixStarted.current = true;
    void handleCard();
  }, [fixCard, profile]);

  const changeCancellation = async (action: "cancel" | "resume" | "restart_payments") => {
    setLoading(action);
    try {
      const res = await fetch("/api/stripe/subscription", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, reason: cancelReason || undefined, comment: cancelComment || undefined }),
      });
      const data = await res.json();
      if (data.ok) {
        setCardNotice({
          tone: "ok",
          text: action === "cancel"
            ? `Done. Your plan stays on until ${data.subscription?.endsAt ? billingDay(data.subscription.endsAt, data.subscription.currency ?? billing?.subscription?.currency) : "the end of this period"}, then ends. Nothing more is charged.`
            : action === "restart_payments"
              ? "Done. Payments have restarted, and your plan carries on as normal."
              : "Done. Your plan carries on as normal.",
        });
        setCancelOpen(false);
        setCancelReason("");
        setCancelComment("");
        await Promise.all([loadBilling(), loadProfile()]);
      } else {
        setCardNotice({ tone: "error", text: "That didn't go through. Please try again, or contact Support." });
      }
    } catch {
      setCardNotice({ tone: "error", text: "That didn't go through. Please try again, or contact Support." });
    } finally {
      setLoading("");
    }
  };

  // Pause sits beside Cancel as an option (Leo, 20 Oct 2026: offered, never pushed).
  const pausePayments = async (months: 1 | 2 | 3) => {
    setLoading(`pause_${months}`);
    try {
      const res = await fetch("/api/stripe/subscription", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "pause", months }),
      });
      const data = await res.json().catch(() => ({}));
      if (data.ok) {
        setCardNotice({
          tone: "ok",
          text: `Done. Payments are paused${data.pausedUntil ? ` until ${billingDay(data.pausedUntil, billing?.subscription?.currency)}` : ""}. Nothing is charged until then, and your stories stay exactly as they are.`,
        });
        setPauseOpen(false);
        await Promise.all([loadBilling(), loadProfile()]);
      } else {
        setCardNotice({
          tone: "error",
          text: data.reason === "paused_recently"
            ? "Payments were paused in the last six months, so another pause isn't available yet. You can still cancel any time."
            : data.reason === "already_paused"
              ? "Payments are already paused."
              : data.reason === "nothing_due" || data.reason === "not_pausable"
                ? "There's no payment to pause right now."
                : "That didn't go through. Please try again, or contact Support.",
        });
        setPauseOpen(false);
      }
    } catch {
      setCardNotice({ tone: "error", text: "That didn't go through. Please try again, or contact Support." });
    } finally {
      setLoading("");
    }
  };

  const previewSwitch = async (plan: PlanKey) => {
    setLoading(plan);
    setSwitchNotice(null);
    try {
      const res = await fetch(`/api/stripe/change-plan?plan=${encodeURIComponent(plan)}`);
      const data = await res.json();
      if (data.ok) setSwitchPreview({ plan, title: data.title, detail: data.detail });
      else setSwitchNotice({ tone: "error", text: data.message ?? "That plan change is not available." });
    } catch {
      setSwitchNotice({ tone: "error", text: "Could not check that plan change. Please try again." });
    } finally {
      setLoading("");
    }
  };

  const confirmSwitch = async () => {
    if (!switchPreview) return;
    const target = switchPreview.plan;
    setLoading("switch");
    try {
      const res = await fetch("/api/stripe/change-plan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ plan: target }),
      });
      const data = await res.json();
      if (data.ok) {
        setSwitchNotice({ tone: "ok", text: `You are now on ${getPlanByKey(target).name}.` });
        await loadProfile();
      } else {
        setSwitchNotice({ tone: "error", text: data.message ?? "Your plan was not changed." });
      }
    } catch {
      setSwitchNotice({ tone: "error", text: "Your plan was not changed. Please try again." });
    } finally {
      setSwitchPreview(null);
      setLoading("");
    }
  };

  const handlePlanUpgrade = async (plan: PlanKey) => {
    // Paid for through the App Store: nothing here can change it, and checkout would refuse a second.
    if (appStore) {
      setSwitchNotice({ tone: "error", text: appStorePlanRefusal({ autoRenew: null, expiresAt: null, currency: null }) });
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }
    if (currentPlan === "free") {
      await handleCheckout(plan);
      return;
    }
    // Paying customers switch here. A card problem is fixed first; accounts
    // with no StoryLoop subscription to change (complimentary access) ask us.
    if (canSwitchInApp) {
      await previewSwitch(plan);
      return;
    }
    if (billingBlocked || billingPastDue) {
      await handleCard();
      return;
    }
    setSwitchNotice({ tone: "error", text: "Plan changes for this account are made by StoryLoop. Use Support and we'll change it for you." });
  };

  const plans = getPlanDefinitions(currency);
  const currentPlan = normalizePlanKey(profile?.plan);
  const nextPlan = getNextPlan(currentPlan);
  const nextPlanDetails = nextPlan ? plans.find(plan => plan.key === nextPlan) : null;
  const canSwitchInApp = canOfferInAppSwitch(profile ?? {});
  // Their plan is Apple's to charge for and to change (lib/plan-source.ts): this page says where, and sells nothing beside it.
  const appStore = isAppStorePlan(profile);
  const limit = getMonthlyStoryLimit(profile ?? {});
  const remaining = getRemainingStories(profile ?? {});
  const allowanceLabel = getStoryAllowanceLabel(profile ?? {});
  const upgradeLoading = nextPlan ? loading === nextPlan || loading === "card" : loading === "card";
  const billingBlocked = isBillingBlocked(profile ?? {});
  const billingPastDue = isBillingPastDue(profile ?? {});
  const statusLabel = billingStatusLabel(profile?.subscription_status);
  const statusClass = billingBlocked
    ? "bg-red-100 text-red-700"
    : billingPastDue
      ? "bg-amber-100 text-amber-700"
      : profile?.subscription_status === "active" || profile?.subscription_status === "trialing" || profile?.subscription_status === "admin_override"
        ? "bg-sage-100 text-sage-700"
        : "bg-ink-100 text-ink-600";

  const requestedFeature = resolveFeatureParam(searchParams.get("feature"));
  const featureUpsell = requestedFeature ? FEATURE_UPSELL[requestedFeature] : null;
  const featureLocked = requestedFeature !== null && !hasFeatureAccess(currentPlan, requestedFeature);
  const featurePlan = requestedFeature ? getPlanByKey(requiredPlanForFeature(requestedFeature)) : null;

  return (
    <div className="w-full max-w-none p-4 sm:p-6 md:p-8">
      <div className="mb-8">
        <h1 className="font-display text-3xl font-bold text-ink-900">Billing & plan</h1>
        <p className="text-ink-600 text-sm mt-1">Upgrade, downgrade, or cancel anytime.</p>
      </div>

      {checkoutCancelled && (
        <div role="status" data-testid="checkout-cancelled" className="mb-6 rounded-2xl border border-clay-200 bg-cream-50 p-5">
          <p className="font-display text-xl font-bold text-ink-900">No problem. Nothing was charged.</p>
          <p className="mt-1.5 max-w-2xl text-base leading-relaxed text-ink-700">
            You left the payment page before starting, so your account is exactly as it was. If something there put you
            off, write to <a href="mailto:ariacareapp@gmail.com" className="font-semibold text-clay-700 underline">ariacareapp@gmail.com</a> and
            Leo will reply personally.
          </p>
        </div>
      )}

      {/* A centre's free month with no card yet: one clear way to keep going,
          and the plain fact that doing nothing costs nothing. */}
      {trialStatus?.centreTrial && trialStatus.cardOnFile !== true && (
        <div className="mb-6 rounded-2xl border border-clay-200 bg-cream-50 p-5" data-testid="centre-trial-banner">
          <p className="font-display text-xl font-bold text-ink-900">
            Your centre&apos;s free period{trialStatus.trialEndsAt ? ` ends ${billingDay(trialStatus.trialEndsAt, trialStatus.currency)}` : " is running"}.
          </p>
          <p className="mt-1.5 text-base leading-relaxed text-ink-700">
            {trialStatus.cardOnFile === null ? "If you have not added a card yet, add" : "Add"} one to keep your team going
            {trialStatus.founding ? `. As a founding centre, your first three paid months are then half price.` : "."} If you do nothing, it simply
            ends, nothing is charged, and everything your team wrote stays yours.
          </p>
          <button type="button" onClick={handleCard} disabled={loading === "card"} className="btn-primary mt-4">
            {loading === "card" ? <Loader2 className="h-4 w-4 animate-spin" /> : <CreditCard className="h-4 w-4" />}
            Add a card
          </button>
        </div>
      )}

      {cardNotice && (
        <div
          role="status"
          data-testid="card-notice"
          className={`mb-6 rounded-2xl border px-4 py-3 text-sm ${cardNotice.tone === "ok" ? "border-sage-200 bg-sage-50 text-sage-800" : "border-red-100 bg-red-50 text-red-700"}`}
        >
          {cardNotice.text}
        </div>
      )}

      {switchNotice && (
        <div
          role="status"
          className={`mb-6 rounded-2xl border px-4 py-3 text-sm ${switchNotice.tone === "ok" ? "border-sage-200 bg-sage-50 text-sage-800" : "border-red-100 bg-red-50 text-red-700"}`}
        >
          {switchNotice.text}
        </div>
      )}

      {switchPreview && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-ink-950/40 p-4 sm:items-center" onClick={() => loading !== "switch" && setSwitchPreview(null)}>
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="switch-plan-title"
            className="w-full max-w-md rounded-3xl bg-white p-6 shadow-warm"
            onClick={(event) => event.stopPropagation()}
          >
            <h2 id="switch-plan-title" className="font-display text-2xl font-bold text-ink-900">{switchPreview.title}</h2>
            <p className="mt-2 text-sm leading-relaxed text-ink-600">{switchPreview.detail}</p>
            <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <button type="button" onClick={() => setSwitchPreview(null)} disabled={loading === "switch"} className="btn-secondary">
                Keep my current plan
              </button>
              <button type="button" onClick={confirmSwitch} disabled={loading === "switch"} className="btn-primary">
                {loading === "switch" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
                Confirm switch
              </button>
            </div>
          </div>
        </div>
      )}

      {featureUpsell && featureLocked && featurePlan && (
        <div className="mb-8 overflow-hidden rounded-3xl border border-clay-200 bg-gradient-to-br from-clay-50 via-white to-sage-50 shadow-warm">
          <div className="flex flex-col gap-4 p-5 sm:p-6 md:flex-row md:items-center md:justify-between">
            <div className="min-w-0">
              <p className="section-title mb-1">Unlock {featureUpsell.title}</p>
              <h2 className="font-display text-2xl font-bold text-ink-900">
                {featureUpsell.title} is included in {featurePlan.name}.
              </h2>
              <p className="mt-1 max-w-2xl text-sm leading-relaxed text-ink-600">{featureUpsell.blurb}</p>
            </div>
            <div className="flex flex-shrink-0 flex-col items-start gap-2 md:items-end">
              <div className="text-right">
                <span className="font-display text-3xl font-bold text-ink-900">
                  {currency === "NZD" ? "NZ$" : "A$"}{featurePlan.price[currency]}
                </span>
                <span className="text-sm text-ink-500">/mo</span>
              </div>
              <button
                onClick={() => handlePlanUpgrade(featurePlan.key)}
                disabled={Boolean(loading)}
                className="btn-primary justify-center whitespace-nowrap px-5 py-2.5 text-sm"
              >
                {loading === featurePlan.key || loading === "card"
                  ? <Loader2 className="h-4 w-4 animate-spin" />
                  : <>Unlock with {featurePlan.name} <ExternalLink className="h-3.5 w-3.5" /></>}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* A free account in a centre is covered by the centre's plan (lib/centres.ts
          centreCover). This page is about the educator's own money, and they have
          none to pay, so say so before the plan cards. */}
      {profile?.plan_via_centre && (
        <div className="mb-6 rounded-3xl border border-sage-200 bg-sage-50 p-5" data-testid="covered-by-centre">
          <p className="section-title mb-1">Your plan</p>
          <h2 className="font-display text-xl font-bold text-ink-900">{profile.plan_via_centre.centreName} covers you.</h2>
          <p className="mt-1 text-sm leading-relaxed text-ink-700">
            You have nothing to pay and no card to add. Unlimited stories and everything on the centre plan are yours while you
            are part of the team. If you leave the centre you go back to the free plan and keep every story you wrote.
          </p>
        </div>
      )}
      {wantsWinback && winback?.eligible && currentPlan === "free" && (
        <div className="mb-8 rounded-3xl border border-clay-200 bg-gradient-to-br from-cream-100 via-white to-sage-50 p-5 shadow-warm" data-testid="winback-offer">
          <p className="section-title mb-2">Welcome back</p>
          <h2 className="font-display text-2xl font-bold text-ink-900">{(winback.label ?? "").charAt(0).toUpperCase() + (winback.label ?? "").slice(1)}, ready at checkout.</h2>
          <p className="mt-1 text-sm text-ink-600">
            Choose Educator or Educator Pro below and it is applied automatically. No code needed{winback.expiresOn ? `. Until ${winback.expiresOn}` : ""}.
          </p>
        </div>
      )}
      {wantsWinback && winback && !winback.eligible && winback.message && currentPlan === "free" && (
        <p className="mb-6 rounded-2xl border border-clay-100 bg-cream-50 px-4 py-3 text-sm text-ink-700" data-testid="winback-unavailable">{winback.message}</p>
      )}

      {searchParams.get("offer") === "activation" && currentPlan === "free" && (
        <div className="mb-8 rounded-3xl border border-clay-200 bg-gradient-to-br from-cream-100 via-white to-sage-50 p-5 shadow-warm">
          <p className="section-title mb-2">Early-educator offer</p>
          <h2 className="font-display text-2xl font-bold text-ink-900">{ACTIVATION_OFFER_LABEL.charAt(0).toUpperCase() + ACTIVATION_OFFER_LABEL.slice(1)}, ready at checkout.</h2>
          <p className="mt-1 text-sm text-ink-600">
            Choose Educator or Educator Pro below and it is applied automatically, after your free trial. No code needed.
          </p>
        </div>
      )}

      {appStore && <AppStorePlanNote status={profile?.subscription_status} className="mb-8" />}

      {(billingBlocked || billingPastDue) && !appStore && (
        <div className={`mb-8 rounded-3xl border p-5 shadow-soft ${billingBlocked ? "border-red-100 bg-red-50" : "border-amber-100 bg-amber-50"}`}>
          <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
            <div className="flex items-start gap-3">
              <AlertTriangle className={`mt-1 h-5 w-5 flex-shrink-0 ${billingBlocked ? "text-red-700" : "text-amber-700"}`} />
              <div>
                <p className={`text-xs font-bold uppercase tracking-wider ${billingBlocked ? "text-red-700" : "text-amber-700"}`}>
                  {statusLabel}
                </p>
                <h2 className="font-display text-2xl font-bold text-ink-900">
                  {billingBlocked ? "Update your card to keep creating stories." : "Your last card payment didn't go through."}
                </h2>
                <p className="mt-1 text-sm text-ink-700">
                  {billingBlocked
                    ? "You can still view history and support, but new story generation pauses until payment is fixed."
                    : "Your StoryLoop access stays on while we retry. Update your card now and the payment goes through straight away."}
                </p>
              </div>
            </div>
            <div className="flex flex-col gap-2 sm:flex-row">
              <button onClick={handleCard} disabled={loading === "card"} className="btn-primary">
                {loading === "card" ? <Loader2 className="w-4 h-4 animate-spin" /> : <CreditCard className="w-4 h-4" />}
                Update card
              </button>
              <Link href="/support" className="btn-secondary">
                <LifeBuoy className="w-4 h-4" /> Support
              </Link>
            </div>
          </div>
        </div>
      )}

      {/* Current plan card */}
      <div className="card p-6 mb-8">
        <div className="flex items-center justify-between flex-wrap gap-4">
          <div>
            <p className="section-title mb-2">Current plan</p>
            <div className="flex items-center gap-2">
              <h2 className="font-display text-2xl font-bold text-ink-900 capitalize">{currentPlan}</h2>
              <span className={`text-xs font-bold px-2 py-1 rounded-full ${statusClass}`}>
                {statusLabel}
              </span>
            </div>
            <p className="text-sm text-ink-600 mt-1">
              {profile?.stories_this_month ?? 0} stories used this month
              {limit !== null ? ` · ${remaining ?? 0} left` : ""}
            </p>
            <p className="text-xs text-clay-700 mt-1">{allowanceLabel}</p>
            {profile?.applied_access_code && (
              <p className="text-xs text-ink-500 mt-1">Complimentary access code: {profile.applied_access_code.toUpperCase()}</p>
            )}
          </div>
          <div className="flex flex-col sm:flex-row gap-2">
            {nextPlanDetails && !appStore && (
              <button onClick={() => handlePlanUpgrade(nextPlanDetails.key)} disabled={upgradeLoading} className="btn-primary">
                {upgradeLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <ExternalLink className="w-4 h-4" />}
                {currentPlan === "free" ? `Start ${nextPlanDetails.name}` : canSwitchInApp ? `Upgrade to ${nextPlanDetails.name}` : billingBlocked || billingPastDue ? "Update card first" : `Ask us to upgrade`}
              </button>
            )}
            {billing?.subscription && (
              <a href="#subscription" className="btn-secondary">
                <CreditCard className="w-4 h-4" />
                {billingBlocked ? "Fix payment" : "Manage subscription"}
              </a>
            )}
          </div>
        </div>
      </div>

      {billing?.subscription && (
        <section id="subscription" data-testid="subscription-section" className="card mb-8 scroll-mt-24 p-6">
          <p className="section-title mb-2">Your subscription</p>
          <div className="grid gap-5 md:grid-cols-2">
            <div className="min-w-0">
              <p className="text-sm font-semibold text-ink-900">
                {billing.subscription.endsAt
                  ? `Ends on ${billingDay(billing.subscription.endsAt, billing.subscription.currency)}`
                  : billing.subscription.paused
                    ? billing.subscription.pausedUntil ? `Payments paused until ${billingDay(billing.subscription.pausedUntil, billing.subscription.currency)}` : "Payments paused"
                  : billing.subscription.trialEndsAt
                    ? `Free until ${billingDay(billing.subscription.trialEndsAt, billing.subscription.currency)}`
                    : billing.subscription.status === "past_due" || billing.subscription.status === "unpaid"
                      ? "Payment overdue"
                      : "Active"}
              </p>
              <p className="mt-1 text-sm text-ink-600">
                {billing.subscription.endsAt
                  ? "You've cancelled. You keep everything until then, and nothing more is charged."
                  : billing.subscription.paused
                    ? "Nothing is charged while payments are paused, and your account and stories stay as they are. They restart by themselves, or restart them now."
                  : billing.subscription.nextPayment
                    ? `Next payment ${formatMoney(billing.subscription.nextPayment.amount, billing.subscription.nextPayment.currency)} on ${billingDay(billing.subscription.nextPayment.date, billing.subscription.nextPayment.currency)}.`
                    : billing.subscription.trialEndsAt
                      ? "Add a card to keep going after the free period. If you don't, it simply ends and nothing is charged."
                      : ""}
              </p>
              <div className="mt-4 flex flex-wrap gap-2">
                {billing.subscription.endsAt ? (
                  <button type="button" onClick={() => changeCancellation("resume")} disabled={Boolean(loading)} className="btn-primary" data-testid="keep-subscription">
                    {loading === "resume" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
                    Keep my subscription
                  </button>
                ) : (
                  <>
                    {billing.subscription.paused && (
                      <button type="button" onClick={() => changeCancellation("restart_payments")} disabled={Boolean(loading)} className="btn-primary" data-testid="restart-payments">
                        {loading === "restart_payments" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
                        Restart payments now
                      </button>
                    )}
                    {canPause && (
                      <button type="button" onClick={() => setPauseOpen(true)} disabled={Boolean(loading)} className="btn-secondary" data-testid="pause-subscription">
                        Pause payments
                      </button>
                    )}
                    <button type="button" onClick={() => setCancelOpen(true)} disabled={Boolean(loading)} className="btn-secondary" data-testid="cancel-subscription">
                      Cancel subscription
                    </button>
                  </>
                )}
              </div>
            </div>
            <div className="min-w-0 rounded-2xl border border-clay-100 bg-cream-50 p-4">
              <p className="text-xs font-bold uppercase tracking-wider text-ink-500">Card</p>
              <p className="mt-1 text-sm text-ink-800" data-testid="card-on-file">
                {billing.card
                  ? `${billing.card.brand.charAt(0).toUpperCase()}${billing.card.brand.slice(1)} ending ${billing.card.last4}${billing.card.expMonth && billing.card.expYear ? `, expires ${String(billing.card.expMonth).padStart(2, "0")}/${String(billing.card.expYear).slice(-2)}` : ""}`
                  : "No card on file"}
              </p>
              <button type="button" onClick={handleCard} disabled={loading === "card"} className="btn-secondary mt-3" data-testid="update-card">
                {loading === "card" ? <Loader2 className="h-4 w-4 animate-spin" /> : <CreditCard className="h-4 w-4" />}
                {billing.card ? "Update card" : "Add a card"}
              </button>
            </div>
          </div>

          {billing.receipts.length > 0 && (
            <div className="mt-6 border-t border-clay-100 pt-5">
              <p className="text-xs font-bold uppercase tracking-wider text-ink-500">Receipts</p>
              <ul className="mt-2 divide-y divide-clay-50" data-testid="receipts">
                {billing.receipts.map((receipt) => (
                  <li key={receipt.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
                    <span className="text-ink-700">{billingDay(receipt.paidAt ?? receipt.createdAt, receipt.currency)}</span>
                    <span className="tabular-nums text-ink-900">{formatMoney(receipt.amount, receipt.currency)}{receipt.status === "open" ? " (due)" : ""}</span>
                    <Link href={`/billing/receipt/${receipt.id}`} className="inline-flex items-center gap-1 font-semibold text-clay-700 hover:underline">
                      <FileText className="h-4 w-4" /> {receipt.status === "open" ? "View" : "Receipt"}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>
      )}

      {pauseOpen && billing?.subscription && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-ink-950/40 p-4 sm:items-center" onClick={() => !loading && setPauseOpen(false)}>
          <div role="dialog" aria-modal="true" aria-labelledby="pause-title" className="w-full max-w-md rounded-3xl bg-white p-6 shadow-warm" onClick={(event) => event.stopPropagation()}>
            <h2 id="pause-title" className="font-display text-2xl font-bold text-ink-900">Pause payments</h2>
            <p className="mt-2 text-sm leading-relaxed text-ink-600">
              Take a break for one, two or three months. Nothing is charged while payments are paused, your stories and children stay exactly as they are, and payments restart by themselves. You can restart them sooner from here.
            </p>
            <div className="mt-5 grid gap-2 sm:grid-cols-3">
              {([1, 2, 3] as const).map((months) => (
                <button
                  key={months}
                  type="button"
                  onClick={() => pausePayments(months)}
                  disabled={Boolean(loading)}
                  className="btn-secondary justify-center"
                  data-testid={`pause-${months}`}
                >
                  {loading === `pause_${months}` ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                  {months === 1 ? "1 month" : `${months} months`}
                </button>
              ))}
            </div>
            <button type="button" onClick={() => setPauseOpen(false)} disabled={Boolean(loading)} className="mt-4 w-full text-sm font-semibold text-ink-600 hover:text-ink-900">
              Not now
            </button>
          </div>
        </div>
      )}

      {cancelOpen && billing?.subscription && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-ink-950/40 p-4 sm:items-center" onClick={() => !loading && setCancelOpen(false)}>
          <div role="dialog" aria-modal="true" aria-labelledby="cancel-title" className="w-full max-w-md rounded-3xl bg-white p-6 shadow-warm" onClick={(event) => event.stopPropagation()}>
            <h2 id="cancel-title" className="font-display text-2xl font-bold text-ink-900">Cancel your subscription?</h2>
            <p className="mt-2 text-sm leading-relaxed text-ink-600">
              Your plan stays on until {billing.subscription.trialEndsAt ? billingDay(billing.subscription.trialEndsAt, billing.subscription.currency) : billing.subscription.currentPeriodEnd ? billingDay(billing.subscription.currentPeriodEnd, billing.subscription.currency) : "the end of this period"}, then ends. Nothing more is charged, and everything you've written stays yours.
            </p>
            {/* Offered, never pushed: Cancel stays one click below (Leo, 20 Oct and 10 Nov 2026). */}
            {canPause && (
              <div className="mt-4 rounded-2xl border border-sage-200 bg-sage-50 p-4" data-testid="pause-instead">
                <p className="text-sm font-semibold text-ink-900">Just need a break?</p>
                <p className="mt-1 text-sm leading-relaxed text-ink-600">
                  Pause payments for one, two or three months instead. Nothing is charged, and your stories and children stay exactly as they are.
                </p>
                <button
                  type="button"
                  onClick={() => { setCancelOpen(false); setPauseOpen(true); }}
                  disabled={Boolean(loading)}
                  className="btn-secondary mt-3"
                  data-testid="pause-instead-button"
                >
                  Pause instead
                </button>
              </div>
            )}
            <label htmlFor="cancel-reason" className="mt-4 block text-sm font-semibold text-ink-800">What's the main reason? (optional)</label>
            <select id="cancel-reason" value={cancelReason} onChange={(event) => setCancelReason(event.target.value)} className="input mt-1">
              <option value="">Choose one</option>
              {CANCELLATION_REASONS.map(([key, label]) => <option key={key} value={key}>{label}</option>)}
            </select>
            <label htmlFor="cancel-comment" className="mt-3 block text-sm font-semibold text-ink-800">Anything we should fix? (optional)</label>
            <textarea id="cancel-comment" value={cancelComment} onChange={(event) => setCancelComment(event.target.value)} maxLength={500} rows={3} className="input mt-1" />
            <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <button type="button" onClick={() => setCancelOpen(false)} disabled={Boolean(loading)} className="btn-secondary">Keep my plan</button>
              <button type="button" onClick={() => changeCancellation("cancel")} disabled={Boolean(loading)} className="btn-primary" data-testid="confirm-cancel">
                {loading === "cancel" ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                Cancel subscription
              </button>
            </div>
          </div>
        </div>
      )}

      {nextPlanDetails && !appStore && (
        <div className="mb-8 rounded-3xl border border-clay-200 bg-gradient-to-br from-cream-100 via-white to-sage-50 p-5 md:p-6 shadow-soft">
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
            <div>
              <p className="section-title mb-2">Recommended next step</p>
              <h2 className="font-display text-2xl font-bold text-ink-900">
                {currentPlan === "free"
                  ? "Unlock unlimited stories before the monthly limit slows you down."
                  : currentPlan === "educator"
                    ? "Add family reply loops, translation, and deeper quality review."
                    : currentPlan === "educator_pro"
                      ? "Move centre-wide when more educators need the same workflow."
                      : "Add director-level ROI and rollout visibility."}
              </h2>
              <p className="text-sm text-ink-600 mt-2 max-w-2xl">
                {currentPlan === "free"
                  ? "Educator unlocks unlimited stories, Observation Coach prompts, export packs, Family Connection Packs, Backlog Rescue, and learning threads."
                  : currentPlan === "educator"
                    ? "Educator Pro adds family replies, translation/readability help, advanced quality details, and stronger continuity across stories."
                    : currentPlan === "educator_pro"
                      ? "Centre Starter adds Planning Board, Documentation Radar, centre calibration, rollout support, and admin oversight."
                      : "Centre Growth adds director-level ROI reporting and rollout health signals."}
              </p>
            </div>
            <button onClick={() => handlePlanUpgrade(nextPlanDetails.key)} disabled={upgradeLoading} className="btn-primary flex-shrink-0">
              {upgradeLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <ExternalLink className="w-4 h-4" />}
              {currentPlan === "free" || canSwitchInApp ? `Upgrade to ${nextPlanDetails.name}` : billingBlocked || billingPastDue ? "Update card first" : "Ask us to upgrade"}
            </button>
          </div>
        </div>
      )}

      {/* Currency toggle */}
      <div className="flex items-center justify-between mb-5">
        <h2 className="font-display text-xl font-bold text-ink-900">Choose a plan</h2>
        <div className="inline-flex bg-white border border-clay-200 rounded-xl p-1">
          {(["AUD", "NZD"] as const).map(c => (
            <button key={c} onClick={() => setCurrency(c)}
              className={`min-h-[44px] px-4 py-1.5 text-xs font-semibold rounded-lg transition-all ${currency === c ? "bg-clay-700 text-paper" : "text-ink-600"}`}>
              {c}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-5 gap-4">
        {plans.map(plan => {
          const isCurrent = plan.key === currentPlan;
          const isNext = plan.key === nextPlan;
          const isPaidChoice = plan.key !== "free";
          const planLoading = loading === plan.key || (currentPlan !== "free" && isNext && loading === "card");
          return (
            <div key={plan.name} className={`rounded-2xl p-6 flex flex-col relative ${plan.popular ? "bg-ink-900 text-paper border-2 border-clay-600 shadow-clay" : isNext ? "bg-white border-2 border-clay-400 shadow-warm" : "bg-white border border-clay-100"}`}>
              {plan.popular && <div className="inline-flex items-center bg-clay-700 text-paper text-xs font-bold px-2 py-1 rounded-full w-fit mb-2">Most popular</div>}
              {!plan.popular && isNext && <div className="inline-flex items-center bg-clay-100 text-clay-700 text-xs font-bold px-2 py-1 rounded-full w-fit mb-2">Best next step</div>}
              <p className={`font-semibold text-sm ${plan.popular ? "text-cream-300" : "text-clay-700"}`}>{plan.name}</p>
              <div className="flex items-end gap-1 mt-1 mb-2">
                <span className="font-display text-4xl font-bold">${plan.displayPrice}</span>
                {plan.displayPrice > 0 && <span className={`mb-1 text-xs ${plan.popular ? "text-ink-300" : "text-ink-500"}`}>{currency}/mo</span>}
              </div>
              {plan.priceNote && <p className={`-mt-1 mb-2 text-xs ${plan.popular ? "text-ink-300" : "text-ink-500"}`}>{plan.priceNote}</p>}
              {plan.key.startsWith("centre_") && (
                <div className="mb-3 rounded-xl border border-sage-200 bg-sage-50 px-3 py-2 text-xs leading-relaxed text-sage-900">
                  <p className="font-semibold"><CentreTrialWords capital />, no card needed</p>
                  {centreOffer?.founding.spotsLeft !== 0 && (
                    <p className="mt-0.5">
                      Founding centres then pay {100 - (centreOffer?.founding.discountPercent ?? 50)}% for their first {centreOffer?.founding.discountMonths ?? 3} paid months
                      {typeof centreOffer?.founding.spotsLeft === "number" ? ` (${centreOffer.founding.spotsLeft} of ${centreOffer.founding.totalSpots} spots left)` : ""}.
                    </p>
                  )}
                </div>
              )}
              <p className={`text-xs mb-4 ${plan.popular ? "text-cream-300" : "text-ink-500"}`}>{plan.stories}</p>
              {LEADER_PUSH_ON && plan.key === "educator" && centreLine && (
                <p className={`-mt-2 mb-4 text-xs leading-relaxed ${plan.popular ? "text-cream-300" : "text-sage-800"}`} data-testid="billing-centre-line">
                  {BILLING_CENTRE_LINE}{" "}
                  <Link href={centreLine.href} onClick={() => trackEvent("billing_centre_line_tap", { plan: currentPlan })} className="font-semibold underline underline-offset-2">
                    Send a story to my leader
                  </Link>
                </p>
              )}
              <p className={`mb-4 text-xs leading-relaxed ${plan.popular ? "text-ink-300" : "text-ink-600"}`}>{plan.description}</p>
              <ul className="space-y-2 flex-1 mb-5">
                {plan.features.map(f => (
                  <li key={f} className="flex items-start gap-2 text-xs">
                    <Check className={`w-3.5 h-3.5 mt-0.5 flex-shrink-0 ${plan.popular ? "text-cream-400" : "text-sage-500"}`} />
                    <span className={plan.popular ? "text-ink-200" : "text-ink-700"}>{f}</span>
                  </li>
                ))}
              </ul>
              <div className={`mb-5 rounded-2xl border p-3 ${plan.popular ? "border-ink-700 bg-ink-800/60" : "border-clay-100 bg-cream-50"}`}>
                <p className={`mb-2 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider ${plan.popular ? "text-cream-300" : "text-clay-700"}`}>
                  <ShieldCheck className="h-3.5 w-3.5" /> Solves
                </p>
                <p className={`mb-2 text-xs leading-relaxed ${plan.popular ? "text-ink-300" : "text-ink-600"}`}>{plan.buyer}</p>
                <ul className="space-y-1.5">
                  {plan.painSolved.slice(0, 1).map((pain) => (
                    <li key={pain} className={`text-xs leading-relaxed ${plan.popular ? "text-ink-300" : "text-ink-600"}`}>{pain}</li>
                  ))}
                </ul>
              </div>
              <button onClick={() => !isCurrent && isPaidChoice && handlePlanUpgrade(plan.key)} disabled={isCurrent || planLoading || plan.key === "free"}
                className={`py-2.5 rounded-xl font-semibold text-xs transition-all ${
                  isCurrent ? "bg-cream-100 text-clay-700 cursor-default" :
                  plan.popular ? "bg-cream-300 hover:bg-cream-200 text-ink-900" :
                  plan.key === "free" ? "bg-ink-100 text-ink-500 cursor-default" : "btn-secondary"
                }`}>
                {planLoading ? <Loader2 className="w-4 h-4 animate-spin mx-auto" /> :
                  isCurrent ? "Current plan" :
                  plan.key === "free" ? "Included" :
                  appStore ? "How to change plan" :
                  currentPlan !== "free" && canSwitchInApp ? (planRank(plan.key) > planRank(currentPlan) ? `Upgrade to ${plan.name}` : `Switch to ${plan.name}`) :
                  currentPlan !== "free" ? (billingBlocked || billingPastDue ? "Update card first" : "Ask us to switch") :
                  `Upgrade to ${plan.name}`}
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}
