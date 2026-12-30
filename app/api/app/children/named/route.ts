import type { NextRequest } from "next/server";
import { readNamedPage } from "@/lib/app/child";
import { jsonBody } from "@/lib/app/json-body";
import { run } from "@/lib/app/run";

/** The page of a child who is only a name in stories: { name }. A POST, so the name is never in an address. */
export const POST = (request: NextRequest) => run("named child", async (person) => readNamedPage(person, await jsonBody(request)));
