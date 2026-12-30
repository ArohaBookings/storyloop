import type { NextRequest } from "next/server";
import { jsonBody } from "@/lib/app/json-body";
import { joinNames } from "@/lib/app/move";
import { run } from "@/lib/app/run";

/** Years of stories may move, a hundred at a time, and a second press waits for the first. */
export const maxDuration = 60;

/** Two names, one child: { keepId } or { keepName }, and { otherName }, which is never a saved child. */
export const POST = (request: NextRequest) => run("same child", async (person) => joinNames(person, await jsonBody(request)));
