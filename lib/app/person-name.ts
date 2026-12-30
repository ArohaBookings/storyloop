import { educatorFirstName } from "@/lib/story-check";

/** What somebody typed as their name: one line, up to 80 letters, a capital to start with if they gave none. Null when it is not a name. */
export function cleanName(typed: unknown): string | null {
  const name = typeof typed === "string" ? typed.replace(/[\p{C}\s]+/gu, " ").trim() : "";
  const letters = [...name];
  if (letters.length > 80 || !/\p{L}/u.test(name) || name.includes("@")) return null;
  return /\p{Lu}/u.test(name) ? name : `${letters[0].toLocaleUpperCase("en-NZ")}${letters.slice(1).join("")}`;
}

/**
 * What the app may call somebody. The database fills a new profile's name with
 * the start of the address (handle_new_user), which is not a name: nobody should
 * be greeted "Kia ora k4t9w2zq8m". Typed names keep a capital, so "Rewa" with the
 * address rewa@ is a name and "rewa" is the filler. Pure.
 */
export function knownName(fullName: string | null | undefined, addresses: Array<string | null | undefined>): { name: string | null; firstName: string | null } {
  const name = (fullName ?? "").trim();
  const first = educatorFirstName(name);
  const filler = !/\p{Lu}/u.test(name) && addresses.some((address) => address && address.split("@")[0] === name);
  return first === "An educator" || filler ? { name: null, firstName: null } : { name, firstName: first };
}
