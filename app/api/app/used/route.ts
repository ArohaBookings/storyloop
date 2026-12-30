import type { NextRequest } from "next/server";
import { runOpen } from "@/lib/app/run";
import { keepUsed } from "@/lib/app/used";

/** What is used in the app: { events: [{ e, at }], installId }, with or without an account. Always 204. */
export const POST = (request: NextRequest) => runOpen("used", () => keepUsed(request));
