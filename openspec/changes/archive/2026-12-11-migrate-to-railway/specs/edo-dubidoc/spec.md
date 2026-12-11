## MODIFIED Requirements

### Requirement: Dashboard DubiDoc poll trigger

The dashboard SHALL include a "Опитати статуси Дубідок" button that triggers the same polling logic as the cron, outside of the cron schedule. Because a full poll takes tens of minutes (DubiDoc rate limiting), the button SHALL start the poll in the background and return immediately with a message that the poll has been started; it SHALL NOT wait for the poll to finish. If a poll (started by the cron or by the button) is already running, the button SHALL NOT start another one and SHALL tell the admin that a poll is already in progress. The cron endpoint and the button SHALL share one in-flight guard.

Covers: FR-UI-03.

#### Scenario: Manual poll from dashboard

- **WHEN** the admin clicks "Опитати статуси Дубідок" on the dashboard and no poll is running
- **THEN** the system SHALL start polling DubiDoc in the background for all acts with `status ∈ {sent_to_edo, waiting_for_client_sign} AND edo_provider = dubidoc`, and the button SHALL immediately report that the poll has been started

#### Scenario: Poll already in progress

- **WHEN** the admin clicks the button while a poll started by the cron or by an earlier click is still running
- **THEN** no second poll SHALL start and the button SHALL report that a poll is already in progress

## REMOVED Requirements

### Requirement: DubiDoc cron registered in vercel.ts

**Reason**: `vercel.ts` and Vercel Cron are gone with the move to Railway.

**Migration**: the 6-hourly trigger of `/api/cron/dubidoc-poll` is now specified in `deployment` → "Scheduled jobs via the cron service" and implemented in `scripts/cron-dispatch.mjs`.
