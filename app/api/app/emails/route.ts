import type { NextRequest } from "next/server";
import { changeEmails, readEmails } from "@/lib/app/emails";
import { jsonBody } from "@/lib/app/json-body";
import { run } from "@/lib/app/run";

/** Which emails they get, and which they have turned off. */
export const GET = () => run("emails", readEmails);
/** Turns one on or off: any of { tips, writing_day, monday }. Answers as GET does. */
export const PATCH = (request: NextRequest) => run("emails change", async (person) => changeEmails(person, await jsonBody(request)));
