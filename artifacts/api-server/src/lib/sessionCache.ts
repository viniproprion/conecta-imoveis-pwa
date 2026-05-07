import type { AuthUser } from '../types/index.js';
import { sendIpc } from './clusterIpc.js';

/**
 * Per-worker in-memory cache for the authenticated user row.
 *
 * Eliminates the DB user lookup on every authenticated request by caching
 * the row for TTL_MS per userId. The TTL bounds staleness for status/role
 * changes; explicit invalidation provides immediate eviction for security-
 * sensitive operations (logout, account block, deletion).
 *
 * Cluster coherence:
 *   invalidateSessionCache() also sends an IPC message so the master can
 *   relay it to every sibling worker. Sibling workers call
 *   invalidateSessionCacheLocal() (IPC path) to avoid re-broadcasting.
 */

const TTL_MS = 15_000;

interface CacheEntry {
  user: AuthUser;
  expiresAt: number;
}

const cache = new Map<string, CacheEntry>();

export function getSessionCache(userId: string): AuthUser | undefined {
  const entry = cache.get(userId);
  if (!entry) return undefined;
  if (Date.now() > entry.expiresAt) {
    cache.delete(userId);
    return undefined;
  }
  return entry.user;
}

export function setSessionCache(userId: string, user: AuthUser): void {
  cache.set(userId, { user, expiresAt: Date.now() + TTL_MS });
}

/**
 * Evict a user from this worker's cache WITHOUT sending IPC.
 * Called by the IPC listener to avoid a broadcast loop.
 */
export function invalidateSessionCacheLocal(userId: string): void {
  cache.delete(userId);
}

/**
 * Evict locally AND broadcast to sibling workers via IPC.
 * Use this everywhere a mutation requires immediate revocation.
 */
export function invalidateSessionCache(userId: string): void {
  invalidateSessionCacheLocal(userId);
  sendIpc({ type: 'cache:session:invalidate', userId });
}

export function sessionCacheSize(): number {
  return cache.size;
}

let hits = 0;
let misses = 0;

export function recordCacheHit(): void  { hits++;  }
export function recordCacheMiss(): void { misses++; }

export function sessionCacheStats(): {
  hits: number;
  misses: number;
  hitRate: string;
  size: number;
} {
  const total = hits + misses;
  const hitRate = total > 0 ? `${((hits / total) * 100).toFixed(1)}%` : 'n/a';
  return { hits, misses, hitRate, size: cache.size };
}
