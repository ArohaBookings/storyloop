import type { NextRequest } from "next/server";
import { listMoments, saveMoment } from "@/lib/app/moments";
import { run } from "@/lib/app/run";

/** The caught moments still waiting, newest first. */
export const GET = () => run("moments", listMoments);

/** Keeps one, with the id and the time the phone gave it. Sent twice, it is kept once. */
export const POST = (request: NextRequest) => run("moment", async (person) => saveMoment(person, await request.json().catch(() => null)));
