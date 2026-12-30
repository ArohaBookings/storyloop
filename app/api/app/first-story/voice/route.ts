import type { NextRequest } from "next/server";
import { firstVoice } from "@/lib/app/first-words";
import { runOpen } from "@/lib/app/run";

export const runtime = "nodejs";
/** One slow answer from the voice model (90 seconds at most) and a second try. */
export const maxDuration = 120;

/** A voice note before there is an account: { file, framework, installId, humanPass?, humanProof? }. The sound is never kept. */
export const POST = (request: NextRequest) => runOpen("first voice", () => firstVoice(request));
