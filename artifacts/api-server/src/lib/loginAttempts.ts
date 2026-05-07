/**
 * In-memory per-email brute-force tracker.
 *
 * Tracks failed login attempts keyed by normalised email address.
 * State is intentionally ephemeral — a restart clears all counters,
 * which is acceptable for this threat model (blocks automated scripts
 * that hit the same server process). A future Redis-backed version would
 * survive restarts and work across replicas.
 *
 * Limits: 5 failed attempts per email in a 15-minute window.
 */

interface AttemptEntry {
  count: number;
  resetAt: number; // epoch ms
}

const WINDOW_MS   = 15 * 60 * 1000; // 15 minutes
const MAX_ATTEMPTS = 5;

const store = new Map<string, AttemptEntry>();

function key(email: string): string {
  return email.toLowerCase().trim();
}

/** Returns true if this email is currently locked out. */
export function isLockedOut(email: string): boolean {
  const entry = store.get(key(email));
  if (!entry) return false;
  if (Date.now() > entry.resetAt) {
    store.delete(key(email));
    return false;
  }
  return entry.count >= MAX_ATTEMPTS;
}

/** Record one failed attempt. Returns the remaining attempts before lockout. */
export function recordFailure(email: string): number {
  const k = key(email);
  const now = Date.now();
  const entry = store.get(k);

  if (!entry || now > entry.resetAt) {
    store.set(k, { count: 1, resetAt: now + WINDOW_MS });
    return MAX_ATTEMPTS - 1;
  }

  entry.count += 1;
  return Math.max(0, MAX_ATTEMPTS - entry.count);
}

/** Clear counters for an email after a successful login. */
export function clearAttempts(email: string): void {
  store.delete(key(email));
}

/** Returns seconds until the lockout window resets (0 if not locked). */
export function lockoutSecondsRemaining(email: string): number {
  const entry = store.get(key(email));
  if (!entry || entry.count < MAX_ATTEMPTS) return 0;
  const remaining = Math.ceil((entry.resetAt - Date.now()) / 1000);
  return remaining > 0 ? remaining : 0;
}
