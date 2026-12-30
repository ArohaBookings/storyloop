import type { NextRequest } from "next/server";
import { readYear } from "@/lib/app/over-time";
import { run } from "@/lib/app/run";

/** The year in one tap: this teaching year, or the one before (?year=). On every plan. */
export const GET = (request: NextRequest) => run("year", (person) => readYear(person, request.nextUrl.searchParams.get("year")));
