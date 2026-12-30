import type { NextRequest } from "next/server";
import { run } from "@/lib/app/run";
import { voiceToWords } from "@/lib/app/voice";

export const runtime = "nodejs";
/** One slow answer from the voice model (90 seconds at most) and a second try. */
export const maxDuration = 120;

/** A recording of somebody signed in: { file, framework?, mode?: "room", names? }. The sound is never kept. */
export const POST = (request: NextRequest) => run("voice", (person) => voiceToWords(request, person));
