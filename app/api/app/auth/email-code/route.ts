import { emailCode } from "@/lib/app/email-code";

/** A code to type in the iPhone app, to sign in or to choose a new password: lib/app/email-code.ts. */
export const POST = (request: Request) => emailCode(request);
