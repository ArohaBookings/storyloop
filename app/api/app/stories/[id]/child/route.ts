import type { NextRequest } from "next/server";
import { jsonBody } from "@/lib/app/json-body";
import { moveStory } from "@/lib/app/move";
import { run } from "@/lib/app/run";

/** Moves a story to another child: { childId }, or { name } for one nobody has saved. */
export const PATCH = (request: NextRequest, context: { params: Promise<{ id: string }> }) => run("story move", async (person) => moveStory(person, (await context.params).id, await jsonBody(request)));
