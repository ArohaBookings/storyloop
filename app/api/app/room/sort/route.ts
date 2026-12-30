import type { NextRequest } from "next/server";
import { sortRoom } from "@/lib/app/room";
import { run } from "@/lib/app/run";

/** Eight pieces at most, three at a time, 20 seconds each. */
export const maxDuration = 90;

/** Sorts a week of notes by child: { note, children?, room? }. `room` is the last answer's, when they went back to add to their notes. */
export const POST = (request: NextRequest) => run("room sort", async (person) => sortRoom(person, await request.json().catch(() => null)));
