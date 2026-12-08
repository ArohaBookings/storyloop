/**
 * A responsible-AI documentation policy an early childhood service can adopt.
 *
 * Why this exists: 2025 sector research found 54% of ECE organisations had no
 * AI policy at all, and the most common concern about AI was not ethics or
 * privacy but lack of training and clear guidelines. Over 60% of educators were
 * already using general AI chatbots, mostly quietly. A policy
 * a director can adopt in ten minutes turns that quiet use into sanctioned use.
 *
 * DETERMINISTIC ON PURPOSE. Every sentence comes from this file. There is no
 * model call, so it cannot invent a clause, a statute, or a regulator's advice,
 * and it costs nothing however many centres use it. The only regulatory claims
 * made are ones verified on 2026-09-17:
 *
 *   NZ  Privacy Act 2020 and its 13 Information Privacy Principles; the Office
 *       of the Privacy Commissioner's guidance "Artificial Intelligence and the
 *       Information Privacy Principles" (September 2023), which asks for human
 *       review before acting on AI output and transparency about use.
 *   AU  Privacy Act 1988 and the Australian Privacy Principles, "where they apply"
 *       because many small services are exempt; the OAIC's "Guidance on privacy
 *       and the use of commercially available AI products" (October 2024), which
 *       recommends as best practice not entering personal information,
 *       particularly sensitive information, into publicly available generative
 *       AI tools.
 *
 * Verified 2026-11-12 (AU only, one paragraph in section 1):
 *
 *   AU  ACECQA, "NQF child safety changes from 1 September 2025 and 1 January
 *       2026" (acecqa.gov.au/nqf-child-safety-changes-1-september-2025-and-1-january-2026)
 *       and "Changes to the NQF starting 1 September" (acecqa.gov.au/latest-news/
 *       changes-nqf-starting-1-september): changes to regulation 168 of the
 *       Education and Care Services National Regulations, commencing 1 September
 *       2025, mean providers must make sure services have a policy and procedures
 *       for the safe use of digital technologies and online environments (images
 *       and videos of children, parental authorisation, optical surveillance,
 *       service-issued devices, children's use of devices). Neither page names AI.
 *       ACECQA's NQF Online Safety Guide, chapter 6, asks how that policy makes
 *       clear when AI can and cannot be used. So the sentence says this policy
 *       sits beside that one; it never says the regulation mentions AI. The
 *       regulation's own text (legislation.nsw.gov.au) could not be opened on
 *       2026-11-12, so nothing beyond ACECQA's wording is claimed.
 *
 * Tool-neutral in its principles. StoryLoop appears only as an editable entry
 * in the approved-tools list, never inside a rule, because a policy that reads
 * as an advert is a policy no director will sign.
 */

export type PolicyCountry = "NZ" | "AU";
export type ServiceType = "centre" | "kindergarten" | "home_based" | "group";
export type FamilyNoticeApproach = "inform" | "opt_out" | "opt_in";

export type PolicyInput = {
  serviceName: string;
  country: PolicyCountry;
  serviceType: ServiceType;
  /** Who gives final approval before AI-assisted documentation is shared. */
  approverRole: string;
  familyNotice: FamilyNoticeApproach;
  /** Tools the service approves for drafting. Free text, one per entry. */
  approvedTools: string[];
  /** How often the policy is reviewed, in months. */
  reviewMonths: number;
  /** ISO date the policy takes effect. */
  effectiveDate: string;
};

export type PolicySection = { heading: string; paragraphs: string[] };
export type Policy = { title: string; subtitle: string; sections: PolicySection[] };

const SERVICE_NOUN: Record<ServiceType, string> = {
  centre: "centre",
  kindergarten: "kindergarten",
  home_based: "home-based service",
  group: "service",
};

function clean(value: unknown, max: number, fallback: string) {
  if (typeof value !== "string") return fallback;
  const trimmed = value.replace(/\s+/g, " ").trim().slice(0, max);
  return trimmed || fallback;
}

function formatDate(iso: string) {
  const date = new Date(`${iso}T00:00:00`);
  if (Number.isNaN(date.getTime())) return "the date it is adopted";
  return date.toLocaleDateString("en-NZ", { day: "numeric", month: "long", year: "numeric" });
}

