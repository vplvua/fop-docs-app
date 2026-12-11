import { logger } from "@/lib/logging";

import { pollDubidocStatuses } from "./poll-dubidoc";

export type PollTrigger = "cron" | "manual";

/** Defers a task until after the current response is sent (Next's `after`). */
export type BackgroundScheduler = (task: () => Promise<void>) => void;

// The cron route and the dashboard server action live in different server
// bundles, so a plain module variable would not be shared between them.
const state = globalThis as typeof globalThis & { fopDocsDubidocPollRunning?: boolean };

export function isDubidocPollRunning(): boolean {
  return state.fopDocsDubidocPollRunning === true;
}

async function runPoll(trigger: PollTrigger): Promise<void> {
  const startedAt = Date.now();
  try {
    const result = await pollDubidocStatuses();
    logger.info(
      { event: "cron.dubidoc_poll", trigger, durationMs: Date.now() - startedAt, ...result },
      "DubiDoc poll complete",
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown error";
    logger.error(
      { event: "cron.dubidoc_poll_error", trigger, error: message },
      "DubiDoc poll failed",
    );
  } finally {
    state.fopDocsDubidocPollRunning = false;
  }
}

/**
 * Starts the DubiDoc status poll in the background unless one is already in
 * flight. DubiDoc rate-limits status requests, so polling every pending act
 * takes 20+ minutes at ~260 acts — far beyond the 5-minute limit of the hosting
 * HTTP edge — which is why no caller may await it. The outcome is reported in
 * the logs (`cron.dubidoc_poll`) and in `integration_health`.
 *
 * @returns `true` if a poll was started, `false` if one was already running.
 */
export function startDubidocPoll(schedule: BackgroundScheduler, trigger: PollTrigger): boolean {
  if (isDubidocPollRunning()) {
    logger.info({ event: "cron.dubidoc_poll_skipped", trigger }, "DubiDoc poll already running");
    return false;
  }
  state.fopDocsDubidocPollRunning = true;
  schedule(() => runPoll(trigger));
  return true;
}
