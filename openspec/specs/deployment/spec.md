# deployment Specification

## Purpose

Where and how the system runs: Railway hosting (`web`, `Postgres`, `cron`), the Postgres connection, automatic migrations, the scheduled-job dispatcher, and the rule that builds need no database access. ADR D-043, D-044; runbook in `docs/operations.md`.

## Requirements

### Requirement: Hosting on Railway

The application SHALL run as a long-lived Node.js process (`next start`) in a Railway service named `web`, built from the `main` branch of the GitHub repository according to `.railway/railway.ts`. The service SHALL expose `/api/health` as its deployment healthcheck. The codebase SHALL NOT depend on Vercel packages or configuration (`vercel.ts`, `@vercel/*`).

Covers: TC-HOST-01, TC-HOST-03, NFR-AVAIL-01.

#### Scenario: Push to main deploys

- **WHEN** a commit lands on `main`
- **THEN** Railway SHALL build and deploy the `web` service, switching traffic only after `/api/health` responds successfully

#### Scenario: No Vercel artifacts

- **WHEN** the repository is searched for `vercel.ts` or `@vercel/` dependencies
- **THEN** none SHALL be found

### Requirement: Postgres via node-postgres

The data layer SHALL connect to PostgreSQL through `pg` and `drizzle-orm/node-postgres` using a single connection pool configured from `POSTGRES_URL`. Transactions and ordinary queries SHALL use the same pool. In production `POSTGRES_URL` SHALL reference the Railway Postgres service over the private network; locally it SHALL point at the Postgres container defined in `docker-compose.yml`. The pool SHALL NOT open a connection at module import time.

Covers: TC-DB-01.

#### Scenario: Missing connection string

- **WHEN** the application starts without `POSTGRES_URL`
- **THEN** it SHALL fail fast with an error naming the variable

#### Scenario: Transaction on the shared pool

- **WHEN** code calls `dbPool.transaction(...)`
- **THEN** it SHALL run on the same node-postgres pool as `db` queries, with row locks (`FOR UPDATE`) honoured

### Requirement: Migrations applied before each deploy

Pending Drizzle migrations from `lib/db/migrations` SHALL be applied by `scripts/migrate.mjs`, which Railway runs as the pre-deploy command of the `web` service. The script SHALL use only runtime dependencies. A failed migration SHALL abort the deployment, leaving the previous version serving traffic.

Covers: NFR-AVAIL-01.

#### Scenario: New migration ships with code

- **WHEN** a deploy contains a migration not yet recorded in `drizzle.__drizzle_migrations`
- **THEN** the pre-deploy step SHALL apply it before the new version starts

#### Scenario: Nothing to apply

- **WHEN** all migrations are already recorded
- **THEN** the script SHALL exit successfully without changing the database

#### Scenario: Migration fails

- **WHEN** a migration statement errors
- **THEN** the script SHALL exit non-zero and the deployment SHALL NOT proceed

### Requirement: Scheduled jobs via the cron service

Scheduled work SHALL be triggered by a Railway service named `cron`, configured in `.railway/railway.ts` with schedule `0 * * * *` (UTC), which runs `scripts/cron-dispatch.mjs` and exits. On each run the dispatcher SHALL call `GET /api/cron/privatbank-poll`; on hours divisible by 6 it SHALL also call `GET /api/cron/dubidoc-poll`; at 04:00 UTC it SHALL also call `GET /api/cron/moeosbb-sync` (after the 03:00 hosting replica refresh). Each call SHALL carry `Authorization: Bearer ${CRON_SECRET}` and target the `web` service at `APP_URL`. The hour SHALL be determined by rounding the start time to the nearest hour. The dispatcher SHALL exit non-zero if any call fails.

Covers: TC-HOST-02.

#### Scenario: Ordinary hour

- **WHEN** the dispatcher starts at 09:02 UTC
- **THEN** it SHALL call only `privatbank-poll`

#### Scenario: Six-hour mark

- **WHEN** the dispatcher starts at 12:01 UTC
- **THEN** it SHALL call `privatbank-poll` and `dubidoc-poll`

#### Scenario: Daily sync hour

- **WHEN** the dispatcher starts at 04:03 UTC
- **THEN** it SHALL call `privatbank-poll` and `moeosbb-sync`, and SHALL NOT call `dubidoc-poll`

#### Scenario: Endpoint failure is visible

- **WHEN** a cron endpoint responds with a non-2xx status or the request throws
- **THEN** the dispatcher SHALL log the failure, still attempt the remaining jobs, and exit non-zero

### Requirement: Build does not require database access

`next build` SHALL succeed when the database is unreachable. Every admin page (route groups `(dashboard)`, `(queue)`, `(settings)`) SHALL be rendered per request and SHALL NOT be prerendered at build time, so no page can serve a build-time snapshot of database state.

#### Scenario: Build with unreachable database

- **WHEN** `next build` runs with `POSTGRES_URL` pointing at an unreachable host
- **THEN** the build SHALL complete successfully

#### Scenario: Admin pages are dynamic

- **WHEN** the build route table is inspected
- **THEN** every admin page SHALL be listed as dynamic (`ƒ`), not static

### Requirement: Long-running cron endpoints answer before the work completes

A cron endpoint whose work can exceed the 5-minute limit of the hosting HTTP edge SHALL start the work in the background and respond `202` immediately, reporting the outcome through logs and `integration_health` instead of the HTTP response. `GET /api/cron/dubidoc-poll` SHALL behave this way (DubiDoc rate limiting makes a full poll of pending acts take tens of minutes). While a poll is in flight, a further trigger SHALL NOT start a second one and SHALL respond `202` with `started: false`. The `CRON_SECRET` check SHALL still happen before anything is started.

#### Scenario: Poll is started and acknowledged

- **WHEN** the dispatcher calls `/api/cron/dubidoc-poll` with a valid secret and no poll is running
- **THEN** the endpoint SHALL respond `202` with `started: true` without waiting for the poll, and the poll SHALL log `cron.dubidoc_poll` with its counts when it finishes

#### Scenario: Overlapping trigger is ignored

- **WHEN** the endpoint is called while a previous poll is still running
- **THEN** it SHALL respond `202` with `started: false` and SHALL NOT start another poll

#### Scenario: Unauthorized trigger starts nothing

- **WHEN** the endpoint is called without a valid `CRON_SECRET`
- **THEN** it SHALL respond `401` and no poll SHALL start
