import { postNotification } from "@/lib/app/store";

/** Apple's own notices about renewals, refunds and endings: lib/app/store.ts. */
export const POST = (request: Request) => postNotification(request);

export const maxDuration = 60;
