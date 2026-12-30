import { readPickup } from "@/lib/app/the-day";
import { runTool } from "@/lib/app/tools";

/** The pickup brief: one true thing to say about each child. */
export const GET = () => runTool("pickup", "pickupBrief", readPickup);
