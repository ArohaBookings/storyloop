import type { NextRequest } from "next/server";
import { changeMoment, deleteMoment } from "@/lib/app/moments";
import { run } from "@/lib/app/run";

type Context = { params: Promise<{ id: string }> };

/** Changes the words, the child, the time or what becomes of it: only what is sent. */
export const PATCH = (request: NextRequest, context: Context) => run("moment change", async (person) => changeMoment(person, (await context.params).id, await request.json().catch(() => null)));

/** Deletes it for good. */
export const DELETE = (_request: NextRequest, context: Context) => run("moment delete", async (person) => deleteMoment(person, (await context.params).id));
