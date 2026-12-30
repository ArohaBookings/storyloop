import type { NextRequest } from "next/server";
import { readNote } from "@/lib/app/note";
import { run, runOpen } from "@/lib/app/run";

/** What is in this note. Works before there is an account; a sign-in that has run out is refused, so the app can renew it. */
export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => null);
  return request.headers.get("authorization") ? run("note", (person) => readNote(person, body)) : runOpen("note", () => readNote(null, body));
}
