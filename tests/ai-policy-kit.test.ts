import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import {
  familyCommitment,
  generateAiPolicy,
  generateFamilyNotice,
  generateStaffBriefing,
  kitFooter,
  kitToText,
  normalizePolicyInput,
  policyToText,
  printHidden,
  printingAfterInput,
  type PolicyInput,
  type PrintableDoc,
} from "../lib/ai-policy";
import { EVENTS } from "../lib/analytics/events";
import { rivalNames } from "../lib/blog-topics";
import PolicyGenerator from "../components/policy/PolicyGenerator";

(globalThis as unknown as { React: typeof React }).React = React;

// B1 (9 Dec 2026): a family notice and a staff briefing from the same answers as the AI policy.

const base: PolicyInput = {
  serviceName: "Sunnyside Early Learning",
  country: "NZ",
  serviceType: "centre",
  approverRole: "the centre manager",
  familyNotice: "inform",
  approvedTools: ["StoryLoop"],
  reviewMonths: 12,
  effectiveDate: "2026-10-01",
};
const COUNTRIES = ["NZ", "AU"] as const;
const APPROACHES = ["inform", "opt_out", "opt_in"] as const;
const each = (fn: (input: PolicyInput) => void) => {
  for (const country of COUNTRIES) for (const familyNotice of APPROACHES) fn({ ...base, country, familyNotice });
};
const notice = (input: Partial<PolicyInput>) => kitToText(generateFamilyNotice(input));
const briefing = (input: Partial<PolicyInput>) => kitToText(generateStaffBriefing(input));
const policySection6 = (input: PolicyInput) => generateAiPolicy(input).sections.find((s) => s.heading.startsWith("6."))!.paragraphs.join(" ");

test("the notice and the briefing carry the policy's own family paragraph, for every country and approach", () => {
  each((input) => {
    const paragraph = policySection6(input);
    assert.equal(familyCommitment(input), paragraph, `${input.country}/${input.familyNotice}: one source`);
    assert.ok(notice(input).includes(paragraph), `${input.country}/${input.familyNotice}: notice`);
    assert.ok(briefing(input).includes(paragraph), `${input.country}/${input.familyNotice}: briefing`);
  });
});

test("a New Zealand notice never says 'child', and uses whānau and tamariki as the policy does", () => {
  for (const familyNotice of APPROACHES) {
    const nz = notice({ ...base, country: "NZ", familyNotice });
    assert.ok(!/\bchild\b/i.test(nz), `NZ ${familyNotice} notice says "child"`);
    assert.match(nz, /whānau/);
    assert.match(nz, /tamariki/);
    assert.ok(!/\bchild\b/i.test(briefing({ ...base, country: "NZ", familyNotice })), `NZ ${familyNotice} briefing says "child"`);
  }
});

test("an Australian notice and briefing have no te reo and no New Zealand law or curriculum", () => {
  for (const familyNotice of APPROACHES) {
    for (const text of [notice({ ...base, country: "AU", familyNotice }), briefing({ ...base, country: "AU", familyNotice })]) {
      for (const foreign of ["Te Whāriki", "Privacy Act 2020", "Information Privacy Principles", "kaiako", "Kaiako", "tamariki", "Tamariki", "tamaiti", "whānau", "Whānau"]) {
        assert.ok(!text.includes(foreign), `AU ${familyNotice} mentions ${foreign}`);
      }
    }
  }
});

test("neither document names a law, a regulator or a duty: they point back to the policy", () => {
  each((input) => {
    for (const text of [notice(input), briefing(input)]) {
      for (const named of ["Privacy Act", "Privacy Principles", "Commissioner", "regulation 168", "National Regulations", "ACECQA", "ERO", "Ministry", "Teaching Council", "OAIC", "law", "legal", "required by", "must by"]) {
        assert.ok(!new RegExp(`\\b${named}\\b`).test(text), `${input.country}/${input.familyNotice}: names "${named}"`);
      }
    }
  });
});

test("no product name inside any rule; a tool appears only where the service listed it", () => {
  const products = ["StoryLoop", "ChatGPT", "Copilot", "Gemini", "Claude", "OpenAI"];
  for (const country of COUNTRIES) {
    for (const doc of [generateFamilyNotice({ ...base, country, approvedTools: [] }), generateStaffBriefing({ ...base, country, approvedTools: [] })]) {
      const body = doc.sections.map((s) => `${s.heading} ${s.paragraphs.join(" ")}`).join(" ");
      for (const product of products) assert.ok(!body.includes(product), `${country} ${doc.kind}: ${product}`);
      assert.match(body, /List the tools your service approves here/);
      assert.deepEqual(rivalNames(kitToText(doc)), []);
    }
  }
  assert.ok(notice(base).includes("The tools we have approved: StoryLoop."));
  assert.ok(briefing(base).includes("Use only the tools on our approved list: StoryLoop."));
});

