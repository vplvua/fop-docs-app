## REMOVED Requirements

### Requirement: Cron registered in vercel.ts

**Reason**: `vercel.ts` and Vercel Cron are gone with the move to Railway.

**Migration**: the daily 04:00 UTC trigger of `/api/cron/moeosbb-sync` is now specified in `deployment` → "Scheduled jobs via the cron service" and implemented in `scripts/cron-dispatch.mjs`.
