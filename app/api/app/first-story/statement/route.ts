import type { NextRequest } from "next/server";
import { writeFirstStatement } from "@/lib/app/first-statement";
import { runOpen } from "@/lib/app/run";

/** One model call, usually 15 to 30 seconds, as for POST /api/statement-from-notes. */
export const maxDuration = 60;

/** One statement or summary before there is an account, for each phone. Nothing about it is saved. */
export const POST = (request: NextRequest) => runOpen("first statement", () => writeFirstStatement(request));
