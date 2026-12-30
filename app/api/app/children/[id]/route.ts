import type { NextRequest } from "next/server";
import { readChildPage } from "@/lib/app/child";
import { run } from "@/lib/app/run";

/** One child: who they are, their stories, and what a delete would take with it. */
export const GET = (_request: NextRequest, context: { params: Promise<{ id: string }> }) => run("child", async (person) => readChildPage(person, (await context.params).id));
