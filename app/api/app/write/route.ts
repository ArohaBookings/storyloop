import type { NextRequest } from "next/server";
import { run } from "@/lib/app/run";
import { writeStory } from "@/lib/app/write";

/** The writer has its own 60 seconds, and this does a little before and after. Shorter than the place it keeps (lib/app/write.ts). */
export const maxDuration = 90;

/** Writes a story, once: the body of /api/generate with { writeId, since, observedAt?, momentId? }. 202 means it is still being written. */
export const POST = (request: NextRequest) => run("write", (person) => writeStory(person, request));
