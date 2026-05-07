import type { Request, Response, NextFunction } from 'express';

/**
 * Middleware that enforces admin role access.
 * Must be used AFTER `requireAuth` so that `req.user` is already populated.
 */
export function requireAdmin(req: Request, res: Response, next: NextFunction): void {
  if (req.user.role !== 'admin') {
    res.status(403).json({ success: false, error: 'Acesso restrito a administradores' });
    return;
  }
  next();
}
