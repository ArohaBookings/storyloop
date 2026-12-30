import { NextRequest } from "next/server";
import { answer, refuse } from "@/lib/app/answers";
import { run } from "@/lib/app/run";
import { countedByMonth } from "@/lib/app/statement";
import { takeFreeStatement } from "@/lib/free-statements-server";

/**
 * Whether the website's own two statement routes count a free account by the month. They do in the January website; until
 * that is live they count by the hour and the day. tests/app-own-doors.test.ts holds this to what the routes really do.
 */
export const WEBSITE_COUNTS_BY_MONTH: boolean = false;

/**
 * A statement or summary drafted in the iPhone app (30 December 2026). The website's own route writes it, untouched. The app
 * says "3 a month", on a free account and in the free week, so whatever that route does not count that way is taken off the
 * month here first, with the same count the app's pages read (lib/app/statement.ts, lib/app/account.ts). No draft, and it
 * goes back.
 */
export const draftForTheApp = (request: NextRequest, website: (request: NextRequest) => Promise<Response>) =>
  run("statement draft", async (person) => {
    // Read once and built again, because the website's route reads it too (as lib/statement-gate-server.ts does).
    const untouched = new NextRequest(request.url, { method: "POST", headers: request.headers, body: await request.text() });
    const counted = await countedByMonth(person);
    if (!counted || (counted === "free account" && WEBSITE_COUNTS_BY_MONTH)) return website(untouched);

    const free = await takeFreeStatement(person.user.id, counted === "free week" ? { payToday: true } : {});
    if (free.refusal) return free.refusal;
    let made: Response;
    try {
      made = await website(untouched);
    } catch (error) {
      await free.giveBack();
      throw error;
    }
    if (made.ok) return answer({ ...(await made.json()), freeLeft: free.left });
    await free.giveBack();
    // The website's own limit by the hour, reached by tries that failed. "3 an hour" is not what the app says.
    return made.status === 429 ? refuse(429, "too_many", "That is a lot at once. Wait a little and try again.") : made;
  });