/**
 * Australia only. Worded no more strongly than ACECQA's own information sheet:
 * the regulation requires the digital technologies policy; it does not name AI.
 */
export const AU_DIGITAL_POLICY_PARAGRAPH =
  "Since 1 September 2025, regulation 168 of the Education and Care Services National Regulations has required our service to have policies and procedures for the safe use of digital technologies and online environments. This policy sits beside that policy and is read together with it.";

export function normalizePolicyInput(raw: Partial<PolicyInput>): PolicyInput {
  const country: PolicyCountry = raw.country === "AU" ? "AU" : "NZ";
  const serviceType: ServiceType =
    raw.serviceType === "kindergarten" || raw.serviceType === "home_based" || raw.serviceType === "group"
      ? raw.serviceType
      : "centre";
  const familyNotice: FamilyNoticeApproach =
    raw.familyNotice === "opt_out" || raw.familyNotice === "opt_in" ? raw.familyNotice : "inform";
  const tools = Array.isArray(raw.approvedTools)
    ? raw.approvedTools.map((t) => clean(t, 60, "")).filter(Boolean).slice(0, 8)
    : [];
  const months = Number.isFinite(raw.reviewMonths) ? Math.round(raw.reviewMonths as number) : 12;

  return {
    serviceName: clean(raw.serviceName, 120, "Our service"),
    country,
    serviceType,
    approverRole: clean(raw.approverRole, 60, "the room leader"),
    familyNotice,
    approvedTools: tools,
    reviewMonths: Math.min(24, Math.max(3, months)),
    effectiveDate: typeof raw.effectiveDate === "string" ? raw.effectiveDate : "",
  };
}

/**
 * The country's words, chosen once. Singular and plural forms, and the
 * article: inline ternaries produced "a educator" in an earlier draft.
 */
function countryWords(country: PolicyCountry) {
  const nz = country === "NZ";
  return {
    nz,
    curriculum: nz ? "Te Whāriki" : "the Early Years Learning Framework (EYLF)",
    children: nz ? "tamariki" : "children",
    Children: nz ? "Tamariki" : "Children",
    child: nz ? "tamaiti" : "child",
    families: nz ? "whānau" : "families",
    family: nz ? "whānau" : "family",
    educators: nz ? "kaiako" : "educators",
    educator: nz ? "kaiako" : "educator",
    anEducator: nz ? "a kaiako" : "an educator",
    Educators: nz ? "Kaiako" : "Educators",
    Families: nz ? "Whānau" : "Families",
  };
}

/**
 * Section 6 of the policy: what the service commits to families, for the
 * approach chosen. One source for the policy and the family notice and staff
 * briefing (B1, 9 Dec 2026), so the three documents can never disagree.
 */
export function familyCommitment(raw: Partial<PolicyInput>): string {
  const input = normalizePolicyInput(raw);
  const { families, family, child, educators, anEducator } = countryWords(input.country);
  const familyParagraph: Record<FamilyNoticeApproach, string> = {
    inform: `We tell ${families} that ${educators} may use approved AI tools to help draft documentation, and that ${anEducator} reviews every word before anything is shared. This is included in our enrolment information and on request.`,
    opt_out: `We tell ${families} that ${educators} may use approved AI tools to help draft documentation about their ${child}. Any ${family} can ask us not to, at any time, and we record and honour that choice for their ${child}.`,
    opt_in: `We do not use AI tools to help draft documentation about a ${child} until their ${family} has agreed. That agreement is recorded, can be withdrawn at any time, and is honoured from the moment it is withdrawn.`,
  };
  return familyParagraph[input.familyNotice];
}

