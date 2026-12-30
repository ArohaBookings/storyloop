import type { NextRequest } from "next/server";
import { readEvidence } from "@/lib/app/for-leaders";
import { run } from "@/lib/app/run";

/** The evidence pack (?period=term, 90 or year; ?scope=team, mine or sample). A leader of a centre may open it whatever their own plan is, so the plan is checked inside. */
export const GET = (request: NextRequest) => run("evidence", (person) => readEvidence(person, request.nextUrl.searchParams));
