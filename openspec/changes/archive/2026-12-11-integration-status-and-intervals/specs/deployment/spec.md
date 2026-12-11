## MODIFIED Requirements

### Requirement: Scheduled jobs via the cron service

Scheduled work SHALL be triggered by a Railway service named `cron`, configured in `.railway/railway.ts` with schedule `*/15 * * * *` (UTC), which runs `scripts/cron-dispatch.mjs` and exits. On each run the dispatcher SHALL first call `GET /api/cron/due` on the `web` service and then call `GET /api/cron/<job>` for every job the response lists. Each call SHALL carry `Authorization: Bearer ${CRON_SECRET}` and target `APP_URL`. The dispatcher SHALL exit non-zero if the due-jobs call or any job call fails.

`GET /api/cron/due` SHALL reject requests without a valid `CRON_SECRET` with `401` and otherwise return `{ "jobs": [...] }` computed from the settings: the run time SHALL be rounded to the nearest 15-minute tick; `privatbank-poll` is due when the tick is a multiple of `privatbank_polling_interval_minutes`, `dubidoc-poll` when it is a multiple of `dubidoc_poll_interval_hours`, both counted from the UTC epoch; `moeosbb-sync` is due at the 04:00 UTC tick (after the 03:00 hosting replica refresh). An interval that is not a multiple of 15 minutes SHALL be rounded up to one.

Covers: TC-HOST-02, FR-SET-06.

#### Scenario: Ordinary hour with default intervals

- **WHEN** the dispatcher starts at 09:02 UTC with intervals 60 min / 6 h
- **THEN** it SHALL call only `privatbank-poll`

#### Scenario: Quarter-hour tick with default intervals

- **WHEN** the dispatcher starts at 09:15 UTC with intervals 60 min / 6 h
- **THEN** it SHALL call no job endpoint and exit zero

#### Scenario: Six-hour mark

- **WHEN** the dispatcher starts at 12:01 UTC with intervals 60 min / 6 h
- **THEN** it SHALL call `privatbank-poll` and `dubidoc-poll`

#### Scenario: Daily sync hour

- **WHEN** the dispatcher starts at 04:03 UTC with intervals 60 min / 6 h
- **THEN** it SHALL call `privatbank-poll` and `moeosbb-sync`, and SHALL NOT call `dubidoc-poll`

#### Scenario: Admin shortens the PrivatBank interval

- **WHEN** `privatbank_polling_interval_minutes` is 30 and the dispatcher starts at 09:30 UTC
- **THEN** it SHALL call `privatbank-poll`

#### Scenario: Endpoint failure is visible

- **WHEN** a cron endpoint responds with a non-2xx status or the request throws
- **THEN** the dispatcher SHALL log the failure, still attempt the remaining jobs, and exit non-zero

#### Scenario: Due-jobs call fails

- **WHEN** `GET /api/cron/due` responds with a non-2xx status or the request throws
- **THEN** the dispatcher SHALL log the failure, call no job endpoint, and exit non-zero
