import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { createClient as createTokenClient } from "@supabase/supabase-js";
import { cookies, headers } from "next/headers";
import { appToken } from "@/lib/supabase/app-token";

type SupabaseCookie = {
  name: string;
  value: string;
  options: CookieOptions;
};

// Same reasoning as the browser client: a missing env var must degrade to a
// failed auth check, not a 500 on every server-rendered page that touches it.
const PLACEHOLDER_URL = "https://unconfigured.invalid";
const PLACEHOLDER_KEY = "unconfigured";

export async function createClient() {
  const cookieStore = await cookies();
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();

  if (!url || !anonKey) {
    console.error("Supabase server env is missing; auth checks will fail closed.");
  }

  // The iPhone app: the person's own token in a header (lib/supabase/app-token.ts).
  const token = appToken(await headers());
  if (token) {
    const app = createTokenClient(url || PLACEHOLDER_URL, anonKey || PLACEHOLDER_KEY, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
      global: { headers: { Authorization: `Bearer ${token}` } },
    });
    // Routes ask "who is this?" without a token, because a browser's is in its cookies.
    const getUser = app.auth.getUser.bind(app.auth);
    app.auth.getUser = (jwt?: string) => getUser(jwt ?? token);
    return app as unknown as ReturnType<typeof createServerClient>;
  }

  return createServerClient(
    url || PLACEHOLDER_URL,
    anonKey || PLACEHOLDER_KEY,
    {
      cookies: {
        getAll: () => cookieStore.getAll(),
        setAll: (cookiesToSet: SupabaseCookie[]) => {
          try {
            cookiesToSet.forEach(({ name, value, options }) => cookieStore.set(name, value, options));
          } catch {}
        },
      },
    }
  );
}
