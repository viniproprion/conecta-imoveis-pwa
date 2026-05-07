# Workspace

## Overview

pnpm workspace monorepo using TypeScript. Each package manages its own dependencies.

## Stack

- **Monorepo tool**: pnpm workspaces
- **Node.js version**: 24
- **Package manager**: pnpm
- **TypeScript version**: 5.9
- **API framework**: Express 5
- **Database**: PostgreSQL via `pg` pool (`max: DB_POOL_MAX env` per worker, `idleTimeout: 30s`, `connectionTimeout: 3s`, `statement_timeout: 5s`) + Drizzle ORM schema in `lib/db`
- **Validation**: Zod (`zod/v4`), `drizzle-zod`
- **API codegen**: Orval (from OpenAPI spec)
- **Build**: esbuild (ESM bundle)
- **Cluster**: `node:cluster` — master forks `os.availableParallelism()` workers; sets `DB_POOL_MAX=ceil(50/N)` so total PG connections ≤ ~50; `UV_THREADPOOL_SIZE=64` set in master, inherited by all workers
- **Sessions**: `CachedSessionStore` (connect-pg-simple + per-worker L1 Map cache, 5 min TTL, `touch()` throttled to 1×/h/session); `SESSION_SECRET` env var; `rolling: true`, maxAge 24 h. Upgrade path: connect-redis.
- **Auth**: scrypt password hashing with transparent SHA-256 legacy migration; `sessionCache.ts` TTL=15s per-process Map avoids user-lookup DB query on repeated requests
- **Cache coherence**: IPC relay — workers broadcast `cache:session:invalidate` / `cache:query:invalidate` to master; master fans out to sibling workers; siblings call `*Local()` variants to avoid re-broadcast loop
- **Security**: CSRF double-submit token (per-session, `x-csrf-token` header); per-email brute-force (5 attempts/15 min, in-memory); Helmet CSP; audit log with before/after + ip + user_agent
- **Read cache**: two-layer in-memory TTL cache — `sessionCache.ts` (auth, 15s/user) + `queryCache.ts` (data: properties 30s/user, CRM 30s/user, agios 60s shared, site_settings 60s shared); invalidated on every mutation + IPC broadcast
- **Site settings**: `site_settings` table (key/value). Public `GET /api/settings`; admin `GET/PUT /api/admin/settings`. Keys: `hero_title`, `hero_subtitle`, `cta_text`, `about_text`. Landing page fetches on mount with fallback defaults.
- **Email**: Resend API (`RESEND_API_KEY` env var). Dev mode logs email links to console when key absent.

## API Server Architecture (`artifacts/api-server`)

Layered architecture — no business logic in route handlers.

```
src/
├── lib/           # Pure utilities
│   ├── clusterIpc.ts       — IPC message types + sendIpc / listenForInvalidations
│   ├── cachedSessionStore.ts — PG-backed session store with L1 Map + touch throttle
│   ├── sessionCache.ts     — auth user cache (15s TTL); invalidateSessionCache broadcasts IPC
│   ├── queryCache.ts       — read cache (30/60s TTL); invalidatePrefix broadcasts IPC
│   └── logger.ts / loginAttempts.ts / rateLimiter.ts / monitor.ts
├── types/         # Domain types (index.ts) + Express augmentation (express.d.ts)
├── middlewares/   # requireAuth, requireAdmin, requireCsrf
├── services/      # All DB queries and business logic
│   ├── authService.ts / emailService.ts / propertyService.ts / adminService.ts / settingsService.ts
└── routes/        # Thin HTTP handlers: validate → service → respond
    ├── auth.ts / properties.ts / admin.ts / settings.ts (public GET /settings)
```

**Response contract:** all endpoints return `{ success: true, data: ... }` or `{ success: false, error: "..." }`.  
**Pagination:** `GET /properties` returns `{ success, data: [...], pagination: { page, limit, total, totalPages } }`.

## Performance Benchmarks (cluster, 4 workers, Replit host)

| Scenario | RPS | p50 | p99 | Errors |
|---|---|---|---|---|
| 50 conn GET /properties COLD | 3,034 | 14 ms | 51 ms | 0% |
| 50 conn GET /properties WARM | 3,305 | 13 ms | 40 ms | 0% |
| 300 conn GET mix (30 s) | 3,333 | 88 ms | 162 ms | 0% |
| 500 conn GET mix (30 s) | 3,207 | 157 ms | **263 ms** | 0% |

Single-process baseline for comparison: 2,427 RPS / p99=408ms @300 users; 2,631 RPS / p99=971ms @500 users.  
**Target achieved: p99 < 500ms at 500 users (actual: 263 ms).**

## Key Commands

- `pnpm run typecheck` — full typecheck across all packages
- `pnpm run build` — typecheck + build all packages
- `pnpm --filter @workspace/api-spec run codegen` — regenerate API hooks and Zod schemas from OpenAPI spec
- `pnpm --filter @workspace/db run push` — push DB schema changes (dev only)
- `pnpm --filter @workspace/api-server run dev` — run API server locally
- `pnpm --filter @workspace/scripts run loadtest` — run multi-phase load test (requires 15 test users in DB)

See the `pnpm-workspace` skill for workspace structure, TypeScript setup, and package details.
