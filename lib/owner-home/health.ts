import { summariseFallbacks } from "@/lib/ai-health";
import { jobStates } from "@/lib/job-runs";
import type { HealthFacts } from "./types";
import { ago, count, percent, things } from "./words";

/** What is broken, in a line each. Everything green stays one quiet line. Pure. */

export type HealthLine = { key: string; label: string; ok: boolean; urgent: boolean; words: string; href: string };

const ERROR_WORDS: Record<string, string> = {
  app_story_error: "Writing a story", app_statement_error: "Writing a statement", transition_demo_error: "The public drafter", demo_error: "The homepage demo",
  signup_error: "Signing up", oauth_error: "Google sign-in", js_error: "A page fault", signup_bot_check_failed: "The sign-up check",
};

/** Google's line for a page that feels quick: the main thing on screen inside 2.5 seconds for three loads in four. */
export const FAST_MS = 2500;

export function healthLines(facts: HealthFacts, now: number): HealthLine[] {
  const lines: HealthLine[] = [];
  const add = (key: string, label: string, ok: boolean, words: string, href: string, urgent = false) => lines.push({ key, label, ok, urgent: !ok && urgent, words, href });

  const met = facts.errors.reduce((n, e) => n + e.people, 0);
  add("errors", "Errors people met", met === 0, met === 0 ? "none in 7 days" : `${facts.errors.slice(0, 3).map((e) => `${ERROR_WORDS[e.kind] ?? e.kind}: ${things(e.people, "person", "people")} (${e.what.replace(/_/g, " ")})`).join("; ")} in 7 days`, "/admin/system");

  const failed24 = facts.writer.failed_24h.reduce((n, r) => n + r.n, 0);
  const why = summariseFallbacks(facts.writer.failed_24h.flatMap((r) => Array<string>(Math.min(r.n, 500)).fill(r.reason)));
  add("writer", "The story writer", failed24 === 0, failed24 === 0
    ? `${things(facts.writer.written, "story", "stories")} in 7 days, ${facts.writer.failed ? `${count(facts.writer.failed)} could not be written` : "none failed"}`
    : `${things(failed24, "story", "stories")} could not be written in 24 hours. ${why.top?.fix ?? ""}`.trim(), "/admin/system", failed24 >= 2 || Boolean(why.top?.urgent));

  for (const job of jobStates(facts.jobs, now)) {
    if (job.state === "waiting") { add(`job-${job.key}`, job.label, true, `runs ${job.every}, no run on record yet`, job.page); continue; }
    add(`job-${job.key}`, job.label, job.state === "ok", job.state === "ok" ? `ran ${ago(job.last, now)}` : job.state === "failed" ? `ran ${ago(job.last, now)} and failed${job.note ? `: ${job.note}` : ""}`
      : `should run ${job.every}, last ran ${ago(job.last, now)}`, job.page);
  }

  const e = facts.emails;
  const bad = e.failed + e.bounced;
  const mailOk = e.no_key === 0 && !(bad >= 3 && bad / Math.max(1, e.sent + e.failed) > 0.05);
  add("emails", "Emails", mailOk, e.no_key > 0 ? `${things(e.no_key, "email")} not sent: the email key is missing`
    : `${count(e.sent)} sent in 7 days, ${count(e.delivered)} known delivered, ${count(e.opened)} opened${bad ? `, ${count(bad)} failed or bounced` : ""}`, "/admin/email", e.no_key > 0);

  const slow = facts.speed.filter((s) => s.loads >= 20 && s.p75 > FAST_MS);
  add("speed", "Speed", slow.length === 0, facts.speed.length ? facts.speed.map((s) => `${s.dev} ${(s.p75 / 1000).toFixed(1)}s`).join(", ") + ` for three loads in four${slow.length ? "; 2.5s is the line" : ""}` : "not measured this week", "/admin/growth#speed");

  const pay = facts.payments;
  add("payments", "News from Stripe", pay.failed + pay.stuck === 0, pay.failed + pay.stuck === 0 ? "all read" : `${count(pay.failed)} failed and ${count(pay.stuck)} stuck in 7 days`, "/admin/system", pay.stuck > 0);
  return lines;
}

export const slowShare = (speed: HealthFacts["speed"]) => speed.map((s) => `${s.dev}: ${percent(s.slow / Math.max(1, s.loads))} over 4 seconds`).join(", ");
