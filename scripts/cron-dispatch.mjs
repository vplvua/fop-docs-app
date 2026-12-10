#!/usr/bin/env node
// Hourly cron dispatcher for the Railway `cron` service (.railway/railway.ts).
//
// Railway allows one schedule per service, so a single hourly run fans out to
// the three cron endpoints of the web service:
//   - privatbank-poll — every hour
//   - dubidoc-poll    — every 6 hours (00, 06, 12, 18 UTC)
//   - moeosbb-sync    — daily at 04:00 UTC (the route itself checks the
//                       admin-configured schedule and may skip)
//
// The process must exit when done — Railway skips the next run otherwise.

import process from "node:process";

import { jobsForRun } from "./cron-schedule.mjs";

const { APP_URL, CRON_SECRET } = process.env;
if (!APP_URL || !CRON_SECRET) {
  console.error("APP_URL and CRON_SECRET are required.");
  process.exit(1);
}

const jobs = jobsForRun(new Date());

let failed = false;
for (const job of jobs) {
  const url = new URL(`/api/cron/${job}`, APP_URL);
  try {
    const res = await fetch(url, {
      headers: { authorization: `Bearer ${CRON_SECRET}` },
      signal: AbortSignal.timeout(10 * 60 * 1000),
    });
    const body = (await res.text()).slice(0, 2000);
    console.log(JSON.stringify({ event: "cron.dispatch", job, status: res.status, body }));
    if (!res.ok) failed = true;
  } catch (err) {
    failed = true;
    const error = err instanceof Error ? err.message : String(err);
    console.error(JSON.stringify({ event: "cron.dispatch_error", job, error }));
  }
}

process.exit(failed ? 1 : 0);
