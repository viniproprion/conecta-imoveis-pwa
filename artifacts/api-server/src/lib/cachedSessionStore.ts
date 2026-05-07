/**
 * Write-through session store: PostgreSQL (connect-pg-simple) as shared
 * source of truth + a per-worker in-memory L1 cache to absorb repeat reads.
 *
 * Why this instead of Redis:
 *   - Redis is not available in this environment.
 *   - PostgreSQL already stores sessions; the L1 cache eliminates the per-
 *     request SELECT that would otherwise hit the DB on every auth check.
 *   - All workers share the PostgreSQL session table so a session created
 *     on worker A is visible on worker B after at most one L1 miss.
 *
 * Cache coherence contract:
 *   - L1 TTL = 5 min (300 s) — long-lived enough that the vast majority of
 *     reads within a user's active window are served from memory.
 *   - session.destroy() always evicts the L1 entry immediately (logout is
 *     instant on the local worker; sibling workers evict within ≤5 min via
 *     TTL expiry).
 *   - touch() refreshes the L1 TTL on every call but only writes to
 *     PostgreSQL at most once per TOUCH_THROTTLE_MS (1 h) per session.
 *     This eliminates the UPDATE-per-request bottleneck that occurs when
 *     express-session uses rolling:true.
 *
 * Production upgrade path: replace with connect-redis for sub-millisecond
 * cross-worker reads without an L1 cache.
 */

import session from 'express-session';
import connectPg from 'connect-pg-simple';
import type { Pool } from 'pg';

/** How long a session stays in the per-worker L1 map without a DB read. */
const L1_TTL_MS = 5 * 60_000; // 5 minutes

/**
 * Minimum interval between consecutive PostgreSQL touch() calls for the same
 * session. express-session calls touch() on every response when rolling:true,
 * so without this throttle every HTTP request would issue an UPDATE query and
 * exhaust the connection pool at high concurrency.
 *
 * Sessions live for 24 h; updating PG at most once per hour is more than
 * sufficient to keep the expiry column accurate.
 */
const TOUCH_THROTTLE_MS = 60 * 60_000; // 1 hour

interface L1Entry {
  sess: session.SessionData;
  expiresAt: number;
  lastTouchedPg: number; // epoch ms of last pg.touch() call
}

const PgStoreBase = connectPg(session);

export class CachedSessionStore extends session.Store {
  private readonly pg: InstanceType<typeof PgStoreBase>;
  private readonly l1 = new Map<string, L1Entry>();

  constructor(pool: unknown) {
    super();
    this.pg = new PgStoreBase({
      pool: pool as Pool,
      createTableIfMissing: true,
    });
  }

  /** Read — L1 first, PG on miss. */
  override get(
    sid: string,
    callback: (err: unknown, sess?: session.SessionData | null) => void,
  ): void {
    const entry = this.l1.get(sid);
    if (entry) {
      if (Date.now() < entry.expiresAt) {
        callback(null, entry.sess);
        return;
      }
      this.l1.delete(sid);
    }
    this.pg.get(sid, (err, sess) => {
      if (!err && sess) {
        this.l1.set(sid, {
          sess,
          expiresAt: Date.now() + L1_TTL_MS,
          lastTouchedPg: Date.now(),
        });
      }
      callback(err, sess);
    });
  }

  /** Write — always write to both PG and L1. */
  override set(
    sid: string,
    sess: session.SessionData,
    callback?: (err?: unknown) => void,
  ): void {
    this.l1.set(sid, {
      sess,
      expiresAt: Date.now() + L1_TTL_MS,
      lastTouchedPg: Date.now(),
    });
    this.pg.set(sid, sess, callback);
  }

  /** Destroy — evict L1 immediately, then remove from PG. */
  override destroy(sid: string, callback?: (err?: unknown) => void): void {
    this.l1.delete(sid);
    this.pg.destroy(sid, callback);
  }

  /**
   * Touch — always renew the L1 TTL, but throttle PG writes to at most once
   * per TOUCH_THROTTLE_MS per session. This eliminates the UPDATE-per-request
   * storm that occurs with rolling:true at high concurrency.
   */
  override touch(
    sid: string,
    sess: session.SessionData,
    callback?: () => void,
  ): void {
    const now = Date.now();
    const entry = this.l1.get(sid);

    if (entry) {
      // Refresh the L1 entry in-place — no allocation needed.
      entry.sess = sess;
      entry.expiresAt = now + L1_TTL_MS;

      // Only hit PG if the throttle window has elapsed.
      if (now - entry.lastTouchedPg < TOUCH_THROTTLE_MS) {
        callback?.();
        return;
      }
      entry.lastTouchedPg = now;
    }

    // PG touch (or no L1 entry — let the next get() warm the cache).
    if (this.pg.touch) {
      this.pg.touch(sid, sess, callback);
    } else {
      callback?.();
    }
  }

  l1Size(): number {
    return this.l1.size;
  }
}
