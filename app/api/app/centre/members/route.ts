import type { NextRequest } from "next/server";
import { changeRole } from "@/lib/app/centre-members";
import { jsonBody } from "@/lib/app/json-body";
import { run } from "@/lib/app/run";

/** Makes somebody in the team a leader, or an educator again: { userId, role }. Only for the person who set up the centre. */
export const PATCH = (request: NextRequest) => run("centre role", async (person) => changeRole(person, await jsonBody(request)));
