#!/usr/bin/env node
// Cron dispatcher for the Railway `cron` service (.railway/railway.ts).
//
// Railway allows one schedule per service, so a single run every 15 minutes
// fans out to the cron endpoints of the web service. Which ones are due is
// decided by the web service (`GET /api/cron/due`, lib/cron/due-jobs.ts) from
// the intervals the admin saved on /settings/integrations — this script has no
// database access.
//
// The process must exit when done — Railway skips the next run otherwise.

import process from "node:process";

const { APP_URL, CRON_SECRET } = process.env;
if (!APP_URL || !CRON_SECRET) {
  console.error("APP_URL and CRON_SECRET are required.");
  process.exit(1);
}

const KNOWN_JOBS = new Set(["privatbank-poll", "dubidoc-poll", "moeosbb-sync"]);
const headers = { authorization: `Bearer ${CRON_SECRET}` };

function fail(job, err) {
  const error = err instanceof Error ? err.message : String(err);
  console.error(JSON.stringify({ event: "cron.dispatch_error", job, error }));
}

async function fetchDueJobs() {
  const res = await fetch(new URL("/api/cron/due", APP_URL), {
    headers,
    signal: AbortSignal.timeout(60 * 1000),
  });
  if (!res.ok) throw new Error(`status ${res.status}`);
  const { jobs } = await res.json();
  if (!Array.isArray(jobs) || jobs.some((job) => !KNOWN_JOBS.has(job))) {
    throw new Error("unexpected response");
  }
  return jobs;
}

let jobs;
try {
  jobs = await fetchDueJobs();
} catch (err) {
  fail("due", err);
  process.exit(1);
}
console.log(JSON.stringify({ event: "cron.due", jobs }));

let failed = false;
for (const job of jobs) {
  try {
    const res = await fetch(new URL(`/api/cron/${job}`, APP_URL), {
      headers,
      signal: AbortSignal.timeout(10 * 60 * 1000),
    });
    const body = (await res.text()).slice(0, 2000);
    console.log(JSON.stringify({ event: "cron.dispatch", job, status: res.status, body }));
    if (!res.ok) failed = true;
  } catch (err) {
    failed = true;
    fail(job, err);
  }
}

process.exit(failed ? 1 : 0);
