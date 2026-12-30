import { answer, refuse } from "@/lib/app/answers";
import { connection } from "@/lib/app/connection";
import { appPerson } from "@/lib/app/guard";
import { jsonBody } from "@/lib/app/json-body";
import { EMAIL_REPLY_TO, SITE_URL } from "@/lib/email/config";
import { sendPlainEmail } from "@/lib/email/plain";
import { consumeRateLimit } from "@/lib/rate-limit";
import { createAdminSupabase } from "@/lib/supabase/admin";

/**
 * POST /api/app/report (29 Dec 2026): "Report a problem", on a story, on a
 * family's reply or about the app, with or without an account.
 *
 *   { about: "story" | "family_reply" | "app", id: uuid or null, message }
 *
 * It is kept with the website's feedback (/admin/feedback), and the owner gets
 * an email with the id and the person's own words. Never the story, a child's
 * name or an address: those are looked up by the id, where they already are.
 */
const ABOUT = {
  story: { subject: "A problem with a story, from the iPhone app", what: "Story", none: "The story was not saved to an account, so it has no id." },
  family_reply: { subject: "A problem with a family's reply, from the iPhone app", what: "Family reply", none: "No id was sent." },
  app: { subject: "A problem with the iPhone app", what: "About", none: "Not about one story." },
} as const;
const UUID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const EMAILS_A_DAY = 40;

export async function postReport(request: Request, { person: who }: { person: typeof appPerson } = { person: appPerson }): Promise<Response> {
  // Nobody has to be signed in. But a sign in that has run out is said to be one, so the app renews it and
  // the report is not filed as a stranger's.
  const person = request.headers.has("authorization") ? await who({ closedAccountsToo: true }) : null;
  if (person instanceof Response) return person;
  const user = person?.user ?? null;

  const body = (await jsonBody(request)) ?? {};
  const message = typeof body.message === "string" ? body.message.trim().slice(0, 5000) : "";
  if (!message) return refuse(400, "no_message", "Tell us what is wrong first.");
  // Anything else we do not know is taken as "the app": a report is not refused for a detail.
  const about = body.about === "story" || body.about === "family_reply" ? body.about : "app";
  const id = typeof body.id === "string" && UUID.test(body.id) ? body.id : null;

  if (!(await consumeRateLimit({ scope: "app-report", key: user?.id ?? connection(request), limit: 10, windowSeconds: 3600 }))) {
    return refuse(429, "too_many", "That is a lot at once. Wait a little and try again.");
  }
  try {
    const { error } = await createAdminSupabase().from("feedback_submissions").insert({
      user_id: user?.id ?? null,
      email: user?.email ?? null,
      category: "report",
      page: `ios:${about}`,
      message,
      metadata: { about, id, app: request.headers.get("user-agent")?.slice(0, 200) ?? null },
    });
    if (error) throw new Error(error.message);
  } catch (problem) {
    console.error("App report was not kept:", problem instanceof Error ? problem.message : "unknown");
    return refuse(500, "failed", "That did not send. Try again.");
  }
  await tellTheOwner({ about, id, message, userId: user?.id ?? null }).catch((problem) => console.error("App report: the owner was not emailed:", problem instanceof Error ? problem.message : "unknown"));
  return answer({ ok: true });
}

/** It is kept already, so this may fail, and stops for the day before it could fill an inbox. */
async function tellTheOwner({ about, id, message, userId }: { about: keyof typeof ABOUT; id: string | null; message: string; userId: string | null }): Promise<void> {
  if (!(await consumeRateLimit({ scope: "app-report-emails", key: "owner", limit: EMAILS_A_DAY, windowSeconds: 86_400 }))) return;
  const { subject, what, none } = ABOUT[about];
  await sendPlainEmail({
    to: process.env.ADMIN_EMAIL?.trim() || EMAIL_REPLY_TO,
    type: "app_report",
    subject,
    title: "A problem was reported",
    preview: id ? `${what} ${id}` : none,
    lines: ["What they wrote:", message, id ? `${what}: ${id}` : none, userId ? `From account ${userId}.` : "From somebody without an account.", `Every report: ${SITE_URL}/admin/feedback`],
  });
}
