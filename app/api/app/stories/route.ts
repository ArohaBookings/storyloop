import type { NextRequest } from "next/server";
import { run } from "@/lib/app/run";
import { listStories } from "@/lib/app/stories";

/** Every story, one of four lists (?show=check, leader, family or noname), or one child's (?childId=), a page at a time (?limit=, ?cursor=). */
export const GET = (request: NextRequest) => run("stories", (person) => listStories(person, request.nextUrl.searchParams));
