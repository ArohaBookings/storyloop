import { postTransactions } from "@/lib/app/store";

/** What Apple signed after somebody bought a plan in the iPhone app: lib/app/store.ts. */
export const POST = (request: Request) => postTransactions(request);

/** Apple may be asked twice whether its certificate still holds. */
export const maxDuration = 60;
