import type { NextRequest } from "next/server";
import { changeRoom } from "@/lib/app/room";
import { run } from "@/lib/app/run";

/** Changes a sorted room: { room, changes }. No model is asked and nothing is kept. */
export const POST = (request: NextRequest) => run("room change", async (person) => changeRoom(person, await request.json().catch(() => null)));
