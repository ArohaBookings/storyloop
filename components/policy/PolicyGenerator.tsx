"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import Link from "next/link";
import { Check, Copy, Printer, ShieldCheck } from "lucide-react";
import {
  generateAiPolicy,
  generateFamilyNotice,
  generateStaffBriefing,
  kitFooter,
  kitToText,
  policyToText,
  printHidden,
  printingAfterInput,
  type FamilyNoticeApproach,
  type KitDocument,
  type PolicyCountry,
  type PrintableDoc,
  type ServiceType,
} from "@/lib/ai-policy";
import { track } from "@/lib/analytics/client";
import { trackEvent } from "@/lib/analytics/track-event";
import CentreTrialWords from "@/components/centre/CentreTrialWords";

export default function PolicyGenerator() {
  const [serviceName, setServiceName] = useState("");
  const [country, setCountry] = useState<PolicyCountry>("NZ");
  const [serviceType, setServiceType] = useState<ServiceType>("centre");
  const [approverRole, setApproverRole] = useState("the centre manager");
  const [familyNotice, setFamilyNotice] = useState<FamilyNoticeApproach>("inform");
  const [toolsText, setToolsText] = useState("StoryLoop");
  const [reviewMonths, setReviewMonths] = useState(12);
  // Set after mount, not during render: the server and the browser can disagree
  // on the date near midnight UTC, which would be a hydration mismatch.
  const [effectiveDate, setEffectiveDate] = useState("");
  const policyBox = useRef<HTMLElement>(null);
  const policyCopy = useCopyText(policyBox);
  // Which document prints (B1, 9 Dec 2026): the other two get print:hidden. Null = the policy, as before.
  const [printing, setPrinting] = useState<PrintableDoc | null>(null);
  // The document a Print button asked for (RPC-1, 9 Dec 2026). beforeprint applies it, or the policy when
  // no button asked (the browser's own Print). Nothing waits for afterprint, which an iPhone can fire early
  // (WebKit bug 245171) and which used to reset the choice before the page was printed.
  const wanted = useRef<PrintableDoc | null>(null);

  useEffect(() => {
    const now = new Date();
    const local = new Date(now.getTime() - now.getTimezoneOffset() * 60000);
    setEffectiveDate(local.toISOString().slice(0, 10));
  }, []);

  useEffect(() => {
    const before = () => {
      const doc = wanted.current ?? "policy";
      wanted.current = null;
      flushSync(() => setPrinting(doc));
    };
    window.addEventListener("beforeprint", before);
    // RP2-2: a kit Print leaves its document chosen. The next tap or key press with no print asked for
    // puts the policy back, so a print that fires no beforeprint (some phone share sheets) prints the policy.
    const input = () => {
      const asked = wanted.current;
      setPrinting((now) => printingAfterInput(asked, now));
    };
    window.addEventListener("pointerdown", input, true);
    window.addEventListener("keydown", input, true);
    return () => {
      window.removeEventListener("beforeprint", before);
      window.removeEventListener("pointerdown", input, true);
      window.removeEventListener("keydown", input, true);
    };
  }, []);

  // Everything typed stays in this browser: the three documents are built here, from the same answers.
  const answers = useMemo(
    () => ({
      serviceName, country, serviceType, approverRole, familyNotice,
      approvedTools: toolsText.split("\n"), reviewMonths, effectiveDate,
    }),
    [serviceName, country, serviceType, approverRole, familyNotice, toolsText, reviewMonths, effectiveDate],
  );
  const policy = useMemo(() => generateAiPolicy(answers), [answers]);
  const notice = useMemo(() => generateFamilyNotice(answers), [answers]);
  const briefing = useMemo(() => generateStaffBriefing(answers), [answers]);

  const copy = async () => {
    if (await policyCopy.copy(policyToText(policy))) track("cta_click", { cta: "ai_policy_copy", country });
  };

  /** Print one document: note it for beforeprint, and mark the others print:hidden before the dialog opens. */
  const printOnly = (doc: PrintableDoc) => {
    wanted.current = doc;
    flushSync(() => setPrinting(doc));
    window.print();
  };

  const print = () => {
    track("cta_click", { cta: "ai_policy_print", country });
    printOnly("policy");
  };

  const hide = (doc: PrintableDoc) => (printHidden(doc, printing) ? "print:hidden" : "");

  const field = "input w-full";
  const label = "label";

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)] lg:items-start">
      {/* --------------------------------------------------------------- form */}
      <div className="card space-y-4 p-5 sm:p-6 print:hidden">
        <div>
          <label htmlFor="policy-service" className={label}>Service name</label>
          <input id="policy-service" value={serviceName} onChange={(e) => setServiceName(e.target.value)}
            placeholder="Sunnyside Early Learning" className={field} />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="policy-country" className={label}>Country</label>
            <select id="policy-country" value={country} onChange={(e) => setCountry(e.target.value as PolicyCountry)} className={field}>
              <option value="NZ">Aotearoa New Zealand</option>
              <option value="AU">Australia</option>
            </select>
          </div>
          <div>
            <label htmlFor="policy-type" className={label}>Service type</label>
            <select id="policy-type" value={serviceType} onChange={(e) => setServiceType(e.target.value as ServiceType)} className={field}>
              <option value="centre">Education and care centre</option>
              <option value="kindergarten">Kindergarten</option>
              <option value="home_based">Home-based service</option>
              <option value="group">Group of services</option>
            </select>
          </div>
        </div>

        <div>
          <label htmlFor="policy-approver" className={label}>Who approves documentation, if anyone besides its author</label>
          <input id="policy-approver" value={approverRole} onChange={(e) => setApproverRole(e.target.value)} className={field} />
        </div>

        <fieldset>
          <legend className={label}>How families are told</legend>
          <div className="mt-1 space-y-2">
            {([
              ["inform", "Inform families", "Families are told AI may help draft, and that an educator reviews everything."],
              ["opt_out", "Families can opt out", "AI may be used unless a family asks you not to."],
              ["opt_in", "Families opt in", "No AI help with a child's documentation until their family agrees."],
            ] as const).map(([value, title, body]) => (
              <label key={value} htmlFor={`notice-${value}`}
                className={`flex cursor-pointer items-start gap-3 rounded-2xl border p-3 transition-colors ${familyNotice === value ? "border-clay-400 bg-cream-50" : "border-clay-100 bg-white hover:border-clay-200"}`}>
                <input id={`notice-${value}`} type="radio" name="family-notice" value={value}
                  checked={familyNotice === value} onChange={() => setFamilyNotice(value)} className="mt-1" />
                <span>
                  <span className="block text-sm font-semibold text-ink-900">{title}</span>
                  <span className="block text-xs leading-relaxed text-ink-500">{body}</span>
                </span>
              </label>
            ))}
          </div>
        </fieldset>

        <div>
          <label htmlFor="policy-tools" className={label}>Approved tools, one per line</label>
          <textarea id="policy-tools" rows={3} value={toolsText} onChange={(e) => setToolsText(e.target.value)} className={`${field} resize-none`} />
          <p className="mt-1 text-xs text-ink-500">Only list tools you have checked keep drafts private and do not train on your records.</p>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="policy-review" className={label}>Review every</label>
            <select id="policy-review" value={reviewMonths} onChange={(e) => setReviewMonths(Number(e.target.value))} className={field}>
              {[6, 12, 24].map((m) => <option key={m} value={m}>{m} months</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="policy-date" className={label}>Takes effect</label>
            <input id="policy-date" type="date" value={effectiveDate} onChange={(e) => setEffectiveDate(e.target.value)} className={field} />
          </div>
        </div>
      </div>

      {/* ------------------------------------------------------------ policy */}
      <div className="min-w-0">
        <div className="mb-3 flex flex-wrap gap-2 print:hidden">
          <button type="button" onClick={copy} className="btn-primary text-sm">
            {policyCopy.state === "copied" ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
            {policyCopy.state === "copied" ? "Copied" : "Copy policy"}
          </button>
          <button type="button" onClick={print} className="btn-secondary text-sm">
            <Printer className="h-4 w-4" /> Print or save as PDF
          </button>
        </div>
        <CopyStatus state={policyCopy.state} noun="policy" />

        <article ref={policyBox} className={`card story-safe p-6 sm:p-8 print:border-0 print:p-0 print:shadow-none ${hide("policy")}`} data-testid="ai-policy-document">
          <h2 className="font-display text-2xl font-bold leading-tight text-ink-900 text-balance">{policy.title}</h2>
          <p className="mt-1 text-sm text-ink-500">{policy.subtitle}</p>
          <div className="mt-6 space-y-6">
            {policy.sections.map((section) => (
              <section key={section.heading} className="break-inside-avoid">
                <h3 className="font-display text-lg font-bold text-ink-900">{section.heading}</h3>
                <div className="mt-2 space-y-2">
                  {section.paragraphs.map((paragraph, index) => (
                    <p key={index} className="text-[15px] leading-relaxed text-ink-700">{paragraph}</p>
                  ))}
                </div>
              </section>
            ))}
          </div>
          <p className="mt-8 border-t border-clay-100 pt-4 text-xs leading-relaxed text-ink-500">
            This policy is a starting point generated by StoryLoop. Review it against your own service&apos;s governance and
            obtain your own advice where needed.
          </p>
        </article>

        {/* B1 (9 Dec 2026): two more documents from the same answers, directly under the policy. */}
        <section id="kit" className="mt-6 scroll-mt-24" aria-labelledby="ai-policy-kit-title" data-testid="ai-policy-kit">
          <div className="print:hidden">
            <h2 id="ai-policy-kit-title" className="font-display text-xl font-bold text-ink-900">Two more documents from the same answers</h2>
            <p className="mt-1 text-sm leading-relaxed text-ink-600">
              A note for {country === "NZ" ? "whānau" : "families"} and a briefing your team signs. Change an answer above and all three update together.
            </p>
          </div>
          <div className="mt-4 space-y-5">
            <KitCard id="family-notice" doc={notice} label={country === "NZ" ? "A notice for whānau" : "A notice for families"}
              copyLabel="Copy the notice" noun="notice" country={country} hiddenClass={hide("family")} onPrint={() => printOnly("family")} />
            <KitCard id="staff-briefing" doc={briefing} label="A briefing for your team"
              copyLabel="Copy the briefing" noun="briefing" country={country} hiddenClass={hide("staff")} onPrint={() => printOnly("staff")} />
          </div>
        </section>

        {/* Under the finished policy (19 Nov 2026): one line and one button that start the team's
            free period, in the shared date-aware centre wording (lib/centre-offer.ts). */}
        <div className="mt-4 flex flex-col gap-3 rounded-2xl border border-clay-200 bg-cream-50 p-4 sm:flex-row sm:items-center sm:justify-between print:hidden" data-testid="ai-policy-centre-start">
          <p className="min-w-0 text-sm font-semibold leading-relaxed text-ink-900">
            Your whole team on StoryLoop: <CentreTrialWords />, no card.
          </p>
          <Link
            href="/signup?plan=centre_starter&utm_source=ai_policy&utm_medium=site"
            className="btn-primary flex-none justify-center whitespace-nowrap px-5 py-3 text-sm"
            data-track="ai_policy_centre_start"
            onClick={() => track("cta_click", { cta: "ai_policy_centre_start", country })}
          >
            Start your centre free
          </Link>
        </div>

        <div className="mt-5 rounded-2xl border border-sage-200 bg-sage-50/70 p-5 print:hidden">
          <p className="flex items-center gap-2 font-display text-base font-bold text-ink-900">
            <ShieldCheck className="h-4 w-4 text-sage-600" /> Need a tool that meets it?
          </p>
          <p className="mt-1.5 text-sm leading-relaxed text-ink-600">
            StoryLoop was built around these principles: drafts stay private to the educator, nothing is invented, a
            child&apos;s words are kept exactly, and nothing is shared without review. On a centre plan a leader reads only what an
            educator sends or shares. Beyond that, the most she sees is how many stories each educator writes and when.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Link href="/signup" className="btn-primary text-sm" onClick={() => track("cta_click", { cta: "ai_policy_signup", country })}>
              Start free
            </Link>
            <Link href="/responsible-ai-ece-documentation" className="btn-secondary text-sm">Read the practice guide</Link>
            <Link href="/how-to-check-a-learning-story" className="btn-secondary text-sm" data-testid="ai-policy-check-link">How a leader checks a story in two minutes</Link>
          </div>
        </div>
      </div>
    </div>
  );
}

type CopyState = "idle" | "copied" | "manual";

/**
 * Copy with the same fallback as the Copy button on /show-your-leader (components/buyer/CopyMessage.tsx,
 * RPC-2, 9 Dec 2026): when the browser refuses the clipboard or has none (some in-app browsers), the
 * document is selected and the page says so. RP2-3: the words promise no long-press, which on a phone may
 * start a new one-word selection in an article. P5 (10 Dec 2026): nor a menu a phone may not show; they say the browser's Copy
 * and Ctrl or Cmd and C. Resolves true when it copied.
 */
function useCopyText(target: React.RefObject<HTMLElement | null>) {
  const [state, setState] = useState<CopyState>("idle");
  const copy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setState("copied");
      window.setTimeout(() => setState((now) => (now === "copied" ? "idle" : now)), 2200);
      return true;
    } catch {
      setState("manual");
      const node = target.current;
      const selection = window.getSelection();
      if (node && selection) {
        const range = document.createRange();
        range.selectNodeContents(node);
        selection.removeAllRanges();
        selection.addRange(range);
      }
      return false;
    }
  };
  return { state, copy };
}

