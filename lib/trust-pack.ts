import type { TRUST_DOCS } from "@/lib/analytics/events";

/**
 * The trust pack for a centre owner (F8, 3 Dec 2026, held page "trust", OFF
 * until Leo has read every word). Four print-ready pages a director can save
 * as a PDF from the browser: how StoryLoop handles the centre's information,
 * a privacy assessment summary, a letter to families, and a security summary.
 *
 * Rules for every word here:
 *  - Every FACT sentence is copied word for word from /privacy
 *    (app/privacy/page.tsx), so there is one source; tests/trust-pack.test.ts
 *    fails if /privacy stops saying it. When /privacy changes, change this.
 *  - No claim of a signed agreement, a certificate or an audit that does not
 *    exist. These are plain summaries, not contracts.
 *  - No other product named, no price.
 */

export type TrustDoc = (typeof TRUST_DOCS)[number];

export type TrustSection = {
  heading: string;
  /** Sentences quoted exactly from /privacy. */
  facts: string[];
  /** Our own plain words that add no new fact (what to do, who to ask). */
  notes?: string[];
};

export type TrustDocument = {
  doc: TrustDoc;
  slug: string;
  title: string;
  /** The card on /trust: three short lines. */
  summary: [string, string, string];
  intro: string;
  sections: TrustSection[];
  /** The parent letter's text to copy, with [Centre name] to fill in. */
  template?: string;
};

export const CONTACT_LINE = "Questions: email ariacareapp@gmail.com.";

/** Said on every document, so nobody mistakes a summary for a contract. */
export const NOT_A_CONTRACT =
  "This is a plain summary of how StoryLoop works today, written for a centre's records. It is not a contract. If your centre needs a signed agreement, email us and we will talk it through.";

export const TRUST_DOCUMENTS: TrustDocument[] = [
  {
    doc: "dpa",
    slug: "how-we-handle-information",
    title: "How StoryLoop handles your centre's information",
    summary: ["Who runs StoryLoop and where records are stored.", "Who else handles information, and why.", "How to see, correct or delete it."],
    intro: "For a centre owner, manager or board: what happens to the information your educators put into StoryLoop.",
    sections: [
      {
        heading: "Who runs it",
        facts: ["StoryLoop ('we', 'us') is a product of Aria Care, a New Zealand business, built in New Zealand and used across Australia and New Zealand."],
      },
      {
        heading: "Children's information",
        facts: [
          "Anything about a child is treated as sensitive.",
          "It is stored in our database in Sydney, Australia.",
          "We ask for first names only and recommend leaving out surnames and other identifying details.",
          "We never use children's information to train AI models, and we never sell it or use it for advertising.",
        ],
      },
      {
        heading: "Who else handles information",
        facts: [
          "Supabase stores our database, on Amazon Web Services in Sydney, Australia.",
          "Vercel hosts the website and runs our servers.",
          "Stripe processes payments.",
          "Resend delivers our emails.",
          "To draft a story, your observation is sent to our AI provider, OpenAI or Anthropic, in the United States.",
        ],
      },
      {
        heading: "Seeing, correcting and deleting",
        facts: [
          "You can ask to see, correct or delete your personal information at any time by emailing ariacareapp@gmail.com.",
          "We respond within 30 days.",
          "If you would like everything deleted, email us and we will delete your account, stories and child profiles within 30 days.",
        ],
      },
    ],
  },
  {
    doc: "privacy",
    slug: "privacy-assessment",
    title: "Privacy assessment summary",
    summary: ["What is collected and why.", "Where it is processed, including overseas.", "Your rights and how to complain."],
    intro: "A summary a centre can keep with its own privacy assessment. Each point is taken from StoryLoop's privacy policy.",
    sections: [
      {
        heading: "What is collected",
        facts: [
          "Account information: your name, email address and a hashed password.",
          "Payments are handled by Stripe, and we never see or store your card details.",
        ],
      },
      {
        heading: "Processing outside Australia and New Zealand",
        facts: [
          "Your stored records stay in Sydney, but some of these providers are based in, or process data in, the United States, so some of your information is handled outside Australia and New Zealand while it is being processed.",
        ],
        notes: ["Section 6 of the privacy policy names the laws these contract terms follow."],
      },
      {
        heading: "If something goes wrong",
        facts: [
          "If you are unhappy with how we have handled your information, tell us first and we will try to put it right.",
          "You can also complain to the Office of the Privacy Commissioner in New Zealand or the Office of the Australian Information Commissioner.",
        ],
      },
    ],
  },
  {
    doc: "parent_letter",
    slug: "letter-to-families",
    title: "A letter to families",
    summary: ["A short letter your centre can send home.", "Says what StoryLoop is for and what it keeps.", "Fill in your centre's name and copy it."],
    intro: "A template for your centre to send to families. Change any word you like; the facts in it are from StoryLoop's privacy policy.",
    sections: [
      {
        heading: "What the letter tells families",
        facts: [
          "We ask for first names only and recommend leaving out surnames and other identifying details.",
          "We never use children's information to train AI models, and we never sell it or use it for advertising.",
        ],
      },
    ],
    template: [
      "Kia ora, dear families,",
      "",
      "At [Centre name], our educators have started using StoryLoop to help write up the learning stories they already make about your children. An educator writes a short note about what they saw, StoryLoop drafts the story, and the educator checks and changes it before anything is shared with you.",
      "",
      "What this means for your child's information:",
      "- StoryLoop asks for first names only, and we leave out surnames.",
      "- Children's information is never used to train AI models, never sold and never used for advertising.",
      "- Stories are stored in Sydney, Australia. To draft a story, the note is sent to an AI provider in the United States.",
      "",
      "If you have any questions, please talk to us at [Centre name], or read StoryLoop's privacy policy at storyloop.space/privacy.",
      "",
      "Ngā mihi,",
      "[Your name]",
    ].join("\n"),
  },
  {
    doc: "security",
    slug: "security-summary",
    title: "Security summary",
    summary: ["How information is protected.", "Who can reach your centre's records.", "Where the records live."],
    intro: "For a centre's IT or compliance file: how StoryLoop protects the information educators put into it.",
    sections: [
      {
        heading: "Protection",
        facts: [
          "Information is encrypted in transit and at rest.",
          "Database rules mean each account can only reach its own records.",
          "Passwords are stored as one-way hashes.",
          "Access to production systems is limited to the people who run StoryLoop.",
        ],
      },
      {
        heading: "Where records live",
        facts: ["Supabase stores our database, on Amazon Web Services in Sydney, Australia."],
      },
    ],
  },
];

export function trustDocumentBySlug(slug: string): TrustDocument | null {
  return TRUST_DOCUMENTS.find((document) => document.slug === slug) ?? null;
}
