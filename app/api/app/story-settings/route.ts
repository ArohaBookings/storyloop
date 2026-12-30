import { putStorySettings } from "@/lib/app/story-settings";

/** Story settings in the iPhone app: lib/app/story-settings.ts. */
export const PUT = (request: Request) => putStorySettings(request);
