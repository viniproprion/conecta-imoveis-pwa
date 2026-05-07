import { sendIpc } from './clusterIpc.js';

/**
 * Per-worker in-memory TTL read cache for high-read endpoints.
 *
 * Cluster coherence:
 *   invalidatePrefix() evicts locally AND broadcasts an IPC message so the
 *   master can relay it to every sibling worker. Siblings call
 *   invalidatePrefixLocal() (IPC path) to avoid a re-broadcast loop.
 *
 * TTL guidance:
 *   TTL_30S — properties list, CRM items (user-scoped)
 *   TTL_60S — agios list (shared across all users, low mutation rate)
 */

export const TTL_30S = 30_000;
export const TTL_60S = 60_000;

interface Entry {
  data: unknown;
  expiresAt: number;
}

class QueryCache {
  private readonly store = new Map<string, Entry>();

  get<T>(key: string): T | null {
    const entry = this.store.get(key);
    if (!entry) return null;
    if (Date.now() > entry.expiresAt) {
      this.store.delete(key);
      return null;
    }
    return entry.data as T;
  }

  set(key: string, data: unknown, ttlMs: number = TTL_30S): void {
    this.store.set(key, { data, expiresAt: Date.now() + ttlMs });
  }

  /**
   * Evict matching entries from THIS worker's cache — no IPC.
   * Called by the IPC listener to avoid a broadcast loop.
   */
  invalidatePrefixLocal(prefix: string): void {
    for (const key of this.store.keys()) {
      if (key.startsWith(prefix)) this.store.delete(key);
    }
  }

  /**
   * Evict locally AND broadcast to sibling workers via IPC.
   * Use this everywhere a mutation must invalidate cached reads.
   */
  invalidatePrefix(prefix: string): void {
    this.invalidatePrefixLocal(prefix);
    sendIpc({ type: 'cache:query:invalidate', prefix });
  }

  size(): number {
    return this.store.size;
  }
}

export const queryCache = new QueryCache();
