import type { User } from "@supabase/supabase-js";
import { isAdminEmail } from "@/lib/admin-session";
import { refuse } from "@/lib/app/answers";
import { appPerson, type AppPerson } from "@/lib/app/guard";

/**
 * Whose the owner's pages are (29 December 2026): the one address the website's
 * admin already belongs to, on an account that has proved it. Decided here on
 * every request, from the sign in and never from anything the phone says.
 */
export const isOwner = (user: Pick<User, "email" | "email_confirmed_at" | "is_anonymous">): boolean =>
  isAdminEmail(user.email) && Boolean(user.email_confirmed_at) && user.is_anonymous !== true;

/** The account that holds the owner's address is not thrown away from the phone: whoever took the address next would have his page. */
export const ownerStays = (user: Pick<User, "email">): Response | null =>
  isAdminEmail(user.email) ? refuse(409, "owner_account", "This is the owner's account. It cannot be deleted from here.") : null;

export type OwnerDeps = { person: typeof appPerson };
export const LIVE_OWNER: OwnerDeps = { person: appPerson };

/** The way in for every address of the owner's. To anybody else there is no such page. */
export async function asOwner({ person: who }: OwnerDeps, work: (person: AppPerson) => Promise<Response>): Promise<Response> {
  const person = await who();
  if (person instanceof Response) return person;
  return isOwner(person.user) ? work(person) : refuse(404, "not_found", "We could not find that page.");
}
