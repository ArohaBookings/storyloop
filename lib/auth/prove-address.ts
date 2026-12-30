import { randomBytes } from "node:crypto";
import type { User } from "@supabase/supabase-js";
import { vouchesForAddress } from "@/lib/auth/apple-identity";
import { createAdminSupabase } from "@/lib/supabase/admin";

/** Written on a login when its address has been proved and nothing of somebody else is left on it. */
export const PROVED_AT = "storyloop_address_proved_at";
/** The password on its own, so that finishing the rest later never ends one they have chosen since. */
const PASSWORD_ENDED_AT = "storyloop_old_password_ended_at";
/** Which address it was. An account can be given another one later, and nothing has been proved about that. */
const ADDRESS = "storyloop_proved_address";

export const stamped = (user: User, what: string): boolean => Boolean(user.app_metadata?.[what]) && user.app_metadata?.[ADDRESS] === user.email;

export async function stamp(user: User, what: string): Promise<void> {
  const { error } = await createAdminSupabase().auth.admin.updateUserById(user.id, { app_metadata: { [what]: new Date().toISOString(), [ADDRESS]: user.email } });
  if (error) throw error;
}

export type Ended = {
  /** Their old password was ended just now, so they can be told. */
  password: boolean;
  /** This session went with it: they press once more. */
  again: boolean;
  /** Somebody else's password still works. Nobody may be let in beside it. */
  failed: boolean;
};

/**
 * Ends every way into an account that was there before its address was proved
 * (29 Dec 2026). When and for whom is decided in lib/auth/settle-address.ts.
 *
 * In this order. A second step first, because with one on the account Supabase
 * lets nobody change the password from a new sign in, and a stranger can put one
 * there. Then the sign ins somebody attached. Then the password, whose change is
 * what signs the other devices out: done before the others, a stranger could come
 * back in between. Emails go to the proved address, whatever the profile said (an
 * account can write that itself), nothing is shared with the team it was put in,
 * which could be the stranger's own, and every link that was made to look in from
 * outside stops working: a family link opens what is shared later, too.
 *
 * One step that fails does not stop the others, and what is left is done the next
 * time they come back this way, however long that is.
 */
export async function endWhatCameBefore(user: User, accessToken: string | null | undefined, { everybody = false }: { /** This sign in too: it may not be the owner's. */ everybody?: boolean } = {}): Promise<Ended> {
  const admin = createAdminSupabase();
  let all = true;
  const step = async (what: string, run: () => Promise<void>): Promise<boolean> => {
    try {
      await run();
      return true;
    } catch (error) {
      all = false;
      console.error(`What came before was not ended (${what}):`, error instanceof Error ? error.message : "unknown");
      return false;
    }
  };

  await step("a second step on the account", async () => {
    const { data, error } = await admin.auth.admin.mfa.listFactors({ userId: user.id });
    if (error) throw error;
    for (const factor of data?.factors ?? []) {
      const { error: kept } = await admin.auth.admin.mfa.deleteFactor({ userId: user.id, id: factor.id });
      if (kept) throw kept;
    }
  });
  const attached = (user.identities ?? []).filter((identity) => identity.provider !== "email" && !vouchesForAddress(identity, user.email));
  for (const identity of attached) await step("a sign in somebody had attached", () => own("DELETE", `user/identities/${identity.identity_id}`, accessToken));

  const done: Ended = { password: false, again: false, failed: false };
  if (!stamped(user, PASSWORD_ENDED_AT)) {
    if (!everybody) {
      try {
        // With their own token Supabase signs out every device but this one.
        await own("PUT", "user", accessToken, { password: unguessable() });
        done.password = true;
      } catch (refused) {
        console.error("An old password could not be ended with the person's own sign in:", refused instanceof Error ? refused.message : "unknown");
      }
    }
    if (!done.password) {
      // Done as the admin it signs this one out too, which is the lesser harm.
      done.password = done.again = await step("the password", async () => {
        const { error } = await admin.auth.admin.updateUserById(user.id, { password: unguessable() });
        if (error) throw error;
      });
      done.failed = !done.password;
    }
    if (done.password) await step("writing down that the password has gone", () => stamp(user, PASSWORD_ENDED_AT));
  } else if (everybody) {
    done.again = await step("every device", () => own("POST", "logout?scope=global", accessToken));
    done.failed = !done.again;
  }
  await step("where emails go", async () => {
    const { error } = await admin.from("profiles").update({ email: user.email }).eq("id", user.id);
    if (error) throw new Error(error.message);
  });
  await step("sharing with a team", async () => {
    const { error } = await admin.from("centre_members").update({ shares_stories: false }).eq("user_id", user.id);
    if (error && error.code !== "PGRST205") throw new Error(error.message);
  });
  for (const table of ["family_links", "story_checks", "leader_sets"] as const) await step("a link to look in from outside", async () => {
    const { error } = await admin.from(table).update({ revoked_at: new Date().toISOString() }).eq("user_id", user.id).is("revoked_at", null);
    if (error && error.code !== "PGRST205") throw new Error(error.message);
  });
  if (all) await step("writing down that it is finished", () => stamp(user, PROVED_AT));
  return done;
}

/** Nobody is told it, and it meets any rule the project can set: small and capital letters, a number, a sign, under 72. */
export const unguessable = () => `Aa1!${randomBytes(36).toString("base64url")}`;

async function own(method: "PUT" | "DELETE" | "POST", path: string, accessToken: string | null | undefined, body?: Record<string, unknown>): Promise<void> {
  if (!accessToken) throw new Error("no access token");
  const response = await fetch(`${process.env.NEXT_PUBLIC_SUPABASE_URL?.trim()}/auth/v1/${path}`, {
    method,
    headers: { apikey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() ?? "", authorization: `Bearer ${accessToken}`, "content-type": "application/json", "x-supabase-api-version": "2024-01-01" },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  if (!response.ok) throw new Error(`${method} ${path.split(/[/?]/)[0]} answered ${response.status} ${((await response.json().catch(() => ({}))) as { code?: string }).code ?? ""}`);
}
