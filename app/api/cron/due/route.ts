import { NextResponse } from "next/server";

import { dueJobs } from "@/lib/cron/due-jobs";
import { getPollingIntervals } from "@/lib/settings";

/**
 * Tells the cron dispatcher (`scripts/cron-dispatch.mjs`) which endpoints are
 * due right now, according to the intervals saved on `/settings/integrations`.
 * The dispatcher has no database access, so the decision is made here.
 */
export async function GET(request: Request) {
  const authHeader = request.headers.get("authorization");
  if (authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { privatbankMinutes, dubidocHours } = await getPollingIntervals();
  return NextResponse.json({ jobs: dueJobs(new Date(), { privatbankMinutes, dubidocHours }) });
}
