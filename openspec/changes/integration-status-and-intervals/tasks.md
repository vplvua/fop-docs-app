## 1. Cron intervals

- [x] 1.1 `lib/cron/due-jobs.ts` — pure `dueJobs()` + unit tests
- [x] 1.2 `GET /api/cron/due` guarded by `CRON_SECRET`
- [x] 1.3 Dispatcher asks `/api/cron/due`; remove `scripts/cron-schedule.mjs`
- [x] 1.4 `.railway/railway.ts`: `cron` schedule `*/15 * * * *`
- [x] 1.5 Validate intervals in the settings form (PrivatBank multiple of 15, DubiDoc whole hours)

## 2. Integration status

- [x] 2.1 Extract `IntegrationHealthCard` from the dashboard; Kyiv time
- [x] 2.2 `/settings/integrations` cards show live status

## 3. Docs and rollout

- [x] 3.1 `docs/operations.md`, `.env.example`, ADR D-043 note, `docs/current-state.md`
- [ ] 3.2 After merge: `railway config apply`, verify a quarter-hour tick and an hourly tick in `railway logs --service cron`
