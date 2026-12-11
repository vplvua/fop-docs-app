## Context

The Railway `cron` service runs `scripts/cron-dispatch.mjs` on one schedule and has only `APP_URL` and `CRON_SECRET` — no database access. Intervals live in the `settings` table of the web service.

## Decisions

1. **The web service decides what is due.** New `GET /api/cron/due` (same `CRON_SECRET` guard) returns `{ jobs: [...] }`; the dispatcher calls it first, then the listed endpoints. Alternative — each endpoint skipping itself when not due — was rejected: a manual `curl` or `railway cron run` of one endpoint would then be silently skipped depending on the minute.
2. **15-minute tick.** Railway permits one schedule per service; `*/15 * * * *` gives the PrivatBank field a useful resolution without 288 runs a day. The interval must be a multiple of 15; legacy values are rounded up to a tick multiple when read.
3. **Stateless slot arithmetic.** A job is due when the tick (start time rounded to the nearest 15 min) is a multiple of its interval counted from the UTC epoch. No "last run" state, so a failed run is not retried early and defaults land exactly on today's times (hourly; 00/06/12/18 UTC).
4. **MoeOSBB sync stays at 04:00 UTC** (after the 03:00 replica refresh); its handler keeps applying the daily/first/last/manual schedule.
5. **One status card component** (`app/components/integration-health-card.tsx`) for the dashboard and the settings page, so the two cannot disagree. Times use `Europe/Kyiv`.

## Risks / Trade-offs

- If `/api/cron/due` fails, nothing runs for that tick and the run is marked failed → visible in `railway cron list`; the next tick retries.
- Between the code deploy and `railway config apply` the dispatcher still ticks hourly — behaviour equals the defaults.
- A DubiDoc interval shorter than the poll duration (~25 min at 260 acts) is harmless: the in-flight guard skips the overlap.
