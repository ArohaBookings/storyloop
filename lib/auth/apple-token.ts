import { SignJWT, decodeJwt, importPKCS8 } from "jose";

/** The app's own bundle id: who we are to Apple, for signing in and for purchases. */
export const APPLE_BUNDLE_ID = "space.storyloop.app";

const APPLE = "https://appleid.apple.com";
const WAIT_MS = 8_000;

/**
 * Takes StoryLoop off the list of apps that use somebody's Apple ID, which Apple
 * asks for when an account is deleted (29 Dec 2026). The app shows Apple's sheet
 * once more for a fresh code: good for five minutes, and once.
 *
 * Needs APPLE_TEAM_ID, APPLE_SIGNIN_KEY_ID and APPLE_SIGNIN_PRIVATE_KEY (the
 * .p8 file's text). Without them, or when Apple says no, it answers false, and
 * the account is deleted all the same.
 */
export async function revokeAppleSignIn(code: string, appleUserId: string): Promise<boolean> {
  const secret = await clientSecret();
  if (!secret) return false;
  const swap = await ask("/auth/token", { ...secret, grant_type: "authorization_code", code });
  if (!swap.ok) return false;
  const tokens = (await swap.json()) as { id_token?: string; refresh_token?: string };
  // The sheet can be answered with another Apple ID that is on the phone. That one is not leaving.
  if (!tokens.refresh_token || subject(tokens.id_token) !== appleUserId) return false;
  return (await ask("/auth/revoke", { ...secret, token: tokens.refresh_token, token_type_hint: "refresh_token" })).ok;
}

async function clientSecret() {
  const { APPLE_TEAM_ID: team, APPLE_SIGNIN_KEY_ID: keyId, APPLE_SIGNIN_PRIVATE_KEY: pem } = process.env;
  if (!team || !keyId || !pem) return null;
  // A key pasted into a settings page often has its line ends written as \n.
  const key = await importPKCS8(pem.replace(/\\n/g, "\n"), "ES256");
  const client_secret = await new SignJWT({}).setProtectedHeader({ alg: "ES256", kid: keyId }).setIssuer(team).setSubject(APPLE_BUNDLE_ID).setAudience(APPLE).setIssuedAt().setExpirationTime("5m").sign(key);
  return { client_id: APPLE_BUNDLE_ID, client_secret };
}

const ask = (path: string, form: Record<string, string>) => fetch(APPLE + path, { method: "POST", body: new URLSearchParams(form), signal: AbortSignal.timeout(WAIT_MS) });

/** Whose token it is. It came straight from Apple in answer to our own signed question, so it is read and not checked again. */
function subject(idToken: string | undefined): string | null {
  try {
    return decodeJwt(idToken ?? "").sub ?? null;
  } catch {
    return null;
  }
}