test("no em dash, no broken articles, no leaked template syntax", () => {
  each((input) => {
    for (const text of [notice(input), briefing(input)]) {
      assert.ok(!text.includes("—"), "em dash");
      assert.ok(!/\ba educator/i.test(text) && !/\ban kaiako/i.test(text), "broken article");
      for (const junk of ["${", "undefined", "null", "NaN", "[object Object]", "Invalid"]) assert.ok(!text.includes(junk), `leaked ${junk}`);
    }
  });
});

test("blank inputs fall back exactly as normalizePolicyInput does", () => {
  const raw = { serviceName: "   ", approverRole: "", reviewMonths: 999, country: "US" as unknown as "NZ" };
  const n = normalizePolicyInput(raw);
  const doc = generateFamilyNotice(raw);
  assert.ok(doc.title.startsWith(`${n.serviceName}:`));
  assert.match(kitToText(doc), new RegExp(`reviewed every ${n.reviewMonths} months`));
  assert.match(briefing(raw), new RegExp(`${n.approverRole} also approves it`));
  assert.match(kitToText(doc), /whānau/, "an unknown country falls back to New Zealand");
  assert.match(generateFamilyNotice({ effectiveDate: "nope" }).subtitle, /the date it is adopted/);
});

test("the briefing has three discussion questions and a read-and-understood sign-off", () => {
  each((input) => {
    const doc = generateStaffBriefing(input);
    const talk = doc.sections.find((s) => s.heading === "Talk about it")!;
    assert.equal(talk.paragraphs.filter((p) => /^\d\. .+\?$/.test(p)).length, 3);
    assert.ok(doc.sections.some((s) => s.heading === "Read and understood"));
    assert.ok(doc.signOffRows >= 6);
    assert.match(kitToText(doc), /Name: _+ +Signature: _+ +Date: _+/);
  });
  assert.equal(generateFamilyNotice(base).signOffRows, 0, "the notice is not signed");
});

test("each document ends with the policy's own starting-point line", () => {
  const policyLine = "is a starting point generated by StoryLoop (storyloop.space). Review it against your own service's governance and obtain your own advice where needed.";
  assert.ok(policyToText(generateAiPolicy(base)).endsWith(`This policy ${policyLine}`));
  assert.ok(notice(base).endsWith(`This notice ${policyLine}`));
  assert.ok(briefing(base).endsWith(`This briefing ${policyLine}`));
  assert.equal(kitFooter("family"), "This notice is a starting point generated by StoryLoop. Review it against your own service's governance and obtain your own advice where needed.");
});

test("print one document at a time: the chosen one prints, the other two are print:hidden", () => {
  const docs: PrintableDoc[] = ["policy", "family", "staff"];
  for (const chosen of docs) {
    assert.deepEqual(docs.filter((doc) => printHidden(doc, chosen)), docs.filter((doc) => doc !== chosen), chosen);
  }
  assert.deepEqual(docs.filter((doc) => !printHidden(doc, null)), ["policy"], "Ctrl+P prints the policy alone, as before");
});

test("the generator renders three Print buttons, the kit under the policy, and only the policy prints by default", () => {
  const html = renderToStaticMarkup(React.createElement(PolicyGenerator));
  assert.equal((html.match(/Print or save as PDF/g) ?? []).length, 3);
  assert.ok(html.includes("Two more documents from the same answers"));
  assert.ok(html.indexOf('data-testid="ai-policy-document"') < html.indexOf('id="family-notice"'));
  assert.ok(html.indexOf('id="family-notice"') < html.indexOf('id="staff-briefing"'));
  assert.ok(html.indexOf('id="staff-briefing"') < html.indexOf('data-testid="ai-policy-centre-start"'));
  const opening = (id: string) => html.slice(html.lastIndexOf("<", html.indexOf(id)), html.indexOf(">", html.indexOf(id)));
  assert.ok(!/print:hidden/.test(opening('data-testid="ai-policy-document"')), "the policy prints");
  assert.match(opening('id="family-notice"'), /print:hidden/);
  assert.match(opening('id="staff-briefing"'), /print:hidden/);
});

