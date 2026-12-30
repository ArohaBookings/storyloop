import type { NextRequest } from "next/server";
import { readPlanning } from "@/lib/app/for-leaders";
import { runTool } from "@/lib/app/tools";

/** The planning board, before any brief is asked for. ?scope=team or mine, for a leader whose team shares. */
export const GET = (request: NextRequest) => runTool("planning", "planningBoard", (person) => readPlanning(person, request.nextUrl.searchParams.get("scope")));
