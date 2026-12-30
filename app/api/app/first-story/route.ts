import type { NextRequest } from "next/server";
import { writeFirstStory } from "@/lib/app/first-story";
import { runOpen } from "@/lib/app/run";

/** The writer has its own time limits, and this does a little before and after. */
export const maxDuration = 90;

/** One story before there is an account, for each phone. Nothing about it is saved. */
export const POST = (request: NextRequest) => runOpen("first story", () => writeFirstStory(request));
