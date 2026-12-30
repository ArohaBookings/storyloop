import { connection } from "@/lib/app/connection";
import { consumeRateLimit } from "@/lib/rate-limit";

/**
 * How many letters that let somebody in may be asked for (29 Dec 2026): a code
 * for the app, a link for the website, a new password. Three doors to one inbox,
 * so they are counted together, beside each door's own count of three in a
 * quarter of an hour.
 *
 * By the hour and not by the day: whoever knows an address could use up a day's
 * letters in minutes, and its owner would get none until the next one. In an hour
 * the last letter is still good, and by the time it is not, another can be sent.
 */
const FROM_ONE_CONNECTION = 20;
const TO_ONE_INBOX = 6;
const HOUR = 3600;

/** Somebody with a list of addresses. */
export const mayAsk = (request: Pick<Request, "headers">) => consumeRateLimit({ scope: "sign-in-letters-from", key: connection(request), limit: FROM_ONE_CONNECTION, windowSeconds: HOUR });

/** Somebody filling one inbox from everywhere. When it is no, answer as if it had been sent: they would learn that the inbox is being filled. */
export const mayWriteTo = (email: string) => consumeRateLimit({ scope: "sign-in-letters-to", key: email.trim().toLowerCase(), limit: TO_ONE_INBOX, windowSeconds: HOUR });
