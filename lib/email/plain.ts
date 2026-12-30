import { Resend } from "resend";
import { getRuntimeSecret } from "@/lib/runtime-secrets";
import { EMAIL_FROM, EMAIL_REPLY_TO } from "./config";
import { esc, layout } from "./templates";

/**
 * A short service email with nothing to press: a code, a goodbye, a report to
 * the owner (29 Dec 2026). It goes straight to Resend and leaves no row in
 * email_events: a code must not lie in our own records, and a goodbye must not
 * write down again the address we have just forgotten. Throws when it did not go.
 */
export async function sendPlainEmail({ to, type, subject, title, preview, lines, code }: {
  to: string;
  type: string;
  subject: string;
  title: string;
  preview: string;
  lines: string[];
  /** Shown large, under the first line. */
  code?: string;
}): Promise<void> {
  const apiKey = await getRuntimeSecret("RESEND_API_KEY", "resend_api_key");
  if (!apiKey) throw new Error("Email is not set up.");
  const paragraphs = lines.map((line) => `<p style="white-space:pre-line;">${esc(line)}</p>`);
  if (code) paragraphs.splice(1, 0, `<p style="margin:22px 0;font-size:34px;line-height:1.2;letter-spacing:.18em;font-weight:800;">${esc(code)}</p>`);
  const { error } = await new Resend(apiKey).emails.send({
    from: EMAIL_FROM,
    to: [to],
    replyTo: EMAIL_REPLY_TO,
    subject,
    html: layout({ title, preview, body: paragraphs.join("") }),
    text: [title, "", lines[0], ...(code ? ["", code] : []), "", ...lines.slice(1)].join("\n"),
    tags: [{ name: "email_type", value: type }, { name: "product", value: "storyloop" }],
  });
  if (error) throw new Error(error.message);
}
