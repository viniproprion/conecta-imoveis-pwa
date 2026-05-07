/**
 * Inter-process communication helpers for Node.js cluster mode.
 *
 * When a worker mutates data it sends an IPC message to the master.
 * The master relays it to every sibling worker so their per-worker
 * in-memory caches (sessionCache, queryCache) stay coherent.
 *
 * In single-process mode process.send is undefined — every function
 * here is a no-op, so callers need no branching logic.
 */

export type IpcMessage =
  | { type: 'cache:session:invalidate'; userId: string }
  | { type: 'cache:query:invalidate'; prefix: string };

/**
 * Send a cache-invalidation message from a worker to the master.
 * The master broadcasts it to all other workers.
 * No-op in single-process mode.
 */
export function sendIpc(msg: IpcMessage): void {
  process.send?.(msg);
}

/**
 * Register handlers in a worker for inbound cache-invalidation messages
 * broadcast by the master from sibling workers.
 * Call once during worker startup.
 */
export function listenForInvalidations(handlers: {
  onSessionInvalidate: (userId: string) => void;
  onQueryInvalidate: (prefix: string) => void;
}): void {
  process.on('message', (raw: unknown) => {
    if (!raw || typeof raw !== 'object') return;
    const msg = raw as IpcMessage;
    switch (msg.type) {
      case 'cache:session:invalidate':
        handlers.onSessionInvalidate(msg.userId);
        break;
      case 'cache:query:invalidate':
        handlers.onQueryInvalidate(msg.prefix);
        break;
    }
  });
}
