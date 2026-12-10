import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";

import * as schema from "./schema";

if (!process.env.POSTGRES_URL) {
  throw new Error(
    "POSTGRES_URL is not set. Locally: `docker compose up -d` and copy `.env.example` " +
      "to `.env.local`. On Railway: reference variable `${{Postgres.DATABASE_URL}}` (ADR D-043).",
  );
}

// One pool per process. `next dev` re-evaluates this module on HMR, so the pool
// is cached on globalThis to avoid leaking connections between reloads.
const globalForDb = globalThis as typeof globalThis & { fopDocsPgPool?: Pool };

function createPool(): Pool {
  const created = new Pool({ connectionString: process.env.POSTGRES_URL, max: 10 });
  // An idle client dropped by the server (DB restart, network blip) emits
  // `error` on the pool; without a listener that would crash the process.
  created.on("error", (err) => {
    console.error(JSON.stringify({ level: "error", event: "db.pool_error", error: err.message }));
  });
  return created;
}

const pool = globalForDb.fopDocsPgPool ?? createPool();
if (process.env.NODE_ENV !== "production") {
  globalForDb.fopDocsPgPool = pool;
}

export const db = drizzle({ client: pool, schema, casing: "snake_case" });

/**
 * Historical alias from the Neon era, when transactions needed a separate
 * websocket driver. Both names now share one node-postgres pool.
 */
export const dbPool = db;

export type Db = typeof db;
export type DbPool = typeof dbPool;
export { schema };
