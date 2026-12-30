import { startCentre } from "@/lib/app/centre-start";

/** A centre started free from the app, with no card: lib/app/centre-start.ts. */
export const POST = (request: Request) => startCentre(request);
export const maxDuration = 60;
