## Why

`/settings/integrations` shows a hardcoded "Не налаштовано" badge for every integration, although all three run in production, and the PrivatBank / DubiDoc interval fields are saved but never read: the cron schedule is hardcoded in the dispatcher. The page therefore misreports status and offers controls that do nothing.

## What Changes

- Integration cards on `/settings/integrations` show the live status from `integration_health` (same card as the dashboard): "Працює" / "Помилка" / "Ще не запускалось", last success time, last error.
- The cron dispatcher asks the web service which jobs are due (`GET /api/cron/due`); the answer is computed from `privatbank_polling_interval_minutes` and `dubidoc_poll_interval_hours`.
- The `cron` service ticks every 15 minutes (`*/15 * * * *`) instead of hourly, so the PrivatBank interval is a multiple of 15 minutes (minimum 15); the form validates this.
- Integration times are displayed in Kyiv time on both pages (the server runs in UTC).

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `deployment`: cron service schedule and how the dispatcher decides which endpoints to call.
- `settings`: interval validation and effect; integration cards show live status instead of a placeholder.
- `payments-ingest`: PrivatBank poll cadence follows the configured interval.

## Impact

- Code: `lib/cron/due-jobs.ts` (new), `app/api/cron/due/route.ts` (new), `scripts/cron-dispatch.mjs`, `scripts/cron-schedule.mjs` (removed), `app/components/integration-health-card.tsx` (new, extracted from the dashboard), `app/(settings)/settings/integrations/*`, `app/(dashboard)/page.tsx`.
- Infrastructure: `.railway/railway.ts` — `cron` schedule `*/15 * * * *`; applied with `railway config apply` after the code is deployed.
- No database changes; defaults (60 min / 6 h / 04:00 UTC) keep today's behaviour.
