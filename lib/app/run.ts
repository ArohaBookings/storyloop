import { failed } from "@/lib/app/answers";
import { appPerson, type AppPerson } from "@/lib/app/guard";

/**
 * One way in for the app's own routes (29 December 2026): who is asking first,
 * and anything unexpected is our own "failed", with the reason in our log only.
 * The log gets the reason and the route, never a name, a note or a search word.
 */
export function run(what: string, work: (person: AppPerson) => Promise<Response>): Promise<Response> {
  return runOpen(what, async () => {
    const person = await appPerson();
    return person instanceof Response ? person : work(person);
  });
}

/** The same, for the few routes that work before there is an account. */
export async function runOpen(what: string, work: () => Promise<Response>): Promise<Response> {
  try {
    return await work();
  } catch (error) {
    console.error(`App ${what} failed:`, error instanceof Error ? error.message : "unknown");
    return failed();
  }
}
