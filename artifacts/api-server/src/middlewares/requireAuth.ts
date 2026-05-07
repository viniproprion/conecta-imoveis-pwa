import type { Request, Response, NextFunction } from 'express';
import { pool } from '../db.js';
import type { AuthUser } from '../types/index.js';
import {
  getSessionCache,
  setSessionCache,
  invalidateSessionCache,
  recordCacheHit,
  recordCacheMiss,
} from '../lib/sessionCache.js';

export { invalidateSessionCache };

/**
 * Middleware that validates the session and attaches the authenticated user
 * to `req.user`. Returns 401 if the session is missing or the user no longer
 * exists in the database. Returns 403 if the user is not active (blocked or
 * pending) — this ensures that blocking a user takes effect immediately on
 * the next request after TTL expiry (≤ 15 s) or after explicit cache
 * invalidation (logout / admin status-change / user deletion).
 *
 * Performance: the user row is cached in-memory for 15 s per userId so that
 * the DB is queried at most once per 15 s per user rather than on every
 * request. Explicit invalidation keeps the safety invariant for status changes.
 */
export async function requireAuth(req: Request, res: Response, next: NextFunction): Promise<void> {
  const { userId } = req.session;
  if (!userId) {
    res.status(401).json({ success: false, error: 'Não autenticado' });
    return;
  }

  // ── Fast path: cache hit ───────────────────────────────────────────────────
  const cached = getSessionCache(userId);
  if (cached) {
    recordCacheHit();
    req.user = cached;
    next();
    return;
  }

  // ── Slow path: DB lookup ───────────────────────────────────────────────────
  recordCacheMiss();
  try {
    const result = await pool.query<AuthUser & { status: string }>(
      'SELECT id, email, name, role, status FROM users WHERE id = $1',
      [userId],
    );
    const row = result.rows[0];
    if (!row) {
      req.session.destroy(() => undefined);
      res.status(401).json({ success: false, error: 'Sessão inválida' });
      return;
    }
    if (row.status !== 'active') {
      req.session.destroy(() => undefined);
      invalidateSessionCache(userId);
      const error = row.status === 'blocked'
        ? 'Conta bloqueada. Entre em contacto com o administrador.'
        : 'Conta pendente de aprovação.';
      res.status(403).json({ success: false, error });
      return;
    }
    const { status: _s, ...user } = row;
    setSessionCache(userId, user);
    req.user = user;
    next();
  } catch (err) {
    req.log.error({ err }, 'Erro ao verificar autenticação');
    res.status(500).json({ success: false, error: 'Erro de autenticação' });
  }
}
