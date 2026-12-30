import { readMine } from "@/lib/app/mine";
import { run } from "@/lib/app/run";

/** The top of Me: the last twelve months of writing and what they came to, or one whole year with ?year=2026. */
export const GET = (request: Request) => run("mine", (person) => readMine(person, new URL(request.url).searchParams.get("year")));
