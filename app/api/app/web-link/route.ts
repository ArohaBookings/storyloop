import { makeWebLink } from "@/lib/app/web-link";

/** A page of the website for the iPhone app to open, already signed in: lib/app/web-link.ts. */
export const POST = (request: Request) => makeWebLink(request);
