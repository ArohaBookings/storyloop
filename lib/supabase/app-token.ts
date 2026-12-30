/**
 * The iPhone app signs in to the same Supabase as the website, and sends the
 * person's own access token with each request, where a browser sends cookies.
 * Every route that calls createClient() then works for both (29 Dec 2026).
 *
 * A token in a header is never sent by a browser on its own, so another site
 * cannot borrow it: this opens nothing a cookie does not already open. The
 * token is only read here; Supabase checks it on every getUser().
 */
export const APP_HEADER = "x-storyloop-app";

export function appToken(headers: Pick<Headers, "get">): string | null {
  if (!headers.get(APP_HEADER)) return null;
  const match = /^Bearer ([\w-]+\.[\w-]+\.[\w-]+)$/.exec(headers.get("authorization")?.trim() ?? "");
  return match ? match[1] : null;
}

/** Which app asked, for counting and for the few answers that differ ("ios"). Never trusted for access. */
export function appPlatform(headers: Pick<Headers, "get">): "ios" | null {
  return headers.get(APP_HEADER) === "ios" ? "ios" : null;
}
