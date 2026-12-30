import type { NextRequest } from "next/server";
import { POST as website } from "@/app/api/children/[id]/statement/route";
import { run } from "@/lib/app/run";
import { draftForTheApp } from "@/lib/app/statement-draft";

/** One model call, usually 15 to 30 seconds, as for POST /api/children/[id]/statement. */
export const maxDuration = 60;

/** The same from what is saved about a child: what POST /api/children/[id]/statement takes, and freeLeft with the answer. */
export const POST = (request: NextRequest, context: { params: Promise<{ id: string }> }) =>
  run("statement about a child", (person) => draftForTheApp(request, person, (untouched) => website(untouched, context)));