/** A polite live region: "Copied" for a screen reader, or the fallback in words anyone can see. */
function CopyStatus({ state, noun }: { state: CopyState; noun: string }) {
  return (
    <p role="status" aria-live="polite" className={state === "manual" ? "mb-3 text-xs leading-relaxed text-ink-500 print:hidden" : "sr-only"} data-testid={`ai-policy-copy-status-${noun}`}>
      {state === "manual" ? `Your browser would not copy it. The ${noun} is selected: use your browser's Copy, or press Ctrl or Cmd and C.` : state === "copied" ? "Copied" : ""}
    </p>
  );
}

/** One kit document: its own Copy and Print, and the same look as the policy when printed. */
function KitCard({
  id, doc, label, copyLabel, noun, country, hiddenClass, onPrint,
}: {
  id: string;
  doc: KitDocument;
  label: string;
  copyLabel: string;
  noun: string;
  country: PolicyCountry;
  hiddenClass: string;
  onPrint: () => void;
}) {
  const box = useRef<HTMLElement>(null);
  const kitCopy = useCopyText(box);
  const event = { doc: doc.kind, country: country === "AU" ? "au" : "nz" } as const;
  const copy = async () => {
    if (await kitCopy.copy(kitToText(doc))) trackEvent("ai_policy_kit_copy", event);
  };
  const print = () => {
    trackEvent("ai_policy_kit_print", event);
    onPrint();
  };
  return (
    <div id={id} className={`scroll-mt-24 ${hiddenClass}`} data-testid={`ai-policy-kit-${doc.kind}`}>
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2 print:hidden">
        <p className="text-sm font-bold uppercase tracking-wider text-clay-700">{label}</p>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={copy} className="btn-secondary min-h-[44px] text-sm" data-testid={`ai-policy-kit-copy-${doc.kind}`}>
            {kitCopy.state === "copied" ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
            {kitCopy.state === "copied" ? "Copied" : copyLabel}
          </button>
          <button type="button" onClick={print} className="btn-secondary min-h-[44px] text-sm" data-testid={`ai-policy-kit-print-${doc.kind}`}>
            <Printer className="h-4 w-4" /> Print or save as PDF
          </button>
        </div>
      </div>
      <CopyStatus state={kitCopy.state} noun={noun} />
      <article ref={box} className="card story-safe p-6 sm:p-8 print:border-0 print:p-0 print:shadow-none">
        <h3 className="font-display text-xl font-bold leading-tight text-ink-900 text-balance">{doc.title}</h3>
        <p className="mt-1 text-sm text-ink-500">{doc.subtitle}</p>
        <div className="mt-5 space-y-5">
          {doc.sections.map((section) => (
            <section key={section.heading} className="break-inside-avoid">
              <h4 className="font-display text-base font-bold text-ink-900">{section.heading}</h4>
              <div className="mt-2 space-y-2">
                {section.paragraphs.map((paragraph, index) => (
                  <p key={index} className="text-[15px] leading-relaxed text-ink-700">{paragraph}</p>
                ))}
              </div>
            </section>
          ))}
        </div>
        {doc.signOffRows > 0 && (
          <table className="mt-4 w-full table-fixed border-collapse text-sm text-ink-700" data-testid="ai-policy-kit-sign-off">
            <thead>
              <tr className="text-left text-xs font-semibold uppercase tracking-wider text-ink-500">
                <th className="w-[40%] pb-1 font-semibold">Name</th>
                <th className="w-[40%] pb-1 font-semibold">Signature</th>
                <th className="pb-1 font-semibold">Date</th>
              </tr>
            </thead>
            <tbody>
              {Array.from({ length: doc.signOffRows }, (_, row) => (
                <tr key={row} className="h-10 border-b border-clay-200">
                  <td /><td /><td />
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <p className="mt-6 border-t border-clay-100 pt-4 text-xs leading-relaxed text-ink-500">{kitFooter(doc.kind)}</p>
      </article>
    </div>
  );
}
