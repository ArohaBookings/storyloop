import type { NextRequest } from "next/server";
import { run } from "@/lib/app/run";
import { searchStories } from "@/lib/app/stories";

/** Find a child or a word ({ q }), or the stories of a child who is only a name ({ name }). A POST, so neither is ever in an address. */
export const POST = (request: NextRequest) => run("story search", async (person) => searchStories(person, await request.json().catch(() => null)));
