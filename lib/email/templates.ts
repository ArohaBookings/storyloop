import { ACTIVATION_OFFER_LABEL, EMAIL_REPLY_TO, SITE_URL } from "./config";
import { WINBACK_CLAIM_DAYS, WINBACK_LABEL } from "@/lib/offers";
import { unsubscribeUrl } from "./unsubscribe";
import { renderProMonthOfferEmail } from "./offer-email";

export type LifecycleEmailType =
  | "welcome"
  | "no_first_story"
  | "first_story_created"
  | "two_free_stories_used"
  | "free_limit_reached"
  | "paid_no_usage_checkin"
  | "weekly_value"
  | "feedback_request"
  | "family_pack_prompt"
  | "centre_planning_prompt"
  | "story_quality_upgrade"
  // Billing + retention lifecycle. These are transactional or save-the-customer
  // moments, not marketing, and were the biggest gap in the old set: a paying
  // educator could go quiet, get charged, and cancel without hearing from us once.
  | "trial_ending"
  | "payment_succeeded"
  | "payment_failed"
  // Stripe's FINAL retry failed. Keyed separately from payment_failed, which
  // is keyed on the invoice and would otherwise swallow this second notice.
  | "payment_failed_final"
  // They clicked cancel in the billing portal. Access runs to the end of the
  // period, so this is the one moment a change of heart costs them nothing.
  | "cancellation_scheduled"
  // Opened Stripe Checkout, left without starting the trial.
  | "checkout_abandoned"
  | "subscription_cancelled"
  | "winback_offer"
  | "went_quiet"
  // Not using it: three practical tips, no offer (lib/email/brain.ts usageSegment).
  | "usage_tips"
  | "referral_earned"
  | "referral_joined"
  | "referral_invite"
  // "Pro free for a month", sent once to free educators. See lib/offers.ts.
  | "pro_month_offer";

type TemplateInput = {
  type: LifecycleEmailType;
  userId: string;
  recipient: string;
  name?: string | null;
  relatedStoryId?: string | null;
  /** Optional billing/referral context. Rendering must never depend on it. */
  context?: {
    amountLabel?: string;
    planLabel?: string;
    renewsOn?: string;
    /** When a scheduled cancellation takes effect. */
    endsOn?: string;
    trialEndsOn?: string;
    /** The subscription ended because a no-card free month ran out. */
    trialLapsed?: boolean;
    /** A centre's free month (no card asked for up front). */
    centreTrial?: boolean;
    /** trial_ending: the free week was started in the iPhone app, so Apple charges for it and only Apple can stop it. */
    appStore?: boolean;
    /** trial_ending: a referral made the first month after the trial free. */
    firstMonthFree?: boolean;
    /** trial_ending with firstMonthFree: the date of the first real charge. */
    firstChargeOn?: string;
    /** trial_ending: the early-educator offer discounts this many first paid months… */
    discountedMonths?: number;
    /** …by this much (lib/activation-offer.ts). */
    discountPercent?: number;
    /** Whether a card is on file; null when Stripe could not say. */
    cardOnFile?: boolean | null;
    storiesThisMonth?: number;
    hoursSaved?: number;
    referralCode?: string;
    referralsEarned?: number;
    creditLabel?: string;
    /** referral_joined: whether the referrer pays now, so the credit comes off an invoice rather than waiting. */
    referrerPaying?: boolean;
    /** winback_offer: the last day to claim, from the account's offer grant. */
    offerExpires?: string;
    offerCode?: string;
    /** checkout_abandoned: the trial length that checkout offered, when known. */
    trialDays?: number;
    /**
     * checkout_abandoned, a centre: how long a centre that starts now is free
     * (lib/centre-offer.ts centreTrialWords), because restarting from the email
     * gives today's terms, not those of the checkout that was left.
     */
    centreTrialWords?: string;
    /** pro_month_offer: the last day to claim, the charge date if started today, and prices. */
    claimBy?: string;
    firstChargeIfToday?: string;
    proPrice?: { NZD: number; AUD: number };
    educatorPrice?: { NZD: number; AUD: number };
  };
};

export type RenderedEmail = {
  emailType: LifecycleEmailType;
  subject: string;
  html: string;
  text: string;
  marketing: boolean;
  ctaUrl: string;
};

