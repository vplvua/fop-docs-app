## MODIFIED Requirements

### Requirement: Admin can edit polling and sync intervals

The system SHALL provide a `/settings/integrations` page where the admin can view and edit: `privatbank_polling_interval_minutes` (integer multiple of 15, minimum 15, default 60), `dubidoc_poll_interval_hours` (integer ≥ 1, default 6), `moeosbb_sync_schedule` (enum: `daily` / `first` / `last` / `manual`, default `daily`). Changes are persisted immediately on form submission and SHALL take effect from the next cron tick (the cron service reads them through `GET /api/cron/due`). Invalid values SHALL be rejected with an error message and SHALL NOT be saved.

Covers: FR-SET-06.

#### Scenario: Edit PrivatBank polling interval

- **WHEN** the admin changes `privatbank_polling_interval_minutes` from 60 to 30 and submits
- **THEN** the setting SHALL be updated to 30 and PrivatBank SHALL be polled every 30 minutes from the next cron tick

#### Scenario: PrivatBank interval not a multiple of 15

- **WHEN** the admin submits `privatbank_polling_interval_minutes = 20`
- **THEN** the form SHALL display an error and the stored value SHALL NOT change

#### Scenario: Edit MoeOSBB sync schedule

- **WHEN** the admin changes `moeosbb_sync_schedule` from `first` to `manual`
- **THEN** the setting SHALL be updated to `"manual"`

### Requirement: Integration credentials are not displayed

The system SHALL NOT display credential values (`PRIVATBANK_TOKEN`, `DUBIDOC_TOKEN`, `MOEOSBB_SYNC_TOKEN`) in the UI. The integrations page SHALL show one status card per service with the live state derived from `integration_health`, identical to the dashboard: "Працює" when the last success is newer than the last error, "Помилка" with the error message when the last error is newer, "Ще не запускалось" when the service has no record. Times SHALL be shown in Kyiv time.

Covers: FR-SET-07.

#### Scenario: Credentials not visible

- **WHEN** the admin views `/settings/integrations`
- **THEN** no credential values, tokens, or database URLs SHALL be displayed

#### Scenario: Working integration

- **WHEN** the admin views `/settings/integrations` and `integration_health` for `dubidoc` has a success newer than any error
- **THEN** the Дубідок card SHALL show "Працює" and the time of the last success

#### Scenario: Failing integration

- **WHEN** `integration_health` for a service has an error newer than its last success
- **THEN** its card SHALL show "Помилка" with the last error message
