import { completeOAuth } from "@/lib/auth/oauth-complete";

/** Finishes "Continue with Google", and with Apple in the iPhone app: lib/auth/oauth-complete.ts. */
export const POST = (request: Request) => completeOAuth(request);
