import { readOwner } from "@/lib/app/owner-people";
import { runOpen } from "@/lib/app/run";

/** The owner's page. Anybody else is told there is no such page: lib/app/owner.ts. */
export const GET = (request: Request) => runOpen("owner", () => readOwner(undefined, new URL(request.url).searchParams.get("fresh") === "1"));
export const maxDuration = 60;
