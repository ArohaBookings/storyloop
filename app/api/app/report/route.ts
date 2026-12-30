import { postReport } from "@/lib/app/report";

/** "Report a problem" in the iPhone app: lib/app/report.ts. */
export const POST = (request: Request) => postReport(request);
