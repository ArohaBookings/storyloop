import { openWebLink } from "@/lib/app/web-link";

/** Where a page opened from the iPhone app lands, already signed in: lib/app/web-link.ts. */
export const GET = (request: Request) => openWebLink(request);
