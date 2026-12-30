import type { User } from "@supabase/supabase-js";
import { accountOff, signedOut } from "../../lib/app/answers";
import type { AppPerson } from "../../lib/app/guard";
import { createAdminSupabase } from "../../lib/supabase/admin";
import { getAccessProfile } from "../../lib/supabase/profiles";
import type { MemorySupabase } from "./memory-supabase";

/** Made-up people for the app's tests. Nobody here is real. */
export const REWA = "7d3b1c52-1111-4000-8000-000000000001";
export const MOANA = "7d3b1c52-2222-4000-8000-000000000002";
export const TUI = "7d3b1c52-3333-4000-8000-000000000003";
export const CENTRE = "7d3b1c52-9999-4000-8000-000000000009";

/** A Supabase user as getUser() gives one. `ways` is how they sign in. */
export function user(id: string, email: string, ways: Array<"email" | "google" | "apple"> = ["email"], more: Partial<User> = {}): User {
  const createdAt = more.created_at ?? "2026-09-02T21:14:09.118201Z";
  return {
    id,
    aud: "authenticated",
    role: "authenticated",
    email,
    created_at: createdAt,
    app_metadata: { provider: ways[0], providers: ways, storyloop_onboarded_at: createdAt },
    user_metadata: {},
    identities: ways.map((provider) => ({
      id: `${provider}-${id}`,
      identity_id: `${provider}-${id}`,
      user_id: id,
      provider,
      identity_data: { email, email_verified: true, sub: `${provider}-${id}` },
      created_at: createdAt,
      last_sign_in_at: createdAt,
      updated_at: createdAt,
    })),
    ...more,
  } as User;
}

/** Who is asking, worked out as lib/app/guard.ts does, for somebody in the memory database. */
export function signedInAs(db: MemorySupabase, id: string | null) {
  return async (options: { closedAccountsToo?: boolean } = {}): Promise<AppPerson | Response> => {
    const found = id ? (db.users.get(id) as unknown as User | undefined) : undefined;
    if (!found) return signedOut();
    const profile = await getAccessProfile(found);
    if (profile.is_active === false && !options.closedAccountsToo) return accountOff();
    return { user: found, profile, supabase: createAdminSupabase() as unknown as AppPerson["supabase"] };
  };
}

export const ask = (method: string, path: string, body?: unknown, headers: Record<string, string> = {}) =>
  new Request(`https://storyloop.space${path}`, { method, headers: { "content-type": "application/json", ...headers }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });

/** The answer's status and body together, and that it is never kept by anything in between. */
export async function told(response: Response): Promise<{ status: number; body: Record<string, any> }> {
  if (response.headers.get("cache-control") !== "private, no-store") throw new Error("This answer could be kept by something in between.");
  return { status: response.status, body: await response.json() };
}
