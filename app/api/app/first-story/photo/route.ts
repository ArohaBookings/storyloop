import type { NextRequest } from "next/server";
import { firstPhoto } from "@/lib/app/first-words";
import { runOpen } from "@/lib/app/run";

export const runtime = "nodejs";
export const maxDuration = 60;

/** A photo of notes before there is an account: { file, installId, humanPass?, humanProof? }. The photo is never kept. */
export const POST = (request: NextRequest) => runOpen("first photo", () => firstPhoto(request));
