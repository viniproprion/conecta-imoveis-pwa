// ---------------------------------------------------------------------------
// UV_THREADPOOL_SIZE must be set BEFORE any native I/O modules load.
// Workers inherit this env var from the master via cluster.fork().
// 64 threads gives scrypt (password hashing) and concurrent DB I/O enough
// threads to avoid the default libuv pool of 4 becoming a bottleneck.
// ---------------------------------------------------------------------------
if (!process.env["UV_THREADPOOL_SIZE"]) {
  process.env["UV_THREADPOOL_SIZE"] = "64";
}

import cluster from "node:cluster";
import os from "node:os";

const NUM_WORKERS = os.availableParallelism(); // = 6 on this host

// ---------------------------------------------------------------------------
// MASTER PROCESS
// Lightweight: spawns workers, relays IPC cache-invalidation messages between
// them, and restarts any worker that dies unexpectedly.
// The master never serves HTTP requests or opens DB connections.
// ---------------------------------------------------------------------------
if (cluster.isPrimary) {
  // Cap each worker's PG pool so total connections stay within budget.
  // 6 workers × 9 = 54 connections — safe for hosted PostgreSQL.
  const perWorkerPool = Math.max(5, Math.ceil(50 / NUM_WORKERS));
  process.env["DB_POOL_MAX"] = String(perWorkerPool);

  console.log(
    `[primary] pid=${process.pid}  workers=${NUM_WORKERS}` +
    `  UV_THREADPOOL_SIZE=${process.env["UV_THREADPOOL_SIZE"]}` +
    `  DB_POOL_MAX=${perWorkerPool}`,
  );

  for (let i = 0; i < NUM_WORKERS; i++) cluster.fork();

  // Restart a worker that exits for any reason (crash, OOM, etc.)
  cluster.on("exit", (worker, code, signal) => {
    console.error(
      `[primary] Worker ${worker.id} exited` +
      ` (${signal ?? `code ${code}`}) — restarting`,
    );
    cluster.fork();
  });

  // Relay cache-invalidation IPC from the originating worker to every sibling.
  // Workers send { type: "cache:session:invalidate" | "cache:query:invalidate", … }
  // to the master; master fans it out to all other connected workers.
  cluster.on("message", (sender, msg: unknown) => {
    if (!msg || typeof msg !== "object") return;
    const type = (msg as Record<string, unknown>)["type"];
    if (typeof type !== "string" || !type.startsWith("cache:")) return;

    for (const worker of Object.values(cluster.workers ?? {})) {
      if (worker && worker.id !== sender.id && worker.isConnected()) {
        worker.send(msg);
      }
    }
  });

// ---------------------------------------------------------------------------
// WORKER PROCESS
// Dynamic imports keep heavy modules (Express app, DB pool, pino) out of the
// master process — master stays lean with near-zero memory overhead.
// ---------------------------------------------------------------------------
} else {
  const { default: app }               = await import("./app.js");
  const { logger }                      = await import("./lib/logger.js");
  const { initDb, pool }                = await import("./db.js");
  const { captureCrash }                = await import("./lib/monitor.js");
  const { listenForInvalidations }      = await import("./lib/clusterIpc.js");
  const { invalidateSessionCacheLocal } = await import("./lib/sessionCache.js");
  const { queryCache }                  = await import("./lib/queryCache.js");

  const rawPort = process.env["PORT"];
  if (!rawPort) throw new Error("PORT environment variable is required but was not provided.");
  const port = Number(rawPort);
  if (Number.isNaN(port) || port <= 0) throw new Error(`Invalid PORT value: "${rawPort}"`);

  await initDb();

  // Subscribe to cache-invalidation broadcasts relayed by the master.
  // Use the *Local variants to avoid re-broadcasting (would create a loop).
  listenForInvalidations({
    onSessionInvalidate: (userId) => invalidateSessionCacheLocal(userId),
    onQueryInvalidate:   (prefix)  => queryCache.invalidatePrefixLocal(prefix),
  });

  const server = app.listen(port, () => {
    logger.info({ port, workerId: cluster.worker?.id, pid: process.pid }, "Worker listening");
  });

  server.on("error", (err: Error) => {
    logger.error({ err }, "Error listening on port");
    process.exit(1);
  });

  // ── Graceful shutdown ────────────────────────────────────────────────────
  // SIGTERM/SIGINT: stop accepting connections → drain in-flight requests →
  // close PostgreSQL pool → exit cleanly.
  function shutdown(signal: string): void {
    logger.info({ signal, workerId: cluster.worker?.id }, "Shutdown signal received");

    server.close((closeErr) => {
      if (closeErr) {
        logger.error({ err: closeErr }, "Error closing HTTP server");
        process.exit(1);
      }
      pool
        .end()
        .then(() => {
          logger.info("PostgreSQL pool closed — worker exiting cleanly");
          process.exit(0);
        })
        .catch((poolErr: unknown) => {
          logger.error({ err: poolErr }, "Error closing PostgreSQL pool");
          process.exit(1);
        });
    });

    setTimeout(() => {
      logger.error("Shutdown timeout exceeded — forcing worker exit");
      process.exit(1);
    }, 30_000).unref();
  }

  process.on("SIGTERM", () => shutdown("SIGTERM"));
  process.on("SIGINT",  () => shutdown("SIGINT"));

  process.on("uncaughtException", (err: Error) => {
    captureCrash(err, "uncaughtException");
    setTimeout(() => process.exit(1), 2_000).unref();
  });

  process.on("unhandledRejection", (reason: unknown) => {
    captureCrash(reason, "unhandledRejection");
  });
}