export function esc(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function url(path: string, campaign: LifecycleEmailType) {
  // A signed-out reader of an app link (/billing, /generate) is sent to sign in
  // and brought back by the app itself (lib/auth/login-redirect.ts), so links
  // go straight to the page.
  const separator = path.includes("?") ? "&" : "?";
  return `${SITE_URL}${path}${separator}utm_source=storyloop_email&utm_medium=lifecycle&utm_campaign=${campaign}`;
}

function firstName(name?: string | null) {
  const trimmed = name?.trim();
  return trimmed ? trimmed.split(/\s+/)[0] : "there";
}

export function layout({
  title,
  preview,
  body,
  cta,
  ctaUrl,
  secondary,
  unsubscribe,
}: {
  title: string;
  preview: string;
  body: string;
  /** The button and where it goes. Left out when there is nothing to press (lib/email/plain.ts). */
  cta?: string;
  ctaUrl?: string;
  secondary?: string;
  unsubscribe?: string;
}) {
  const footer = unsubscribe
    ? `<p style="margin:16px 0 0;font-size:12px;line-height:1.6;color:#8a817c;">You can <a href="${unsubscribe}" style="color:#7a4f34;">unsubscribe from product tips</a>. Transactional account emails may still be sent.</p>`
    : "";

  return `<!doctype html>
<html lang="en">
  <head>
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <meta http-equiv="Content-Type" content="text/html; charset=UTF-8" />
    <meta name="color-scheme" content="light dark" />
    <meta name="supported-color-schemes" content="light dark" />
    <title>${esc(title)}</title>
    <style>
      :root { color-scheme: light dark; supported-color-schemes: light dark; }
      a { text-decoration: none; }
      @media (prefers-color-scheme: dark) {
        .sl-bg { background:#17130f !important; }
        .sl-card { background:#241f1b !important; border-color:#3a332c !important; box-shadow:none !important; }
        .sl-header { background:#2a231e !important; border-bottom-color:#3a332c !important; }
        .sl-eyebrow { color:#dcab80 !important; }
        .sl-title { color:#f5ede3 !important; }
        .sl-body, .sl-body > p:not(.sl-callout) { color:#e7ded3 !important; }
        .sl-body a { color:#e7a976 !important; }
        .sl-callout { background:#2c251e !important; color:#f0e7dc !important; }
        .sl-callout strong { color:#f7efe4 !important; }
        .sl-footer { background:#201b17 !important; border-top-color:#3a332c !important; }
        .sl-footer p, .sl-footer { color:#a99f95 !important; }
        .sl-footer a { color:#e7a976 !important; }
        .sl-btn { background:#b3774c !important; }
        .sl-btn a { color:#1b1611 !important; }
      }
      /* Outlook (windows/web/mobile) signals dark mode with these attributes
         rather than prefers-color-scheme, so the same overrides are repeated. */
      [data-ogsc] .sl-bg { background:#17130f !important; }
      [data-ogsc] .sl-card { background:#241f1b !important; border-color:#3a332c !important; }
      [data-ogsc] .sl-header { background:#2a231e !important; }
      [data-ogsc] .sl-eyebrow { color:#dcab80 !important; }
      [data-ogsc] .sl-title { color:#f5ede3 !important; }
      [data-ogsc] .sl-body, [data-ogsc] .sl-body p { color:#e7ded3 !important; }
      [data-ogsc] .sl-body a { color:#e7a976 !important; }
      [data-ogsc] .sl-footer, [data-ogsc] .sl-footer p { color:#a99f95 !important; }
      [data-ogsc] .sl-footer a { color:#e7a976 !important; }
      @media only screen and (max-width:480px) {
        .sl-pad { padding:22px !important; }
        .sl-title { font-size:24px !important; }
      }
    </style>
  </head>
  <body class="sl-bg" style="margin:0;background:#f8f1e7;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Inter,Manrope,Arial,sans-serif;color:#24201d;">
    <div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;">${esc(preview)}</div>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="#f8f1e7" class="sl-bg" style="background:#f8f1e7;padding:28px 12px;">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="#fffdf8" class="sl-card" style="max-width:640px;background:#fffdf8;border:1px solid #eadbcc;border-radius:28px;overflow:hidden;box-shadow:0 18px 45px rgba(64,43,31,.08);">
            <tr>
              <td class="sl-header sl-pad" style="padding:28px 28px 18px;border-bottom:1px solid #efe3d7;background:linear-gradient(135deg,#fffaf1,#f4eadf);">
                <img src="${SITE_URL}/images/logo-email.png" width="40" height="40" alt="StoryLoop" style="display:block;width:40px;height:40px;border:0;outline:none;text-decoration:none;margin:0 0 12px;border-radius:9px;" />
                <p class="sl-eyebrow" style="margin:0 0 6px;font-size:11px;letter-spacing:.16em;text-transform:uppercase;font-weight:800;color:#9a6b46;">StoryLoop</p>
                <h1 class="sl-title" style="margin:0;font-family:Georgia,serif;font-size:30px;line-height:1.1;color:#1f1b18;">${esc(title)}</h1>
              </td>
            </tr>
            <tr>
              <td class="sl-pad" style="padding:28px;">
                <div class="sl-body" style="font-size:15px;line-height:1.72;color:#3a332f;">${body}</div>
                ${cta ? `<table role="presentation" cellpadding="0" cellspacing="0" style="margin-top:24px;">
                  <tr>
                    <td class="sl-btn" style="border-radius:999px;background:#7a4f34;">
                      <a href="${ctaUrl}" style="display:inline-block;padding:13px 22px;border-radius:999px;color:#fffaf1;text-decoration:none;font-size:14px;font-weight:800;">${esc(cta)}</a>
                    </td>
                  </tr>
                </table>` : ""}
                <div class="sl-body">${secondary ?? ""}</div>
              </td>
            </tr>
            <tr>
              <td class="sl-footer sl-pad" style="padding:22px 28px;background:#fbf6ee;border-top:1px solid #efe3d7;">
                <p style="margin:0;font-size:12px;line-height:1.6;color:#6f6660;">StoryLoop by Aria Care. Questions? Email Leo at <a href="mailto:${esc(EMAIL_REPLY_TO)}" style="color:#7a4f34;text-decoration:underline;">${esc(EMAIL_REPLY_TO)}</a>, or just reply to this email.</p>
                ${footer}
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;
}

function plain({
  title,
  lines,
  cta,
  ctaUrl,
  unsubscribe,
}: {
  title: string;
  lines: string[];
  cta: string;
  ctaUrl: string;
  unsubscribe?: string;
}) {
  return [
    title,
    "",
    ...lines,
    "",
    `${cta}: ${ctaUrl}`,
    "",
    `Questions? Email Leo at ${EMAIL_REPLY_TO}, or just reply to this email.`,
    unsubscribe ? `Unsubscribe from product tips: ${unsubscribe}` : "",
  ]
    .filter(Boolean)
    .join("\n");
}

export function renderLifecycleEmail(input: TemplateInput): RenderedEmail {
  const name = firstName(input.name);
  const unsubscribe = unsubscribeUrl(input.userId, input.recipient);
  const ctx = input.context ?? {};

  const templates: Record<LifecycleEmailType, () => RenderedEmail> = {
    welcome: () => {
      const ctaUrl = url("/generate", "welcome");
      const subject = "Welcome to StoryLoop: create your first story";
      const lines = [
        `Hi ${name}, thanks for joining StoryLoop.`,
        "The fastest way to test it is simple: paste 3-5 rough bullet points, record a quick voice note, or take a photo of the notes you wrote on paper, from one real observation.",
        "You have 3 free stories to try this month.",
      ];
      return {
        emailType: "welcome",
        subject,
        marketing: false,
        ctaUrl,
        html: layout({
          title: "Create your first StoryLoop story",
          preview: "Paste a few rough notes, say them, or photograph them.",
          cta: "Create your first story",
          ctaUrl,
          body: `<p>Hi ${esc(name)}, thanks for joining StoryLoop.</p><p>The fastest way to test it is simple: <strong>paste 3-5 rough bullet points</strong>, record a quick voice note, or take a photo of the notes you wrote on paper, from one real observation.</p><p>You have <strong>3 free stories</strong> to try this month.</p>`,
        }),
        text: plain({ title: subject, lines, cta: "Create your first story", ctaUrl }),
      };
    },
    no_first_story: () => {
      const ctaUrl = url("/generate?welcome=1", "no_first_story");
      const subject = "Need help creating your first StoryLoop story?";
      const sample =
        "Lily built a tall block tower beside Amara. When it fell twice, she paused, moved the wider blocks to the bottom, and asked Amara to hold the base. When it stayed upright, Lily smiled and said, \"It stayed!\"";
      const lines = [
        "The easiest way to test StoryLoop is with one real observation.",
        `Try this style of input: "${sample}"`,
        "Paste something similar and StoryLoop will shape the first draft.",
      ];
      return {
        emailType: "no_first_story",
        subject,
        marketing: true,
        ctaUrl,
        html: layout({
          title: "Try one real observation",
          preview: "A quick example you can paste into StoryLoop.",
          cta: "Try your first story",
          ctaUrl,
          unsubscribe,
          body: `<p>The easiest way to test StoryLoop is with one real observation.</p><div style="margin:18px 0;padding:16px;border-left:4px solid #a87851;background:#fff8eb;border-radius:14px;color:#3a332f;">${esc(sample)}</div><p>Paste something similar and StoryLoop will shape the first draft.</p>`,
        }),
        text: plain({ title: subject, lines, cta: "Try your first story", ctaUrl, unsubscribe }),
      };
    },
    first_story_created: () => {
      const ctaUrl = url("/generate", "first_story_created");
      const feedbackUrl = url("/feedback?category=story_quality", "first_story_created");
      const subject = "How did your first StoryLoop story feel?";
      const feedbackButtons = `<p style="margin:18px 0 0;font-size:13px;line-height:1.6;color:#6f6660;">Was the draft useful, nearly there, or off? <a href="${feedbackUrl}" style="color:#7a4f34;font-weight:800;">Send one line of feedback</a>.</p>`;
      const lines = [
        "You created your first StoryLoop draft.",
        "Did it sound like something you would actually edit/use, or did anything feel off?",
        `Send feedback: ${feedbackUrl}`,
        "Or create another story while the workflow is fresh.",
      ];
      return {
        emailType: "first_story_created",
        subject,
        marketing: true,
        ctaUrl,
        html: layout({
          title: "How did that first draft feel?",
          preview: "One quick feedback question.",
          cta: "Create another story",
          ctaUrl,
          unsubscribe,
          secondary: feedbackButtons,
          body: `<p>You created your first StoryLoop draft.</p><p><strong>Did it sound like something you would actually edit/use, or did anything feel off?</strong></p><p>Reply with one line, or create another story while the workflow is fresh.</p>`,
        }),
        text: plain({ title: subject, lines, cta: "Create another story", ctaUrl, unsubscribe }),
      };
    },
    two_free_stories_used: () => {
      const ctaUrl = url("/billing?offer=activation", "two_free_stories_used");
      const finalStoryUrl = url("/generate", "two_free_stories_used");
      const subject = "One free StoryLoop story left";
      const lines = [
        "You've turned two quick observations into learning stories that are ready to share. That's the slow part of the week mostly handled.",
        "You have one free story left this month. Educator unlocks unlimited stories so documentation stops being the thing you dread. Educator Pro adds family messages, translation, and a learning thread for each child.",
        `As an early educator, you get ${ACTIVATION_OFFER_LABEL} of Educator or Educator Pro through this link.`,
        `Or create your final free story first: ${finalStoryUrl}`,
      ];
      return {
        emailType: "two_free_stories_used",
        subject,
        marketing: true,
        ctaUrl,
        html: layout({
          title: "You have 1 free story left",
          preview: `Early-educator offer: ${ACTIVATION_OFFER_LABEL}, if StoryLoop is helping.`,
          cta: `Upgrade: ${ACTIVATION_OFFER_LABEL}`,
          ctaUrl,
          unsubscribe,
          secondary: `<p style="margin:18px 0 0;font-size:13px;line-height:1.6;color:#6f6660;">Not ready yet? <a href="${finalStoryUrl}" style="color:#7a4f34;font-weight:800;">Create your final free story first</a>.</p>`,
          body: `<p>You've turned two quick observations into learning stories that are ready to share. That's <strong>the slow part of the week mostly handled</strong>.</p><p>You have <strong>one free story left</strong> this month. <strong>Educator</strong> unlocks unlimited stories so documentation stops being the thing you dread. <strong>Educator Pro</strong> adds family messages, translation, and a learning thread for each child.</p><p class="sl-callout" style="padding:12px 14px;border-radius:14px;background:#f2efe5;color:#51453d;"><strong>Early-educator offer:</strong> ${esc(ACTIVATION_OFFER_LABEL)} of Educator or Educator Pro, after your free trial.</p>`,
        }),
        text: plain({ title: subject, lines, cta: `Upgrade: ${ACTIVATION_OFFER_LABEL}`, ctaUrl, unsubscribe }),
      };
    },
    free_limit_reached: () => {
      const ctaUrl = url("/billing?offer=activation", "free_limit_reached");
      const subject = "Your free stories are used: keep the time back";
      const lines = [
        "You've used your 3 free StoryLoop stories this month. If each one saved you even fifteen minutes, that's your documentation backlog starting to clear.",
        "Upgrade for unlimited stories that sound like you wrote them, with Te Whāriki and EYLF links, child voice, dispositions, and practical next steps built in.",
        `As an early educator, you get ${ACTIVATION_OFFER_LABEL} of Educator or Educator Pro.`,
      ];
      return {
        emailType: "free_limit_reached",
        subject,
        marketing: true,
        ctaUrl,
        html: layout({
          title: "Keep the time back",
          preview: "Your 3 free stories are used this month. Upgrade for unlimited.",
          cta: `Upgrade: ${ACTIVATION_OFFER_LABEL}`,
          ctaUrl,
          unsubscribe,
          body: `<p>You've used your <strong>3 free StoryLoop stories</strong> this month. If each one saved you even fifteen minutes, that's your <strong>documentation backlog starting to clear</strong>.</p><p>Upgrade for unlimited stories that sound like you wrote them, with Te Whāriki and EYLF links, child voice, dispositions, and practical next steps built in.</p><p class="sl-callout" style="padding:12px 14px;border-radius:14px;background:#f2efe5;color:#51453d;"><strong>Early-educator offer:</strong> ${esc(ACTIVATION_OFFER_LABEL)} of Educator or Educator Pro, after your free trial.</p>`,
        }),
        text: plain({ title: subject, lines, cta: "Upgrade StoryLoop", ctaUrl, unsubscribe }),
      };
    },
    paid_no_usage_checkin: () => {
      const ctaUrl = url("/generate", "paid_no_usage_checkin");
      const subject = "Quick check-in from StoryLoop";
      const lines = [
        "Just checking in to see how you are finding StoryLoop so far.",
        "The quickest test is still one real observation: paste it in, generate a draft, then edit the parts that need your voice.",
        "If anything feels confusing or missing, reply and tell me.",
      ];
      return {
        emailType: "paid_no_usage_checkin",
        subject,
        marketing: true,
        ctaUrl,
        html: layout({
          title: "Quick StoryLoop check-in",
          preview: "A short note to help you get value from your plan.",
          cta: "Create a story",
          ctaUrl,
          unsubscribe,
          body: `<p>Just checking in to see how you are finding StoryLoop so far.</p><p>The quickest test is still one real observation: paste it in, generate a draft, then edit the parts that need your voice.</p><p>If anything feels confusing or missing, reply and tell me.</p>`,
        }),
        text: plain({ title: subject, lines, cta: "Create a story", ctaUrl, unsubscribe }),
      };
    },
    weekly_value: () => {
      const ctaUrl = url("/generate", "weekly_value");
      const subject = "One observation you could turn into a story this week";
      const sample =
        "During water play, a child tested which cups sank or floated, then changed their plan and explained the idea to another child.";
      const lines = [
        "This week's quick StoryLoop prompt:",
        sample,
        "Paste one moment like this, choose EYLF or Te Whāriki, and let StoryLoop give you a draft to edit.",
      ];
      return {
        emailType: "weekly_value",
        subject,
        marketing: true,
        ctaUrl,
        html: layout({
          title: "A quick story idea for this week",
          preview: "One observation prompt you can use now.",
          cta: "Create a story",
          ctaUrl,
          unsubscribe,
          body: `<p>This week's quick StoryLoop prompt:</p><div style="margin:18px 0;padding:16px;border-left:4px solid #5c7e3d;background:#f2f6ec;border-radius:14px;color:#3a332f;">${esc(sample)}</div><p>Paste one moment like this, choose EYLF or Te Whāriki, and let StoryLoop give you a draft to edit.</p>`,
        }),
        text: plain({ title: subject, lines, cta: "Create a story", ctaUrl, unsubscribe }),
      };
    },
    feedback_request: () => {
      const ctaUrl = url("/feedback?category=feature_request", "feedback_request");
      const subject = "What would make StoryLoop worth keeping?";
      const lines = [
        "You have used StoryLoop enough to know what helps and what still gets in the way.",
        "Tell us the exact thing that would save you the most time: story quality, family communication, backlog, planning, mobile flow, billing, or something else.",
        "We read every reply ourselves, and it shapes what we build next.",
      ];
      return {
        emailType: "feedback_request",
        subject,
        marketing: true,
        ctaUrl,
        html: layout({
          title: "What should StoryLoop fix next?",
          preview: "We read every reply ourselves.",
          cta: "Send feedback",
          ctaUrl,
          unsubscribe,
          body: `<p>You have used StoryLoop enough to know what helps and what still gets in the way.</p><p>Tell us the exact thing that would save you the most time: story quality, family communication, backlog, planning, mobile flow, billing, or something else.</p><p>We read every reply ourselves, and it shapes what we build next.</p>`,
        }),
        text: plain({ title: subject, lines, cta: "Send feedback", ctaUrl, unsubscribe }),
      };
    },
    family_pack_prompt: () => {
      const ctaUrl = url("/generate", "family_pack_prompt");
      const subject = "A faster way to turn a story into a family message";
      const lines = [
        "A common time sink is rewriting an educator story so families can quickly understand it.",
        "StoryLoop now gives paid educators a Family Connection Pack: a shorter message, family question, home link, photo caption, and handover note from the saved story.",
        "Create or open a story, then use Family Pack beside the draft.",
      ];
      return {
        emailType: "family_pack_prompt",
        subject,
        marketing: true,
        ctaUrl,
        html: layout({
          title: "Family messages without rewriting the whole story",
          preview: "Use a saved story to create a family-ready pack.",
          cta: "Create a story",
          ctaUrl,
          unsubscribe,
          body: `<p>A common time sink is rewriting an educator story so families can quickly understand it.</p><p>StoryLoop now gives paid educators a <strong>Family Connection Pack</strong>: a shorter message, family question, home link, photo caption, and handover note from the saved story.</p><p>Create or open a story, then use Family Pack beside the draft.</p>`,
        }),
        text: plain({ title: subject, lines, cta: "Create a story", ctaUrl, unsubscribe }),
      };
    },
    centre_planning_prompt: () => {
      const ctaUrl = url("/planning", "centre_planning_prompt");
      const subject = "Turn recent stories into a room planning brief";
      const lines = [
        "Centre plans now include Room Planning Briefs.",
        "StoryLoop reviews recent story evidence and suggests emerging interests, environment ideas, intentional teaching moves, family partnership prompts, and team reflection questions.",
        "It is built for weekly planning conversations, not extra paperwork.",
      ];
      return {
        emailType: "centre_planning_prompt",
        subject,
        marketing: true,
        ctaUrl,
        html: layout({
          title: "A planning brief from the stories already written",
          preview: "Use recent learning stories to support the next team conversation.",
          cta: "Open planning brief",
          ctaUrl,
          unsubscribe,
          body: `<p>Centre plans now include <strong>Room Planning Briefs</strong>.</p><p>StoryLoop reviews recent story evidence and suggests emerging interests, environment ideas, intentional teaching moves, family partnership prompts, and team reflection questions.</p><p>It is built for weekly planning conversations, not extra paperwork.</p>`,
        }),
        text: plain({ title: subject, lines, cta: "Open planning brief", ctaUrl, unsubscribe }),
      };
    },
    story_quality_upgrade: () => {
      const ctaUrl = url("/generate", "story_quality_upgrade");
      const subject = "We just made your StoryLoop learning stories noticeably better";
      const lines = [
        `Hi ${name}, a short and honest note.`,
        "You were one of the first educators to use StoryLoop, and some of your early drafts came out flatter and more generic than the moment you actually described. That is on us, not on your observations.",
        "We have rebuilt the part of StoryLoop that writes your stories. Drafts now read like a thoughtful educator wrote them: they tidy your rough notes into real prose, stay specific to the child in front of you, and respect the tone and depth you choose.",
        "If you have a spare minute, open one of your observations and generate it again. We think you will see the difference straight away.",
        "Thank you for giving StoryLoop an early go. Reply any time and it reaches a real person.",
      ];
      return {
        emailType: "story_quality_upgrade",
        subject,
        // A tip about the writer, so it carries the unsubscribe link (3 Nov 2026).
        marketing: true,
        ctaUrl,
        html: layout({
          title: "Your learning stories just got a serious upgrade",
          preview: "We rebuilt the StoryLoop writer. Your stories now read like a real educator wrote them.",
          cta: "See the difference",
          ctaUrl,
          unsubscribe,
          secondary: `<p style="margin:18px 0 0;font-size:13px;line-height:1.6;color:#6f6660;">Nothing you saved was changed or deleted. This only affects new stories you generate from here.</p>`,
          body: `<p>Hi ${esc(name)}, a short and honest note.</p><p>You were one of the first educators to use StoryLoop, and some of your early drafts came out <strong>flatter and more generic</strong> than the moment you actually described. That is on us, not on your observations.</p><p>We have rebuilt the part of StoryLoop that writes your stories. Drafts now read like a thoughtful educator wrote them: they <strong>tidy your rough notes into real prose</strong>, stay <strong>specific to the child</strong> in front of you, and respect the tone and depth you choose.</p><p>If you have a spare minute, open one of your observations and generate it again. We think you will see the difference straight away.</p><p>Thank you for giving StoryLoop an early go.</p>`,
        }),
        text: plain({ title: subject, lines, cta: "See the difference", ctaUrl, unsubscribe }),
      };
    },

    // ---------------------------------------------------------------------
    // Billing + retention lifecycle
    // ---------------------------------------------------------------------

    // Sent BEFORE the first charge. Being surprised by a payment is one of the
    // fastest ways to lose trust, and a silent charge is a cancellation waiting
    // to happen.
    trial_ending: () => {
      // A centre's free month with no card behind it: nothing will be taken,
      // it simply ends unless they add one. Said plainly, both ways.
      if (ctx.centreTrial && ctx.cardOnFile !== true) {
        const ctaUrl = url("/billing", "trial_ending");
        const when = ctx.trialEndsOn ? `on ${ctx.trialEndsOn}` : "soon";
        const subject = `Your centre's free period ends ${when}`;
        const unsure = ctx.cardOnFile === null;
        const lines = [
          `Hi ${name}, your centre's free period of StoryLoop ends ${when}.`,
          unsure
            ? "If you have already added a card, you do not need to do anything. If not, add one from Billing to keep your team going."
            : "To keep your team going, add a card from Billing. It takes about a minute.",
          "If you would rather not, you do not need to do anything. It simply ends, nothing is charged, and every story your team wrote stays yours.",
        ];
        return {
          emailType: "trial_ending",
          subject,
          marketing: false,
          ctaUrl,
          html: layout({
            title: `Your free period ends ${esc(when)}`,
            preview: "Add a card to keep your team going. Nothing is charged otherwise.",
            cta: "Add a card",
            ctaUrl,
            secondary: `<p style="margin:18px 0 0;font-size:13px;line-height:1.6;color:#6f6660;">Not the right time? Do nothing, and nothing is charged. Everything your team wrote stays yours.</p>`,
            body: `<p>Hi ${esc(name)}, your centre's free period of StoryLoop ends <strong>${esc(when)}</strong>.</p><p>${esc(lines[1])}</p><p>If you would rather not, you do not need to do anything. It simply ends, <strong>nothing is charged</strong>, and every story your team wrote stays yours.</p>`,
          }),
          text: plain({ title: subject, lines, cta: "Add a card", ctaUrl }),
        };
      }
      if (ctx.appStore) {
        const ctaUrl = url("/generate", "trial_ending");
        const when = ctx.trialEndsOn ? `on ${ctx.trialEndsOn}` : "soon";
        const plan = ctx.planLabel ?? "your plan";
        const subject = `Your StoryLoop free week ends ${when}`;
        const lines = [
          `Hi ${name}, a quick heads-up so nothing is a surprise.`,
          `Your free week of ${plan} ends ${when}. Apple takes your first payment then, or up to a day before.`,
          "If StoryLoop is not right for you, stop it in Settings on your iPhone: tap your name, then Subscriptions. Do it at least a day before your free week ends and you will not be charged.",
        ];
        return {
          emailType: "trial_ending",
          subject,
          marketing: false,
          ctaUrl,
          html: layout({
            title: `Your free week ends ${esc(when)}`,
            preview: "Nothing to do if you want to keep going.",
            cta: "Write a story",
            ctaUrl,
            secondary: `<p style="margin:18px 0 0;font-size:13px;line-height:1.6;color:#6f6660;">Nothing to do if you want to keep going. Everything you have written stays yours either way.</p>`,
            body: lines.map((line) => `<p>${esc(line)}</p>`).join(""),
          }),
          text: plain({ title: subject, lines, cta: "Write a story", ctaUrl }),
        };
      }
      const ctaUrl = url("/billing", "trial_ending");
      const plan = ctx.planLabel ?? "your plan";
      const amount = ctx.amountLabel ?? "your plan price";
      // The real date when we have it; never a guessed "in 2 days".
      const when = ctx.trialEndsOn ? `on ${ctx.trialEndsOn}` : "soon";
      const subject = `Your StoryLoop trial ends ${when}`;
      const discounted = !ctx.firstMonthFree && ctx.discountedMonths && ctx.discountPercent
        ? `${ctx.discountPercent === 50 ? "half price" : `${ctx.discountPercent}% off`} for your first ${ctx.discountedMonths} months`
        : null;
      const firstPayment = ctx.firstMonthFree
        ? `Your free trial of ${plan} ends ${when}. Your first month after it is free too, thanks to the educator who referred you, so your first payment of ${amount} is ${ctx.firstChargeOn ? `on ${ctx.firstChargeOn}` : "a month after that"}.`
        : discounted
          ? `Your free trial of ${plan} ends ${when}, and your first payment will be taken then, at ${discounted}, as offered.`
          : `Your free trial of ${plan} ends ${when}, and your first payment of ${amount} will be taken then.`;
      const lines = [
        `Hi ${name}, a quick heads-up so nothing is a surprise.`,
        firstPayment,
        "If StoryLoop is not right for you, you can cancel in one click before then and you will not be charged.",
      ];
      return {
        emailType: "trial_ending",
        subject,
        marketing: false,
        ctaUrl,
        html: layout({
          title: `Your trial ends ${esc(when)}`,
          preview: ctx.firstMonthFree
            ? `Your first month is free too. First payment ${ctx.firstChargeOn ? `on ${esc(ctx.firstChargeOn)}` : "a month later"}.`
            : discounted
              ? `First payment ${esc(when)}, ${esc(discounted)}. Cancel any time before then.`
              : `First payment of ${esc(amount)}. Cancel any time before then.`,
          cta: "Manage billing",
          ctaUrl,
          secondary: `<p style="margin:18px 0 0;font-size:13px;line-height:1.6;color:#6f6660;">No action needed if you want to keep going. Everything you have written stays yours either way.</p>`,
          body: `<p>Hi ${esc(name)}, a quick heads-up so nothing is a surprise.</p><p>${esc(firstPayment)}</p><p>If StoryLoop is not right for you, you can cancel in one click before then and you will not be charged a cent.</p>`,
        }),
        text: plain({ title: subject, lines, cta: "Manage billing", ctaUrl }),
      };
    },

    // Receipt + genuine thank you. Reinforces the value they just paid for.
    payment_succeeded: () => {
      const ctaUrl = url("/generate", "payment_succeeded");
      const amount = ctx.amountLabel ?? "your subscription";
      const plan = ctx.planLabel ?? "StoryLoop";
      const renews = ctx.renewsOn;
      const stories = ctx.storiesThisMonth;
      const subject = "Thank you for using StoryLoop";
      const lines = [
        `Hi ${name}, your payment of ${amount} for ${plan} went through.`,
        stories ? `You wrote ${stories} learning stories this month.` : "Your unlimited stories are ready whenever you are.",
        renews ? `Your next payment is ${renews}.` : "",
        "Thank you for backing a small New Zealand product.",
      ].filter(Boolean);
      return {
        emailType: "payment_succeeded",
        subject,
        marketing: false,
        ctaUrl,
        html: layout({
          title: "Thank you for using StoryLoop",
          preview: `Payment received for ${esc(plan)}.`,
          cta: "Write a story",
          ctaUrl,
          // No pause or cancel links in email: those live on the Billing page
          // only, pause first (Leo, 10 Nov 2026). The footer carries his address.
          secondary: renews
            ? `<p style="margin:18px 0 0;font-size:13px;line-height:1.6;color:#6f6660;">Next payment: ${esc(renews)}. Your receipts are in Billing.</p>`
            : undefined,
          body: `<p>Hi ${esc(name)}, your payment of <strong>${esc(amount)}</strong> for ${esc(plan)} went through.</p>${
            stories
              ? `<p>You turned <strong>${stories} observations</strong> into finished learning stories this month. That is real evenings back.</p>`
              : `<p>Your stories are ready whenever you are.</p>`
          }<p>Thank you for backing a small New Zealand product. If anything is getting in your way, just reply to this email. It comes straight to us.</p>`,
        }),
        text: plain({ title: subject, lines, cta: "Write a story", ctaUrl }),
      };
    },

    // A failed card is silent churn if nobody tells them.
    payment_failed: () => {
      const ctaUrl = url("/billing", "payment_failed");
      const subject = "Your StoryLoop payment did not go through";
      const lines = [
        `Hi ${name}, your latest StoryLoop payment could not be processed.`,
        "This is almost always an expired card or a bank block, not a problem with your account.",
        "Updating your card takes about thirty seconds and everything carries on as normal.",
        "Your stories are safe and nothing has been deleted.",
      ];
      return {
        emailType: "payment_failed",
        subject,
        marketing: false,
        ctaUrl,
        html: layout({
          title: "Your payment did not go through",
          preview: "Usually an expired card. Takes 30 seconds to fix.",
          cta: "Update payment method",
          ctaUrl,
          secondary: `<p style="margin:18px 0 0;font-size:13px;line-height:1.6;color:#6f6660;">Your stories are safe. Nothing has been deleted and nothing will be.</p>`,
          body: `<p>Hi ${esc(name)}, your latest StoryLoop payment could not be processed.</p><p>This is almost always an <strong>expired card or a bank block</strong>, not a problem with your account. Updating your card takes about thirty seconds and everything carries on as normal.</p><p>If you would rather stop instead, that is completely fine. No need to reply; it will simply lapse.</p>`,
        }),
        text: plain({ title: subject, lines, cta: "Update payment method", ctaUrl }),
      };
    },

    // The last notice, sent only when Stripe has no retries left. It states
    // the real consequence from lib/billing-access.ts exactly: new stories stop,
    // everything already written stays viewable and editable. No guilt, no
    // countdown theatre, one button.
    payment_failed_final: () => {
      const ctaUrl = url("/billing", "payment_failed_final");
      const subject = "Your StoryLoop plan is paused until your card is updated";
      const lines = [
        `Hi ${name}, we tried your card a few times and it still did not go through, so your plan is paused.`,
        "You can still open, read and edit every story you have written.",
        "Creating new stories will start working again as soon as your card is updated.",
        "If you meant to stop, you do not need to do anything.",
      ];
      return {
        emailType: "payment_failed_final",
        subject,
        marketing: false,
        ctaUrl,
        html: layout({
          title: "Your plan is paused",
          preview: "Your stories are all still there. Update your card to keep writing.",
          cta: "Update payment method",
          ctaUrl,
          secondary: `<p style="margin:18px 0 0;font-size:13px;line-height:1.6;color:#6f6660;">If you meant to stop, you do not need to do anything, and your stories stay in your account.</p>`,
          body: `<p>Hi ${esc(name)}, we tried your card a few times and it still did not go through, so your StoryLoop plan is <strong>paused</strong>.</p><p><strong>Nothing is lost.</strong> You can still open, read and edit every story you have written.</p><p>Creating new stories starts working again the moment your card is updated. It is usually an expired card, and it takes about thirty seconds.</p>`,
        }),
        text: plain({ title: subject, lines, cta: "Update payment method", ctaUrl }),
      };
    },

    // Sent the moment someone cancels in the billing portal. Their plan keeps
    // working until the period ends, so undoing it costs nothing, and this is
    // the only point where a save is honest rather than a chase. It states the
    // real consequence exactly (lib/story-limits.ts, lib/billing-access.ts):
    // the account moves to Free, which keeps every saved story and allows three
    // new ones a month. No discount, no guilt, no pause we do not offer.
    cancellation_scheduled: () => {
      const ctaUrl = url("/billing", "cancellation_scheduled");
      const plan = ctx.planLabel ?? "your StoryLoop plan";
      const endsOn = ctx.endsOn;
      const until = endsOn ? `until ${endsOn}` : "until the end of your billing period";
      const subject = endsOn ? `Your StoryLoop plan ends on ${endsOn}` : "Your StoryLoop plan is set to end";
      const lines = [
        `Hi ${name}, you have cancelled ${plan}. You will not be charged again, and everything keeps working ${until}.`,
        "After that your account moves to the free plan. Every story you have written stays yours to open, edit and export, and you can still write 3 new stories a month.",
        `Changed your mind? You can keep your plan from Billing any time ${until}, and nothing changes.`,
        "If something about StoryLoop got in your way, reply and tell us. We read every one.",
      ];
      return {
        emailType: "cancellation_scheduled",
        subject,
        marketing: false,
        ctaUrl,
        html: layout({
          title: endsOn ? `Your plan ends on ${endsOn}` : "Your plan is set to end",
          preview: `Everything keeps working ${until}. Your stories stay yours.`,
          cta: "Keep my plan",
          ctaUrl,
          secondary: `<p style="margin:18px 0 0;font-size:13px;line-height:1.6;color:#6f6660;">Meant to cancel? You do not need to do anything. Thank you for giving StoryLoop a go.</p>`,
          body: `<p>Hi ${esc(name)}, you have cancelled ${esc(plan)}. You will not be charged again, and <strong>everything keeps working ${esc(until)}</strong>.</p><p>After that your account moves to the free plan. <strong>Every story you have written stays yours</strong> to open, edit and export, and you can still write 3 new stories a month.</p><p>Changed your mind? You can keep your plan from Billing any time ${esc(until)}, and nothing changes.</p><p>If something about StoryLoop got in your way, reply to this email and tell us. We read every single one.</p>`,
        }),
        text: plain({ title: subject, lines, cta: "Keep my plan", ctaUrl }),
      };
    },

    // Sent when the subscription has actually ended. It confirms, states what
    // the free plan keeps, and leaves the door open without pushing.
    subscription_cancelled: () => {
      // A centre's no-card free month ran out. Nothing was ever charged, so
      // this is written as the end of a trial, with the way back, not as a
      // cancellation.
      if (ctx.trialLapsed) {
        const ctaUrl = url("/billing", "subscription_cancelled");
        const subject = "Your centre's free period has ended";
        const lines = [
          `Hi ${name}, your centre's free trial of StoryLoop has ended. No card was added, so nothing was charged and nothing will be.`,
          "Your account is now on the free plan. Every story your team wrote stays yours to open, edit and export.",
          "If you would like to keep going as a centre, you can subscribe from Billing in a minute, and your team, profiles and history will be right where you left them.",
          "If the month did not work for your centre, reply and tell us why. We read every one, and it shapes what we build next.",
        ];
        return {
          emailType: "subscription_cancelled",
          subject,
          marketing: false,
          ctaUrl,
          html: layout({
            title: "Your centre's free period has ended",
            preview: "Nothing was charged. Your team's stories stay yours.",
            cta: "Keep StoryLoop for my centre",
            ctaUrl,
            secondary: `<p style="margin:18px 0 0;font-size:13px;line-height:1.6;color:#6f6660;">Not for you right now? No need to do anything. Thank you for trying StoryLoop with your team.</p>`,
            body: `<p>Hi ${esc(name)}, your centre's free trial of StoryLoop has ended. <strong>No card was added, so nothing was charged</strong> and nothing will be.</p><p>Your account is now on the free plan. <strong>Every story your team wrote stays yours</strong> to open, edit and export.</p><p>If you would like to keep going as a centre, you can subscribe from Billing in a minute, and your team, profiles and history will be right where you left them.</p><p>If the month did not work for your centre, reply and tell us why. We read every one, and it shapes what we build next.</p>`,
          }),
          text: plain({ title: subject, lines, cta: "Keep StoryLoop for my centre", ctaUrl }),
        };
      }
      const ctaUrl = url("/dashboard", "subscription_cancelled");
      const subject = "Your StoryLoop subscription has ended";
      const lines = [
        `Hi ${name}, your StoryLoop subscription has ended and you will not be charged again.`,
        "Your account is now on the free plan. Every story you have written stays yours to open, edit and export, and you can write 3 new stories a month.",
        "If you come back, your children's profiles and history will be right where you left them.",
        "If something about StoryLoop got in your way, just reply and tell us. We read every one.",
      ];
      return {
        emailType: "subscription_cancelled",
        subject,
        marketing: false,
        ctaUrl,
        html: layout({
          title: "Your subscription has ended",
          preview: "Your stories stay yours, and the free plan keeps working.",
          cta: "Open StoryLoop",
          ctaUrl,
          secondary: `<p style="margin:18px 0 0;font-size:13px;line-height:1.6;color:#6f6660;">Not coming back? No hard feelings at all. Thank you for giving StoryLoop a go.</p>`,
          body: `<p>Hi ${esc(name)}, your StoryLoop subscription has ended and you will not be charged again.</p><p>Your account is now on the free plan. <strong>Every story you have written stays yours</strong> to open, edit and export, and you can write 3 new stories a month.</p><p>If you come back, your children's profiles and history will be right where you left them.</p><p>And if something genuinely got in your way, reply to this email and tell us. We read every single one.</p>`,
        }),
        text: plain({ title: subject, lines, cta: "Open StoryLoop", ctaUrl }),
      };
    },

    // Sent a while AFTER cancelling, when the next term's documentation load is
    // starting to bite. A discount only works once the need has come back.
    //
    // The offer is the one checkout really applies: the first-month activation
    // coupon, which /api/stripe/checkout adds for ?offer=activation on a free
    // account (a cancelled subscription is back on Free). This email previously
    // promised "20% off your next month" with no coupon behind it, so anyone who
    // came back paid full price.
    pro_month_offer: () => {
      const ctaUrl = url("/offer/pro-month", "pro_month_offer");
      const email = renderProMonthOfferEmail({
        name: input.name ?? "",
        ctaUrl,
        unsubscribeUrl: unsubscribe,
        claimBy: ctx.claimBy ?? "the end of the month",
        firstChargeIfToday: ctx.firstChargeIfToday ?? "30 days after you start",
        pro: ctx.proPrice ?? { NZD: 33, AUD: 29 },
        educator: ctx.educatorPrice ?? { NZD: 21, AUD: 19 },
      });
      return { emailType: "pro_month_offer", subject: email.subject, marketing: true, ctaUrl, html: email.html, text: email.text };
    },

    // Half price for two months back (lib/offers.ts WINBACK_*), granted to
    // this account before the email is sent and applied at checkout from the
    // link. Every number here comes from the same constants checkout uses.
    winback_offer: () => {
      const ctaUrl = url("/billing?offer=winback", "winback_offer");
      const offer = WINBACK_LABEL;
      const until = ctx.offerExpires ? `until ${ctx.offerExpires}` : `for the next ${WINBACK_CLAIM_DAYS} days`;
      const subject = `${name}, ${offer} if you come back to StoryLoop`;
      const lines = [
        `Hi ${name}, StoryLoop has moved on since you left.`,
        "Stories keep the child's own words exactly, there is an assistant that rewrites any line you highlight, and each child's saved stories now draft their transition statement or end-of-year summary.",
        `If the documentation is piling up again, restart from this link and you get ${offer}, ${until}. No code needed. Your old stories are all still there.`,
        "No pressure either way.",
      ];
      return {
        emailType: "winback_offer",
        subject,
        marketing: true,
        ctaUrl,
        html: layout({
          title: "Come back at half price",
          preview: `${offer.charAt(0).toUpperCase() + offer.slice(1)}, ${until}.`,
          cta: "Restart StoryLoop",
          ctaUrl,
          unsubscribe,
          secondary: `<p style="margin:18px 0 0;font-size:13px;line-height:1.6;color:#6f6660;">The discount is applied at checkout when you restart from this email, ${esc(until)}. No code needed. Your plan is yours to change on the Billing page at any time.</p>`,
          body: `<p>Hi ${esc(name)}, StoryLoop has moved on since you left.</p><p>Stories keep <strong>the child's own words</strong> exactly as you wrote them, there is an assistant that rewrites any line you highlight, and each child's saved stories now draft their <strong>transition statement or end-of-year summary</strong> in one step.</p><p>If the documentation is piling up again, restart from this email and you get <strong>${esc(offer)}</strong>, ${esc(until)}. Your old stories are all still there.</p><p>No pressure either way, and thank you for having given it a go.</p>`,
        }),
        text: plain({ title: subject, lines, cta: "Restart StoryLoop", ctaUrl, unsubscribe }),
      };
    },

    // They chose a plan and left checkout before the trial started. Sent once,
    // about a day later. It restates the real terms (a 7-day trial, nothing
    // charged until it ends, cancel from Billing before then) and asks what
    // stopped them. No discount: rewarding abandonment teaches people to abandon.
    checkout_abandoned: () => {
      const ctaUrl = url(ctx.offerCode ? "/offer/pro-month" : "/billing", "checkout_abandoned");
      const plan = ctx.planLabel ?? "a StoryLoop plan";
      // The terms that checkout actually offered: a free month of Pro, a
      // centre's no-card month, or an individual trial. Never a guess.
      const terms = ctx.offerCode
        ? "It is your free month of Pro: nothing is charged for 30 days, and your plan is yours to change on the Billing page before then."
        : ctx.centreTrial
          ? `It is ${ctx.centreTrialWords ?? `${ctx.trialDays ?? 30} days free`} with no card needed. If you do not add one, it simply ends and nothing is charged.`
          : (ctx.trialDays ?? 7) > 0
            ? `It is a ${ctx.trialDays ?? 7}-day free trial. Nothing is charged until it ends, and your plan is yours to change on the Billing page before then.`
            : "Your plan is yours to change on the Billing page at any time.";
      const termsHtml = esc(terms);
      const subject = ctx.offerCode ? "Your free month of StoryLoop Pro has not started yet" : "Your StoryLoop trial has not started yet";
      const lines = [
        `Hi ${name}, you picked ${plan} but checkout was not finished, so nothing was charged and your trial has not started.`,
        terms,
        "If something stopped you, like the price, a card problem or a question about how it works, reply and tell us. We read every one.",
      ];
      const cta = ctx.offerCode ? "Start my free month" : "Start my free trial";
      return {
        emailType: "checkout_abandoned",
        subject,
        marketing: true,
        ctaUrl,
        html: layout({
          title: ctx.offerCode ? "Your free month has not started yet" : "Your trial has not started yet",
          preview: "Nothing was charged. It is still there when you want it.",
          cta,
          ctaUrl,
          unsubscribe,
          secondary: `<p style="margin:18px 0 0;font-size:13px;line-height:1.6;color:#6f6660;">Changed your mind? No need to do anything. Your free plan and your stories stay as they are.</p>`,
          body: `<p>Hi ${esc(name)}, you picked <strong>${esc(plan)}</strong> but checkout was not finished, so nothing was charged and your trial has not started.</p><p>${termsHtml}</p><p>If something stopped you, like the price, a card problem or a question about how it works, reply to this email and tell us. We read every one.</p>`,
        }),
        text: plain({ title: subject, lines, cta, ctaUrl, unsubscribe }),
      };
    },

    // Not using it at all (3 Nov 2026, Leo: "if they're not using it at all…
    // give them some tips"). Practical and short, with no offer: the offer
    // emails are for the people who are writing stories.
    usage_tips: () => {
      const ctaUrl = url("/generate", "usage_tips");
      const subject = "Three ways to get a learning story done in five minutes";
      const tips: Array<[string, string]> = [
        ["Talk instead of typing.", "Tap the microphone after a session and say what happened, the way you would tell a colleague. StoryLoop turns it into the draft."],
        ["Three lines is enough.", "Who it was, what they did, and anything they said. Their words stay exactly as you wrote them."],
        ["Write it on the day.", "A rough note while it is fresh beats a perfect one on Friday. Pick one moment, not the whole day."],
      ];
      const lines = [
        `Hi ${name}, if documentation has piled up again, here is how educators fit StoryLoop into a busy week:`,
        ...tips.map(([lead, rest], index) => `${index + 1}. ${lead} ${rest}`),
        "Pick one moment from this week and try it.",
      ];
      return {
        emailType: "usage_tips",
        subject,
        marketing: true,
        ctaUrl,
        html: layout({
          title: "A learning story in five minutes",
          preview: "Talk instead of typing, three lines is enough, and write it on the day.",
          cta: "Write one story",
          ctaUrl,
          unsubscribe,
          body: `<p>Hi ${esc(name)}, if documentation has piled up again, here is how educators fit StoryLoop into a busy week:</p><ol style="margin:0 0 16px;padding-left:20px;">${tips.map(([lead, rest]) => `<li style="margin:0 0 10px;"><strong>${esc(lead)}</strong> ${esc(rest)}</li>`).join("")}</ol><p>Pick one moment from this week and try it.</p>`,
        }),
        text: plain({ title: subject, lines, cta: "Write one story", ctaUrl, unsubscribe }),
      };
    },

    // The email that would have saved a heavy user who went quiet: heavy use, then silence.
    went_quiet: () => {
      const ctaUrl = url("/generate", "went_quiet");
      const stories = ctx.storiesThisMonth;
      const subject = "Still there?";
      const lines = [
        `Hi ${name}, you were writing a lot of stories and then it went quiet.`,
        "That usually means one of two things: you are caught up, or something got in the way.",
        "If you are caught up, brilliant. If something got in the way, reply and tell us what it was.",
      ];
      return {
        emailType: "went_quiet",
        subject,
        marketing: true,
        ctaUrl,
        html: layout({
          title: "Still there?",
          preview: "You were flying, then it went quiet.",
          cta: "Write one story",
          ctaUrl,
          unsubscribe,
          body: `<p>Hi ${esc(name)},</p>${
            stories
              ? `<p>You wrote <strong>${stories} learning stories</strong> and then it went quiet.</p>`
              : `<p>You were writing regularly, and then it went quiet.</p>`
          }<p>In our experience that means one of two things: you are <strong>caught up</strong> (in which case, brilliant, that was the point) or <strong>something got in the way</strong>.</p><p>If it is the second one, hit reply and tell us what it was. It goes straight to us and it genuinely changes what we build.</p>`,
        }),
        text: plain({ title: subject, lines, cta: "Write one story", ctaUrl, unsubscribe }),
      };
    },

    // ---------------------------------------------------------------------
    // Referral
    // ---------------------------------------------------------------------

    // Someone signed up with this educator's link (3 Nov 2026). Says exactly
    // what the reward is and when it lands, per lib/referrals.ts: a month (three
    // for a centre plan) once they pay, up to five, off the next invoice or
    // kept until the referrer starts a plan.
    referral_joined: () => {
      const ctaUrl = url("/support", "referral_joined");
      const subject = "An educator just joined StoryLoop with your link";
      const reward = ctx.referrerPaying
        ? "It comes straight off your next invoice."
        : "It is kept for you and used up as soon as you start a plan.";
      const lines = [
        `Hi ${name}, an educator just signed up to StoryLoop with your link.`,
        `When they start a paid plan you get a free month of StoryLoop, or three if it is a centre plan. ${reward}`,
        "Nothing for you to do. Thank you for passing it on.",
      ];
      return {
        emailType: "referral_joined",
        subject,
        marketing: false,
        ctaUrl,
        html: layout({
          title: "Someone joined with your link",
          preview: "When they start a paid plan, you get a free month.",
          cta: "See your referrals",
          ctaUrl,
          body: `<p>Hi ${esc(name)}, an educator just signed up to StoryLoop with your link.</p><p>When they start a paid plan you get <strong>a free month of StoryLoop</strong>, or three if it is a centre plan. ${esc(reward)}</p><p>Nothing for you to do. Thank you for passing it on; it genuinely matters at our size.</p>`,
        }),
        text: plain({ title: subject, lines, cta: "See your referrals", ctaUrl }),
      };
    },

    referral_earned: () => {
      const ctaUrl = url("/billing", "referral_earned");
      const credit = ctx.creditLabel ?? "a free month";
      const earned = ctx.referralsEarned ?? 1;
      const remaining = Math.max(0, 5 - earned);
      const subject = `You just earned ${credit}`;
      const lines = [
        `Hi ${name}, someone you referred just became a paying StoryLoop member.`,
        `${credit} has been credited to your account automatically. It comes off your next invoice.`,
        remaining > 0 ? `You can earn ${remaining} more free ${remaining === 1 ? "month" : "months"}.` : "That is all five free months earned. Thank you.",
      ];
      return {
        emailType: "referral_earned",
        subject,
        marketing: false,
        ctaUrl,
        html: layout({
          title: `You earned ${esc(credit)}`,
          preview: "Someone you referred just subscribed.",
          cta: "See your credit",
          ctaUrl,
          secondary: remaining > 0
            ? `<p style="margin:18px 0 0;font-size:13px;line-height:1.6;color:#6f6660;">You can earn up to 5 free months in total. ${remaining} to go.</p>`
            : undefined,
          body: `<p>Hi ${esc(name)}, someone you referred just became a paying StoryLoop member.</p><p><strong>${esc(credit)}</strong> has been credited to your account automatically. It comes straight off your next invoice, nothing for you to do.</p><p>Thank you for telling another educator about us. It genuinely matters at our size.</p>`,
        }),
        text: plain({ title: subject, lines, cta: "See your credit", ctaUrl }),
      };
    },

    referral_invite: () => {
      const ctaUrl = url("/support", "referral_invite");
      const code = ctx.referralCode;
      const subject = "Give an educator a free month, get one yourself";
      const lines = [
        `Hi ${name}, if StoryLoop is saving you time, there is a good chance someone in your team could use it too.`,
        code ? `Your code is ${code}.` : "Your referral code is in the app.",
        "They get their first month free. You get a free month when they make their first payment, up to five.",
      ];
      return {
        emailType: "referral_invite",
        subject,
        marketing: true,
        ctaUrl,
        html: layout({
          title: "Give a free month, get a free month",
          preview: "Share StoryLoop with another educator.",
          cta: "Get your referral link",
          ctaUrl,
          unsubscribe,
          secondary: code
            ? `<p style="margin:18px 0 0;font-size:13px;line-height:1.6;color:#6f6660;">Your code: <strong>${esc(code)}</strong></p>`
            : undefined,
          body: `<p>Hi ${esc(name)}, if StoryLoop is saving you time, chances are someone in your team or centre could use it too.</p><p>Share your code and <strong>they get their first month free</strong>. When they make their first payment, <strong>you get a whole month free</strong>, up to five months in total.</p><p>No catch, and nothing to claim. The credit lands on your account by itself.</p>`,
        }),
        text: plain({ title: subject, lines, cta: "Get your referral link", ctaUrl, unsubscribe }),
      };
    },
  };

  return templates[input.type]();
}
