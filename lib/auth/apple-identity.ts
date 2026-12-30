import type { User } from "@supabase/supabase-js";

/**
 * "Hide My Email" (29 Dec 2026). Apple then gives a private address that
 * forwards to the person. Nobody can sign in with it on the website, and its
 * first half is not a name. Pure.
 */
const PRIVATE_DOMAIN = /@(privaterelay\.appleid\.com|private\.icloud\.com)$/i;

type Account = Pick<User, "email" | "identities">;
type Identity = { provider?: string | null; identity_data?: Record<string, unknown> | null };

const clean = (address: unknown) => String(address ?? "").trim().toLowerCase();
/** Apple sends true, or the word. */
const saysPrivate = (identity: Identity) => String((identity.identity_data?.custom_claims as { is_private_email?: unknown } | undefined)?.is_private_email) === "true";

export const appleIdentity = (user: Account) => user.identities?.find((identity) => identity.provider === "apple") ?? null;

/**
 * Whether this sign in proves that the account's address is theirs. Google and
 * Apple check an address before they hand it over, so it does when it is the same
 * address, and is not one Apple made up to hide theirs.
 */
export function vouchesForAddress(identity: Identity, address: string | null | undefined): boolean {
  if (identity.provider !== "google" && identity.provider !== "apple") return false;
  const theirs = clean(identity.identity_data?.email);
  return theirs !== "" && theirs === clean(address) && String(identity.identity_data?.email_verified) !== "false" && !PRIVATE_DOMAIN.test(theirs) && !saysPrivate(identity);
}

/** Whether the ACCOUNT's own address is a private one. An Apple ID that hides its address, joined to a real one, does not hide it. */
export function hasHiddenEmail(user: Account): boolean {
  if (PRIVATE_DOMAIN.test(clean(user.email))) return true;
  const apple = appleIdentity(user);
  return apple !== null && saysPrivate(apple) && clean(apple.identity_data?.email) === clean(user.email);
}
