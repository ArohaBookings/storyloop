import type { NextRequest } from "next/server";
import { readThreads } from "@/lib/app/over-time";
import { runTool } from "@/lib/app/tools";

/** Learning threads: what keeps showing up, for everyone or for one child (?childId=). */
export const GET = (request: NextRequest) => runTool("threads", "learningThreads", (person) => readThreads(person, request.nextUrl.searchParams.get("childId")));
