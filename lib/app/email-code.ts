import { after } from "next/server";
import type { User } from "@supabase/supabase-js";
import { take, taken } from "@/lib/app/allowance";
import { answer, refuse } from "@/lib/app/answers";
import { connection } from "@/lib/app/connection";
import { jsonBody } from "@/lib/app/json-body";
import { mayAsk, mayWriteTo } from "@/lib/auth/letters";
import { sendPlainEmail } from "@/lib/email/plain";
import { consumeRateLimit } from "@/lib/rate-limit";
import { createAdminSupabase } from "@/lib/supabase/admin";

/**
 * POST /api/app/auth/email-code (29 Dec 2026): a code to type in the app, to sign
 * in without a password or to choose a new one. The website emails a link, and a
 * link opens the website.
 *
 * Supabase makes a code with every link. Both kinds are asked for as "recovery":
 * Supabase keeps them in the same place and takes either as a code, but a magic
 * link for an address it does not know makes that stranger an account.
 *
 * The answer is the same whether or not there is an account, and it goes out before
 * anybody is looked up, so how long it takes says nothing either. When a code could
 * not be sent it is in our log, and the app has "Send it again" on its screen.
 */
const ADDRESS = /^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/;
const TO: Record<string, string> = { sign_in: "to sign in", reset: "to choose a new password" };

export async function emailCode(request: Request, { later }: { later: (job: () => Promise<void>) => void } = { later: (job) => after(job) }): Promise<Response> {
  const body = (await jsonBody(request)) ?? {};
  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const to = typeof body.purpose === "string" ? TO[body.purpose] : undefined;
  if (!to || email.length > 200 || !ADDRESS.test(email)) return refuse(400, "bad_email", "Enter the email address you use for StoryLoop.");
  if (!(await consumeRateLimit({ scope: "app-email-code", key: `${connection(request)}:${email}`, limit: 3, windowSeconds: 15 * 60 }))) {
    return refuse(429, "too_many", "Too many codes asked for. Please try again in a few minutes.");
  }
  if (!(await mayAsk(request))) {
    return refuse(429, "too_many", "Too many codes asked for. Please try again in an hour.");
  }
  later(() => send(email, to));
  return answer({ ok: true });
}

async function send(email: string, to: string): Promise<void> {
  try {
    if (!(await mayWriteTo(email))) return;
    const { code, person } = (await codeFor(email)) ?? {};
    if (code && person) {
      await remember(person, code);
      await sendPlainEmail({
        to: email,
        type: "app_code",
        subject: `${code} is your StoryLoop code`,
        title: "Your code",
        preview: "It works once, for the next hour.",
        lines: [`Type this into the StoryLoop app ${to}:`, "It works once, for the next hour.", "If you did not ask for this, you can ignore this email. Nobody can get in without the code, and we will never ask you for it."],
        code,
      });
    }
  } catch (error) {
    console.error("App: a code was not sent:", error instanceof Error ? error.message : "unknown");
  }
}

/** Null for an address with no account, or one that is closed. */
async function codeFor(email: string): Promise<{ code: string; person: Person } | null> {
  const admin = createAdminSupabase();
  const { data, error } = await admin.auth.admin.generateLink({ type: "recovery", email });
  if (error?.code === "user_not_found") return null;
  if (error) throw error;
  // By the login's own id: the address on the profile is not kept in step with it.
  const { data: profile, error: unread } = await admin.from("profiles").select("is_active").eq("id", data.user.id).maybeSingle();
  if (unread) throw new Error(unread.message);
  return profile?.is_active === false ? null : { code: data.properties.email_otp, person: { id: data.user.id, email } };
}

// ---- Afterwards: have they read that letter? ----

type Person = Pick<User, "id" | "email">;
const HOUR_MS = 60 * 60 * 1000;
/** What was sent, to whom and at which address, as a mark nobody can read it back from. */
const letter = ({ id, email }: Person, code: string) => ({ scope: "app-code-sent", key: `${id}:${(email ?? "").toLowerCase()}:${code}`, windowMs: HOUR_MS });

/** Before it goes: a code nobody could vouch for afterwards is not sent at all. */
async function remember(person: Person, code: string): Promise<void> {
  if ((await take({ ...letter(person, code), limit: 1 })).state === "unknown") throw new Error("it could not be written down that a code goes out");
}

/** Six figures cannot be guessed in this many tries. By the sign in, so that somebody guessing does not use up the owner's. */
const TRIES = { forOneSignIn: 5, onOneAccount: 60 };

/**
 * Whether this person has read the letter with the code. That they are signed in
 * does not say so, whatever their token says about how: a page of the website
 * opened from the app is signed in with a link that nobody was sent.
 */
export async function hasReadTheLetter(person: Person, typed: unknown, signIn: string): Promise<"yes" | "no" | "too many" | "unknown"> {
  const code = typeof typed === "string" ? typed.replace(/\D/g, "") : "";
  if (code.length < 6 || code.length > 10) return "no";
  const tries = [];
  for (const [key, limit] of [[`${person.id}:${signIn}`, TRIES.forOneSignIn], [person.id, TRIES.onOneAccount]] as const) {
    const one = await take({ scope: "app-code-try", key, windowMs: HOUR_MS, limit });
    if (one.state === "unknown") return "unknown";
    if (one.state === "full") return "too many";
    tries.push(one);
  }
  const sent = await taken(letter(person, code));
  if (sent === null) return "unknown";
  if (sent === 0) return "no";
  for (const one of tries) await one.giveBack();
  return "yes";
}
