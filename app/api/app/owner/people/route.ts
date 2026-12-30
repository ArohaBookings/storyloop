import { readOwnerPeople } from "@/lib/app/owner-people";
import { runOpen } from "@/lib/app/run";

/** Finding somebody, for the owner. */
export const GET = (request: Request) => runOpen("owner people", () => readOwnerPeople(undefined, new URL(request.url).searchParams.get("find")));
