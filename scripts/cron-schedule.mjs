// Pure schedule logic for scripts/cron-dispatch.mjs (kept separate so it can be
// unit-tested without running the dispatcher).

const HALF_HOUR_MS = 30 * 60 * 1000;

/**
 * Which cron endpoints are due for a dispatcher run that started at `startedAt`.
 * Railway may start a scheduled run a few minutes off the hour, so the start
 * time is rounded to the nearest UTC hour.
 *
 * @param {Date} startedAt
 * @returns {string[]} endpoint names under /api/cron/
 */
export function jobsForRun(startedAt) {
  const hour = new Date(startedAt.getTime() + HALF_HOUR_MS).getUTCHours();
  const jobs = ["privatbank-poll"];
  if (hour % 6 === 0) jobs.push("dubidoc-poll");
  if (hour === 4) jobs.push("moeosbb-sync");
  return jobs;
}
