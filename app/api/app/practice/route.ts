import { readPractice } from "@/lib/app/over-time";
import { runTool } from "@/lib/app/tools";

/** What you came back to: the next steps returned to twice or more. */
export const GET = () => runTool("practice", "practiceSignals", readPractice);