test("the kit's events carry listed keys only, and nothing typed in the form", () => {
  for (const name of ["ai_policy_kit_copy", "ai_policy_kit_print"] as const) {
    const event = EVENTS[name];
    assert.equal(event.consent, "any");
    assert.deepEqual(Object.keys(event.keys).sort(), ["country", "doc"]);
  }
  const source = readFileSync("components/policy/PolicyGenerator.tsx", "utf8");
  assert.match(source, /trackEvent\("ai_policy_kit_copy", event\)/);
  assert.match(source, /trackEvent\("ai_policy_kit_print", event\)/);
  assert.match(source, /const event = \{ doc: doc\.kind, country: country === "AU" \? "au" : "nz" \} as const;/);
  assert.ok(!/fetch\(/.test(source), "the generator sends nothing anywhere");
});

test("RRM-3: the notice tells families an approved tool does not train on the service's documentation, as section 3 says", () => {
  each((input) => {
    const section3 = generateAiPolicy(input).sections.find((s) => s.heading === "3. Approved tools")!.paragraphs.join(" ");
    const { educator } = input.country === "NZ" ? { educator: "kaiako" } : { educator: "educator" };
    assert.ok(section3.includes(`keeps drafts private to the ${educator}, does not use our documentation to train its models`), `${input.country}/${input.familyNotice}: section 3`);
    assert.ok(notice(input).includes(`• A tool goes on our approved list only after we have checked that it keeps drafts private to the ${educator} and does not use our documentation to train its models.`), `${input.country}/${input.familyNotice}: notice`);
  });
});

test("RRM-7: opt-in and opt-out notices say how to say yes or no; the inform notice adds nothing", () => {
  for (const country of COUNTRIES) {
    const optIn = notice({ ...base, country, familyNotice: "opt_in" });
    const optOut = notice({ ...base, country, familyNotice: "opt_out" });
    const inform = notice({ ...base, country, familyNotice: "inform" });
    assert.ok(optIn.includes(`${familyCommitment({ ...base, country, familyNotice: "opt_in" })}\nTo say yes or no, tell any of our team.`), `${country} opt in`);
    assert.ok(optOut.includes(`${familyCommitment({ ...base, country, familyNotice: "opt_out" })}\nIf you would rather we did not, tell any of our team.`), `${country} opt out`);
    assert.ok(!/tell any of our team/.test(inform), `${country} inform`);
    assert.ok(!/tell any of our team/.test(optIn.replace("To say yes or no, tell any of our team.", "")), "said once");
  }
});

test("RPC-1: which document prints never depends on afterprint; beforeprint applies the button's choice or the policy", () => {
  const source = readFileSync("components/policy/PolicyGenerator.tsx", "utf8");
  assert.ok(!/addEventListener\("afterprint"/.test(source), "an early afterprint (iPhone) must not reset the choice");
  assert.match(source, /window\.addEventListener\("beforeprint", before\)/);
  assert.match(source, /const doc = wanted\.current \?\? "policy";\s*wanted\.current = null;/);
  assert.match(source, /wanted\.current = doc;\s*flushSync\(\(\) => setPrinting\(doc\)\);\s*window\.print\(\);/);
});

test("RPC-2: every Copy button has the /show-your-leader fallback and a polite live region", () => {
  const source = readFileSync("components/policy/PolicyGenerator.tsx", "utf8");
  const message = readFileSync("components/buyer/CopyMessage.tsx", "utf8");
  // /show-your-leader selects a text box, where press and hold works, so its words stay (RP2-3).
  assert.ok(message.includes("Your browser would not copy it. Press and hold the message to copy it."), "the message's words unchanged");
  // RP2-3: the kit selects an article, where a long-press on a phone may copy one word: no long-press promised.
  // P5 (10 Dec 2026): no menu a phone may not show; the browser's own Copy, or the keys.
  assert.ok(source.includes("`Your browser would not copy it. The ${noun} is selected: use your browser's Copy, or press Ctrl or Cmd and C.`"));
  assert.ok(!source.includes("copy it from the menu"), "no menu named");
  assert.ok(!/Press and hold the \$\{noun\}/.test(source), "no long-press promised for an article");
  assert.match(source, /range\.selectNodeContents\(node\)/, "the document is still selected");
  assert.match(source, /role="status" aria-live="polite"/);
  const html = renderToStaticMarkup(React.createElement(PolicyGenerator));
  for (const noun of ["policy", "notice", "briefing"]) {
    assert.match(html, new RegExp(`<p role="status" aria-live="polite" class="sr-only" data-testid="ai-policy-copy-status-${noun}"></p>`), noun);
  }
});

test("RP2-2: after a kit print, the next tap or key press with no print asked for puts the policy back", () => {
  const printed = (printing: PrintableDoc | null) => (["policy", "family", "staff"] as PrintableDoc[]).filter((doc) => !printHidden(doc, printing));
  for (const doc of ["family", "staff"] as PrintableDoc[]) {
    // The kit button chose `doc` and beforeprint applied it (wanted back to null): the page still prints `doc`.
    assert.deepEqual(printed(doc), [doc]);
    // Her next tap or key press: a print that fires no beforeprint now gets the policy alone.
    assert.deepEqual(printed(printingAfterInput(null, doc)), ["policy"], doc);
    // A print a button asked for that beforeprint has not applied yet is left alone.
    assert.equal(printingAfterInput(doc, doc), doc);
  }
  assert.equal(printingAfterInput(null, null), null, "nothing chosen stays nothing chosen");
  const source = readFileSync("components/policy/PolicyGenerator.tsx", "utf8");
  assert.match(source, /const asked = wanted\.current;\s*setPrinting\(\(now\) => printingAfterInput\(asked, now\)\);/);
  assert.match(source, /window\.addEventListener\("pointerdown", input, true\);\s*window\.addEventListener\("keydown", input, true\);/);
  assert.match(source, /window\.removeEventListener\("pointerdown", input, true\);\s*window\.removeEventListener\("keydown", input, true\);/);
  assert.ok(!/afterprint"/.test(source.replace(/\/\/.*$/gm, "")), "still nothing listens for afterprint");
});