export function generateAiPolicy(raw: Partial<PolicyInput>): Policy {
  const input = normalizePolicyInput(raw);
  const noun = SERVICE_NOUN[input.serviceType];
  const { nz, curriculum, children, child, families, family, educators, educator, Educators, Families } = countryWords(input.country);

  const law = nz
    ? "the Privacy Act 2020 and its thirteen Information Privacy Principles"
    : "the Privacy Act 1988 and the Australian Privacy Principles, where they apply to our service";
  const regulatorGuidance = nz
    ? "the Office of the Privacy Commissioner's guidance on artificial intelligence and the Information Privacy Principles"
    : "the Office of the Australian Information Commissioner's guidance on privacy and the use of commercially available AI products";

  const tools = input.approvedTools.length
    ? input.approvedTools
    : ["(List the tools your service approves here)"];

  return {
    title: `${input.serviceName}: Responsible Use of AI in Documentation`,
    subtitle: `Effective ${formatDate(input.effectiveDate)}. Reviewed every ${input.reviewMonths} months.`,
    sections: [
      {
        heading: "1. Purpose",
        paragraphs: [
          `This policy sets out how ${input.serviceName} uses artificial intelligence tools to support, never replace, the professional work of documenting ${children}'s learning.`,
          `Documentation at our ${noun} is assessment for learning, grounded in ${curriculum}. It belongs to the relationship between ${educators}, ${children} and ${families}. AI may help with the drafting. It does not observe, interpret, or decide what a ${child} learned.`,
          // AU only. NZ output must stay byte-identical (tests/ai-policy.test.ts).
          ...(nz ? [] : [AU_DIGITAL_POLICY_PARAGRAPH]),
        ],
      },
      {
        heading: "2. Our principles",
        paragraphs: [
          `The ${educator} has the final word. Every AI-assisted draft is reviewed and edited by the person who saw the moment before it is shared or kept.`,
          `Interpretation, never invention. A draft may only describe what was actually observed. Anything the observation does not support is removed, not smoothed over.`,
          `A ${child}'s own words are kept exactly as they said them. They are not tidied into correct grammar, and no words are put in a ${child}'s mouth that they did not say.`,
          `We document ${children} in their full context, including their relationships, culture and ${family} aspirations, not as a checklist of developmental milestones.`,
        ],
      },
      {
        heading: "3. Approved tools",
        paragraphs: [
          `Only these tools may be used to help draft documentation about ${children} at our ${noun}:`,
          ...tools.map((tool) => `• ${tool}`),
          `A tool is added to this list only after we have checked that it keeps drafts private to the ${educator}, does not use our documentation to train its models, lets us export or delete our records, and supports human review before anything is shared.`,
        ],
      },
      {
        heading: `4. What never goes into a general AI tool`,
        paragraphs: [
          `${Educators} must not enter ${children}'s names, photos, health or developmental information, family circumstances, or any other identifying details into general-purpose or publicly available AI tools that are not on our approved list. This includes free chat assistants used on a personal device.`,
          nz
            ? `This follows ${regulatorGuidance}, which asks organisations to understand how a tool handles personal information before using it, and to be transparent about its use.`
            : `This follows ${regulatorGuidance}, which recommends as best practice that organisations do not enter personal information, and particularly sensitive information, into publicly available generative AI tools.`,
        ],
      },
      {
        heading: "5. Review before sharing",
        paragraphs: [
          `No AI-assisted documentation is shared with ${families}, placed in a ${child}'s record, or used for planning until it has been reviewed by the ${educator} who wrote it. Where our ${noun} requires it, ${input.approverRole} also approves it.`,
          `Reviewers check that the draft matches what happened, that nothing has been added, that curriculum links are genuinely supported, and that no other ${child} can be identified.`,
        ],
      },
      {
        heading: `6. ${Families}`,
        paragraphs: [familyCommitment(input)],
      },
      {
        heading: "7. Privacy",
        paragraphs: [
          `We handle all documentation in line with ${law}. Records created with AI assistance are held, corrected, and destroyed under the same rules as any other record about a ${child}.`,
          `If AI-assisted documentation is ever shared in error, or a tool is found not to meet this policy, we treat it as a privacy incident under our existing procedures.`,
        ],
      },
      {
        heading: "8. Professional practice",
        paragraphs: [
          `Using an approved tool is a legitimate part of professional practice at our ${noun}, not a shortcut to be hidden. ${Educators} are encouraged to talk openly about how they use it, what works, and where a draft got something wrong.`,
          `We support ${educators} to use these tools well, and we never measure or rank ${educators} by how much documentation they produce.`,
        ],
      },
      {
        heading: "9. Review",
        paragraphs: [
          `This policy is reviewed every ${input.reviewMonths} months, or sooner if our tools, the law, or regulator guidance changes. ${Educators} and ${families} are invited to contribute to each review.`,
        ],
      },
    ],
  };
}

