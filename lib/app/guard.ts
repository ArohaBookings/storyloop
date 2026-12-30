import type { User } from "@supabase/supabase-js";
import { accountOff, failed, signedOut } from "@/lib/app/answers";
import { getAccessProfile, type AccessProfile } from "@/lib/supabase/profiles";
import { createClient } from "@/lib/supabase/server";

export type AppPerson = {
  user: User;
  /** What they may use right now, with a centre's cover counted. Never use it for their own money. */
  profile: AccessProfile;
  supabase: Awaited<ReturnType<typeof createClient>>;
};

/**
 * Who is asking, or the refusal to send back:
 *
 *   const person = await appPerson();
 *   if (person instanceof Response) return person;
 *
 * The person always comes from the token, never from the body. Every query a
 * route makes must still say `.eq("user_id", person.user.id)`: a centre leader
 * can read the team's rows, so that filter is what keeps "mine" mine.
 */
export async function appPerson(options: { closedAccountsToo?: boolean } = {}): Promise<AppPerson | Response> {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  const user = data.user as User | null;
  if (!user) return signedOut();
  try {
    const profile = await getAccessProfile(user);
    if (profile.is_active === false && !options.closedAccountsToo) return accountOff();
    return { user, profile, supabase };
  } catch (error) {
    console.error("App request: the profile could not be read.", error);
    return failed();
  }
}
