## MODIFIED Requirements

### Requirement: Cron polls PrivatBank API on interval

The system SHALL call the PrivatBank Автоклієнт API to fetch incoming transactions from a cron job that runs every `Settings.privatbank_polling_interval_minutes` (default 60; a multiple of 15, see the `deployment` capability). The request period SHALL be an overlapping window of `2 × Settings.privatbank_polling_interval_minutes` ending at the current time. Each transaction SHALL be inserted into the `payments` table with `status = received`.

Covers: FR-PAY-01, FR-PAY-02.

#### Scenario: Successful poll with new transactions

- **WHEN** the cron fires and PrivatBank returns 3 transactions
- **THEN** 3 rows SHALL be inserted into `payments` with `status = 'received'` and `integration_health(service='privatbank')` SHALL be updated with `last_success_at = now()`

#### Scenario: Poll with no new transactions

- **WHEN** the cron fires and PrivatBank returns 0 transactions
- **THEN** no rows SHALL be inserted, and `integration_health` SHALL still record a successful poll