/** Plain text, for pasting into a policy manual or an email. */
export function policyToText(policy: Policy) {
  return [
    policy.title,
    policy.subtitle,
    "",
    ...policy.sections.flatMap((section) => [section.heading, ...section.paragraphs, ""]),
    "This policy is a starting point generated by StoryLoop (storyloop.space). Review it against your own service's governance and obtain your own advice where needed.",
  ].join("\n");
}

/* ------------------------------------------------------------------------
 * The kit (B1, 9 Dec 2026): a family notice and a staff briefing from the
 * same answers as the policy. Every rule below is a sentence of the policy
 * (or the policy's own words made plain), and the family commitment is the
 * policy's section 6 itself (familyCommitment). Neither document names a law,
 * a regulator or a duty: they point back to the policy. The notice is the
 * service's own and does not depend on any tool; a tool is named only where
 * the service listed it.
 * --------------------------------------------------------------------- */

export type KitDocKind = "family" | "staff";
/** The three documents on the page that can be printed one at a time. */
export type PrintableDoc = "policy" | KitDocKind;

export type KitDocument = {
  kind: KitDocKind;
  title: string;
  subtitle: string;
  sections: PolicySection[];
  /** Staff briefing only: a "read and understood" row for each educator. */
  signOffRows: number;
};

const KIT_SIGN_OFF_ROWS = 8;

function toolList(input: PolicyInput) {
  return input.approvedTools.length ? input.approvedTools.join(", ") : "(List the tools your service approves here)";
}

/**
 * RRM-7 (9 Dec 2026): how a whānau or family says yes or no. Section 6 of the policy says the service
 * records and honours the choice but not how to make it, so the notice says so in its own words.
 * Nothing is added when the service only informs.
 */
const FAMILY_REPLY: Record<FamilyNoticeApproach, string[]> = {
  inform: [],
  opt_out: ["If you would rather we did not, tell any of our team."],
  opt_in: ["To say yes or no, tell any of our team."],
};

export function generateFamilyNotice(raw: Partial<PolicyInput>): KitDocument {
  const input = normalizePolicyInput(raw);
  const { curriculum, children, Children, child, families, educators, educator } = countryWords(input.country);
  return {
    kind: "family",
    title: `${input.serviceName}: How We Use AI in Documentation`,
    subtitle: `A note for ${families}, from our policy effective ${formatDate(input.effectiveDate)}.`,
    sections: [
      {
        heading: `Dear ${families}`,
        paragraphs: [
          `Our ${educators} write learning stories and other documentation about ${children}'s learning, grounded in ${curriculum}. Some of that writing may be drafted with help from an approved AI tool. This note tells you what that means for your ${child}.`,
        ],
      },
      {
        heading: "What stays the same",
        paragraphs: [
          `• The ${educator} who saw the moment reviews and edits every draft before it is shared or kept.`,
          `• A draft may only describe what was actually observed.`,
          `• Your ${child}'s own words are kept exactly as they said them.`,
          `• ${Children}'s names, photos, health or developmental information and family circumstances never go into a general AI tool that is not on our approved list.`,
          `• The tools we have approved: ${toolList(input)}.`,
          // RRM-3 (9 Dec 2026): section 3 of the policy, in the service's voice. Section 3 carries it for every answer.
          `• A tool goes on our approved list only after we have checked that it keeps drafts private to the ${educator} and does not use our documentation to train its models.`,
        ],
      },
      {
        heading: "Our commitment to you",
        paragraphs: [familyCommitment(input), ...FAMILY_REPLY[input.familyNotice]],
      },
      {
        heading: "Questions",
        paragraphs: [
          `Ask any of our ${educators}, or ask to read our full policy. It is reviewed every ${input.reviewMonths} months, and ${families} are invited to contribute to each review.`,
        ],
      },
    ],
    signOffRows: 0,
  };
}

