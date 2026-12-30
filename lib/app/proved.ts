import { answer, refuse } from "@/lib/app/answers";
import { hasReadTheLetter } from "@/lib/app/email-code";
import { appPerson } from "@/lib/app/guard";
import { jsonBody } from "@/lib/app/json-body";
import { settleAddress } from "@/lib/auth/settle-address";
import { appToken } from "@/lib/supabase/app-token";

/**
 * POST /api/app/auth/proved (29 Dec 2026): straight after a code from somebody's
 * inbox has signed them in. The app hands the code to Supabase itself, so this is
 * the first our server hears of it, and a code proves the address as well as
 * Google does: it is settled here whose the account is (lib/auth/settle-address.ts).
 *
 * `code` comes along, and is looked for among the ones we sent. The token says how
 * a sign in was made, and that is not proof: it says the same of a sign in nobody
 * was sent a letter for.
 *
 * `joining` is true when they came to make an account and the address turned out
 * to have one. Somebody who came to sign in knows that it is theirs and is not asked.
 */
type Deps = { person: typeof appPerson };
const LIVE: Deps = { person: appPerson };

export async function addressProved(request: Request, { person: who }: Deps = LIVE): Promise<Response> {
  const person = await who();
  if (person instanceof Response) return person;
  const { user } = person;
  const token = appToken(request.headers);
  const body = (await jsonBody(request)) ?? {};
  const read = await hasReadTheLetter(user, body.code, signInOf(token));
  if (read === "too many") return refuse(429, "too_many", "That was too many tries. Ask for a new code in an hour.");
  if (read === "no") return refuse(403, "not_proved", "Ask for a new code and try again.");
  if (read === "unknown") return notSettled();
  // Made with Google or Apple alone: no password anybody could have chosen for them.
  if (!user.identities?.some((identity) => identity.provider === "email")) return answer({ ok: true });

  const joining = body.joining === true;
  const said = typeof body.mine === "boolean" ? body.mine : undefined;
  const settled = await settleAddress({ user, proof: "inbox", accessToken: token, mine: joining ? said : true, asks: true });
  if (settled.kind === "failed") return notSettled();
  return answer({
    ok: true,
    ...(settled.kind === "locked" ? { locked: true } : {}),
    ...(settled.kind === "ask" ? { whose: settled.whose } : {}),
    ...(settled.kind === "ended" && settled.password ? { passwordEnded: true } : {}),
    ...(settled.kind === "ended" && settled.again ? { again: true } : {}),
  });
}

const notSettled = () => refuse(503, "not_settled", "Sign-in didn't work just then. Please try again in a moment.");

/** Which sign in this is: Supabase, which has just checked the token, puts a number for it inside. */
function signInOf(token: string | null): string {
  try {
    const { session_id: number } = JSON.parse(Buffer.from(token!.split(".")[1], "base64url").toString("utf8")) as { session_id?: unknown };
    return typeof number === "string" ? number : "";
  } catch {
    return "";
  }
}
