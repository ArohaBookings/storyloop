/**
 * What is written on a login when its address has been proved (lib/auth/prove-address.ts), read
 * without anything else coming along: by a letter whose code was typed, or by Google or Apple.
 * Only the server can write it (app_metadata).
 */
export const PROVED_AT = "storyloop_address_proved_at";
/** Which address it was. An account can be given another one later, and nothing has been proved about that. */
export const PROVED_ADDRESS = "storyloop_proved_address";

type Login = { email?: string | null; app_metadata?: Record<string, unknown> | null };
export const stamped = (login: Login, what: string): boolean => Boolean(login.app_metadata?.[what]) && Boolean(login.email) && login.app_metadata?.[PROVED_ADDRESS] === login.email;
