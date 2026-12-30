import { readReliever } from "@/lib/app/the-day";
import { runTool } from "@/lib/app/tools";

/** The reliever brief: the room on one page. */
export const GET = () => runTool("reliever", "relieverBrief", readReliever);