export function generateStaffBriefing(raw: Partial<PolicyInput>): KitDocument {
  const input = normalizePolicyInput(raw);
  const noun = SERVICE_NOUN[input.serviceType];
  const { children, child, families, educator, Educators } = countryWords(input.country);
  return {
    kind: "staff",
    title: `${input.serviceName}: AI in Documentation, Staff Briefing`,
    subtitle: `From our policy effective ${formatDate(input.effectiveDate)}. Read it with the full policy, then sign below.`,
    sections: [
      {
        heading: "The rules",
        paragraphs: [
          `• Use only the tools on our approved list: ${toolList(input)}.`,
          `• Never enter ${children}'s names, photos, health or developmental information, family circumstances, or any other identifying details into a general AI tool that is not on our approved list. This includes free chat assistants on a personal device.`,
          `• The ${educator} who saw the moment reviews and edits every draft before it is shared or kept. Where our ${noun} requires it, ${input.approverRole} also approves it.`,
          `• Describe only what was observed. Anything the observation does not support is removed, not smoothed over.`,
          `• Keep a ${child}'s own words exactly as they said them.`,
          `• Before sharing, check that the draft matches what happened, that nothing has been added, that curriculum links are genuinely supported, and that no other ${child} can be identified.`,
          `• What we tell ${families}: ${familyCommitment(input)}`,
          `• If AI-assisted documentation is ever shared in error, or a tool is found not to meet our policy, we treat it as a privacy incident under our existing procedures.`,
        ],
      },
      {
        heading: "Talk about it",
        paragraphs: [
          `Using an approved tool is a legitimate part of professional practice at our ${noun}. ${Educators} are encouraged to talk openly about how they use it, what works, and where a draft got something wrong. Three questions for a staff meeting:`,
          `1. Which parts of your documentation would an approved tool help with, and which would you always write yourself?`,
          `2. Think of a story you wrote recently. What would you check in an AI-assisted draft of it before it went to ${families}?`,
          `3. What would you do if a draft put words in a ${child}'s mouth, or described something you did not see?`,
        ],
      },
      {
        heading: "Read and understood",
        paragraphs: [`I have read this briefing and our policy on the responsible use of AI in documentation.`],
      },
    ],
    signOffRows: KIT_SIGN_OFF_ROWS,
  };
}

/** The line under each kit document, in the policy's own words. */
export function kitFooter(kind: KitDocKind, withAddress = false) {
  const name = kind === "family" ? "This notice" : "This briefing";
  return `${name} is a starting point generated by StoryLoop${withAddress ? " (storyloop.space)" : ""}. Review it against your own service's governance and obtain your own advice where needed.`;
}

export const SIGN_OFF_LINE = "Name: ____________________   Signature: ____________________   Date: ____________";

/** Plain text, for pasting into an email or a newsletter. */
export function kitToText(doc: KitDocument) {
  return [
    doc.title,
    doc.subtitle,
    "",
    ...doc.sections.flatMap((section) => [section.heading, ...section.paragraphs, ""]),
    ...(doc.signOffRows ? [...Array.from({ length: doc.signOffRows }, () => SIGN_OFF_LINE), ""] : []),
    kitFooter(doc.kind, true),
  ].join("\n");
}

/**
 * Print one document at a time: the chosen one prints, the other two get
 * print:hidden. Nothing chosen (Ctrl+P) prints the policy alone, as before.
 */
export function printHidden(doc: PrintableDoc, printing: PrintableDoc | null): boolean {
  return (printing ?? "policy") !== doc;
}

/**
 * The print choice after a tap or a key press on the page (RP2-2, 9 Dec 2026). A kit Print button
 * leaves its document chosen, because nothing waits for afterprint (RPC-1). When no button has asked
 * for a print (`wanted` is null), the next tap or key press puts the policy back, so a later print
 * that fires no beforeprint prints the policy, not the notice. A print a button asked for and that
 * beforeprint has not applied yet is left alone. Pure.
 */
export function printingAfterInput(wanted: PrintableDoc | null, printing: PrintableDoc | null): PrintableDoc | null {
  return wanted === null ? null : printing;
}
