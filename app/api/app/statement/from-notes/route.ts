import type { NextRequest } from "next/server";
import { POST as website } from "@/app/api/statement-from-notes/route";
import { draftForTheApp } from "@/lib/app/statement-draft";

/** One model call, usually 15 to 30 seconds, as for POST /api/statement-from-notes. */
export const maxDuration = 60;

/** A statement or summary from the educator's notes: what POST /api/statement-from-notes takes, and freeLeft with the answer. */
export const POST = (request: NextRequest) => draftForTheApp(request, website);
