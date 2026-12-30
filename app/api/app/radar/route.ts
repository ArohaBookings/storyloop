import type { NextRequest } from "next/server";
import { readRadar } from "@/lib/app/radar";
import { run } from "@/lib/app/run";

/** Who has not been noticed lately. ?team=1 for a leader whose team shares, whatever their own plan is, so the plan is checked inside. */
export const GET = (request: NextRequest) => run("radar", (person) => readRadar(person, request.nextUrl.searchParams));
