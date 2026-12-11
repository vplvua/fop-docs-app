import { after, NextResponse } from "next/server";

import { pollDubidocStatuses } from "@/lib/edo/poll-dubidoc";
import { logger } from "@/lib/logging";

// One poll at a time per process: a run takes minutes (see below), so a second
// trigger while one is in flight would only double the DubiDoc rate-limit hits.
let running = false;

async function runPoll(): Promise<void> {
  const startedAt = Date.now();
  try {
    const result = await pollDubidocStatuses();
    logger.info(
      { event: "cron.dubidoc_poll", durationMs: Date.now() - startedAt, ...result },
      "DubiDoc poll complete",
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown error";
    logger.error({ event: "cron.dubidoc_poll_error", error: message }, "DubiDoc poll failed");
  } finally {
    running = false;
  }
}

/**
 * Starts the DubiDoc status poll and answers 202 immediately. DubiDoc
 * rate-limits status requests, so polling every pending act takes far longer
 * (20+ minutes at ~260 acts) than the 5-minute limit of Railway's HTTP edge;
 * awaiting the poll made the cron dispatcher see a 502 while the work itself
 * carried on. The outcome is reported in the logs (`cron.dubidoc_poll`) and in
 * `integration_health`, which feeds the dashboard banner.
 */
export function GET(request: Request) {
  const authHeader = request.headers.get("authorization");
  if (authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (running) {
    logger.info({ event: "cron.dubidoc_poll_skipped" }, "DubiDoc poll already running");
    return NextResponse.json({ started: false, reason: "already_running" }, { status: 202 });
  }

  running = true;
  after(runPoll);
  return NextResponse.json({ started: true }, { status: 202 });
}
