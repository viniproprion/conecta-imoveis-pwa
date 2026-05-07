import { drizzle } from "drizzle-orm/node-postgres";
import pg from "pg";
import * as schema from "./schema";

const { Pool } = pg;

if (!process.env.DATABASE_URL) {
  throw new Error(
    "DATABASE_URL must be set. Did you forget to provision a database?",
  );
}

// In cluster mode the master sets DB_POOL_MAX = ceil(50 / numWorkers) before
// forking so total PostgreSQL connections stay within a safe budget.
// Example: 6 workers × 10 = 60 total (well under the hosted-PG max of ~100).
// Falls back to 50 for single-process deployments.
const poolMax = Number(process.env["DB_POOL_MAX"] ?? "50");

export const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  max: poolMax,
  // Release idle connections after 30 s to avoid exhausting PG server limits.
  idleTimeoutMillis: 30_000,
  // Fail fast if the pool is saturated and no connection is available in 3 s.
  connectionTimeoutMillis: 3_000,
  // Abort any query that runs longer than 5 s at the PostgreSQL level.
  options: '-c statement_timeout=5000',
});
export const db = drizzle(pool, { schema });

export * from "./schema";
