## REMOVED Requirements

### Requirement: DubiDoc cron registered in vercel.ts

**Reason**: `vercel.ts` and Vercel Cron are gone with the move to Railway.

**Migration**: the 6-hourly trigger of `/api/cron/dubidoc-poll` is now specified in `deployment` → "Scheduled jobs via the cron service" and implemented in `scripts/cron-dispatch.mjs`.
