import { addressProved } from "@/lib/app/proved";

/** A code from their inbox has just signed them in: lib/app/proved.ts. */
export const POST = (request: Request) => addressProved(request);
