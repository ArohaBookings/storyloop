import { readValue } from "@/lib/app/for-leaders";
import { runTool } from "@/lib/app/tools";

/** The value dashboard, from this person's own stories. */
export const GET = () => runTool("value", "directorRoiDashboard", readValue);
