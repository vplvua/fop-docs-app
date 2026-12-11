// Railway infrastructure for fop-docs-app (ADR D-043).
//
//   railway config plan    # preview — changes nothing
//   railway config apply   # apply to the linked project
//
// This file owns the whole project: a resource removed from here is deleted on
// the next apply. Secrets are never written here — `preserve()` keeps the value
// already stored in Railway (set with `railway variable set KEY --stdin`).
import { defineRailway, github, postgres, preserve, project, service } from "railway/iac";

const REGION = "ams"; // EU West (Amsterdam)

// Both app services build from `main`: a push deploys them automatically (D-044).
const REPO = github("vplvua/fop-docs-app", { branch: "main" });

export default defineRailway(() => {
  const db = postgres("Postgres", {
    region: REGION,
    volume: { region: REGION, sizeMB: 50000, allowOnlineResize: true },
  });

  const web = service("web", {
    source: REPO,
    build: { builder: "RAILPACK" },
    preDeploy: "node scripts/migrate.mjs",
    start: "npm run start",
    healthcheck: "/api/health",
    healthcheckTimeout: 120,
    replicas: { [REGION]: 1 },
    deploy: { restartPolicyType: "ON_FAILURE", restartPolicyMaxRetries: 5 },
    env: {
      POSTGRES_URL: db.env.DATABASE_URL,
      ADMIN_EMAIL: preserve(),
      ADMIN_PASSWORD_HASH: preserve(),
      SESSION_SECRET: preserve(),
      CRON_SECRET: preserve(),
      PRIVATBANK_TOKEN: preserve(),
      FOP_BANK_ACCOUNT: preserve(),
      DUBIDOC_TOKEN: preserve(),
      DUBIDOC_ORGANIZATION_ID: preserve(),
      MOEOSBB_SYNC_URL: preserve(),
      MOEOSBB_SYNC_TOKEN: preserve(),
    },
  });

  // Railway allows one schedule per service, so a single run every 15 minutes fans out to
  // the three /api/cron/* endpoints (see scripts/cron-dispatch.mjs). It calls
  // the web service over its stable Railway domain, independent of custom DNS.
  const cron = service("cron", {
    source: REPO,
    build: { builder: "RAILPACK", buildCommand: "echo 'cron service: no build step'" },
    start: "node scripts/cron-dispatch.mjs",
    replicas: { [REGION]: 1 },
    deploy: { cronSchedule: "*/15 * * * *", restartPolicyType: "NEVER" },
    env: {
      APP_URL: "https://web-production-41ad6f22.up.railway.app",
      CRON_SECRET: web.env.CRON_SECRET,
    },
  });

  return project("fop-docs-app", {
    resources: [db, web, cron],
  });
});
