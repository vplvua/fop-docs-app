/**
 * Decides which cron endpoints are due for a dispatcher tick, from the
 * admin-configured intervals (`/settings/integrations`).
 *
 * The Railway `cron` service ticks every {@link TICK_MINUTES} minutes; a job is
 * due when the tick falls on a multiple of its interval, counted from the UTC
 * epoch — so the default 60 min / 6 h land on the hour and on 00/06/12/18 UTC.
 *
 * Pure — no Next.js / DB imports.
 */

export const TICK_MINUTES = 15;

/** Daily MoeOSBB sync slot: 04:00 UTC, after the 03:00 replica refresh. */
const MOEOSBB_SYNC_MINUTE_OF_DAY = 4 * 60;

const MINUTES_PER_DAY = 24 * 60;

export type CronJob = "privatbank-poll" | "dubidoc-poll" | "moeosbb-sync";

export interface CronIntervals {
  privatbankMinutes: number;
  dubidocHours: number;
}

/** Rounds an interval up to a whole number of ticks (at least one). */
export function toTickMultiple(minutes: number): number {
  if (!Number.isFinite(minutes) || minutes <= TICK_MINUTES) return TICK_MINUTES;
  return Math.ceil(minutes / TICK_MINUTES) * TICK_MINUTES;
}

/**
 * Railway may start a scheduled run a few minutes off the mark, so `now` is
 * rounded to the nearest tick before the intervals are checked.
 *
 * `moeosbb-sync` is listed once a day; its handler still applies the
 * admin-configured schedule (daily / first / last / manual) and may skip.
 */
export function dueJobs(now: Date, intervals: CronIntervals): CronJob[] {
  const tickMs = TICK_MINUTES * 60 * 1000;
  const slotMinutes = Math.round(now.getTime() / tickMs) * TICK_MINUTES;

  const jobs: CronJob[] = [];
  if (slotMinutes % toTickMultiple(intervals.privatbankMinutes) === 0) {
    jobs.push("privatbank-poll");
  }
  if (slotMinutes % toTickMultiple(intervals.dubidocHours * 60) === 0) {
    jobs.push("dubidoc-poll");
  }
  if (slotMinutes % MINUTES_PER_DAY === MOEOSBB_SYNC_MINUTE_OF_DAY) {
    jobs.push("moeosbb-sync");
  }
  return jobs;
}
