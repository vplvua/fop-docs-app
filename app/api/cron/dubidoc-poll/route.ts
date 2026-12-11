import { after, NextResponse } from "next/server";

import { startDubidocPoll } from "@/lib/edo/poll-runner";

/**
 * Starts the DubiDoc status poll and answers 202 immediately — the poll runs
 * for 20+ minutes, longer than the hosting HTTP edge allows a request to stay
 * open (see `lib/edo/poll-runner.ts`).
 */
export function GET(request: Request) {
  const authHeader = request.headers.get("authorization");
  if (authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const started = startDubidocPoll(after, "cron");
  return NextResponse.json(started ? { started } : { started, reason: "already_running" }, {
    status: 202,
  });
}
