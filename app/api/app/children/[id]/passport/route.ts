import type { NextRequest } from "next/server";
import { readPassport } from "@/lib/app/child";
import { runTool } from "@/lib/app/tools";

/** What is in the learning passport. The file itself is GET /api/passport/[childId]. */
export const GET = (_request: NextRequest, context: { params: Promise<{ id: string }> }) => runTool("passport", "learningPassport", async (person) => readPassport(person, (await context.params).id));
