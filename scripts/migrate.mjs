#!/usr/bin/env node
// Applies pending Drizzle migrations from lib/db/migrations.
//
// Runs as Railway's pre-deploy command (.railway/railway.ts) and locally via
// `npm run db:migrate`. Uses only runtime dependencies (drizzle-orm + pg), so it
// works in the production image without drizzle-kit.

import { existsSync } from "node:fs";
import { resolve } from "node:path";
import process from "node:process";

import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { Pool } from "pg";

const root = resolve(import.meta.dirname, "..");
const envFile = resolve(root, ".env.local");
// Shell/platform variables win: loadEnvFile never overrides what is already set.
if (existsSync(envFile)) {
  process.loadEnvFile(envFile);
}

if (!process.env.POSTGRES_URL) {
  console.error("POSTGRES_URL is not set.");
  process.exit(1);
}

const pool = new Pool({ connectionString: process.env.POSTGRES_URL, max: 1 });
try {
  await migrate(drizzle({ client: pool }), {
    migrationsFolder: resolve(root, "lib/db/migrations"),
  });
  const { rows } = await pool.query("select count(*)::int as n from drizzle.__drizzle_migrations");
  console.log(`Migrations up to date (${rows[0].n} applied).`);
} catch (err) {
  console.error("Migration failed:", err);
  process.exitCode = 1;
} finally {
  await pool.end();
}
