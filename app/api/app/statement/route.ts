import type { NextRequest } from "next/server";
import { run } from "@/lib/app/run";
import { readStatementScreen } from "@/lib/app/statement";

/** What the statement screen needs. ?zone=Australia/Melbourne picks the first place. The writing is POST /api/app/statement/from-notes or /child/[id]. */
export const GET = (request: NextRequest) => run("statement", (person) => readStatementScreen(person, request.nextUrl.searchParams.get("zone")));
