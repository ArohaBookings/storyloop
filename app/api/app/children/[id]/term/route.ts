import type { NextRequest } from "next/server";
import { readTermReport } from "@/lib/app/child";
import { runTool } from "@/lib/app/tools";

/** The term report. */
export const GET = (_request: NextRequest, context: { params: Promise<{ id: string }> }) => runTool("term report", "termWeather", async (person) => readTermReport(person, (await context.params).id));
