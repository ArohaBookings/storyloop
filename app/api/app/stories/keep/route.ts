import type { NextRequest } from "next/server";
import { keepStory } from "@/lib/app/keep";
import { run } from "@/lib/app/run";

/** Puts the first story in the new account: { note, story, framework, at, childName?, ageGroup?, observedAt?, extras? }. */
export const POST = (request: NextRequest) => run("keep", async (person) => keepStory(person, await request.json().catch(() => null)));
