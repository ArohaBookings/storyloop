import { readLibrary } from "@/lib/app/library";
import { run } from "@/lib/app/run";

/** The Stories tab: who is next, and every child with their stories. */
export const GET = () => run("library", readLibrary);
