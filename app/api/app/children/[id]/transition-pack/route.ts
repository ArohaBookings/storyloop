import type { NextRequest } from "next/server";
import { makeTransitionPack } from "@/lib/app/child";
import { jsonBody } from "@/lib/app/json-body";
import { runTool } from "@/lib/app/tools";

/** One page for whoever has this child next: { audience?, destination?, storyIds? }. Saves nothing. */
export const POST = (request: NextRequest, context: { params: Promise<{ id: string }> }) => runTool("transition pack", "transitionPack", async (person) => makeTransitionPack(person, (await context.params).id, await jsonBody(request)));
