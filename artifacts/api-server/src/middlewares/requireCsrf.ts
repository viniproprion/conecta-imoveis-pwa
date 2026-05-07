import type { Request, Response, NextFunction } from 'express';

const MUTATING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

/**
 * CSRF protection middleware — double-submit session token pattern.
 *
 * How it works:
 *   1. On login the server generates a random CSRF token and stores it in the
 *      session (req.session.csrfToken) AND returns it in the login response body.
 *   2. The token is also available via GET /auth/me.
 *   3. The client includes the token in every mutating request via the
 *      `x-csrf-token` header.
 *   4. This middleware validates the header matches the session token.
 *
 * Skip logic:
 *   - Non-mutating methods (GET, HEAD, OPTIONS) are always allowed.
 *   - If the session has no CSRF token the request is unauthenticated —
 *     no check is performed (requireAuth will reject it anyway).
 *
 * This provides defence-in-depth on top of sameSite=lax + strict CORS.
 *
 * Error codes returned:
 *   - csrf_missing_header  → session has token but header not sent (token not yet loaded client-side)
 *   - csrf_token_mismatch  → header sent but doesn't match session token (stale token)
 */
export function requireCsrf(req: Request, res: Response, next: NextFunction): void {
  if (!MUTATING_METHODS.has(req.method)) {
    next();
    return;
  }

  const sessionToken = req.session.csrfToken;

  // No token in session → unauthenticated request; skip (requireAuth handles it).
  if (!sessionToken) {
    next();
    return;
  }

  const headerToken = req.headers['x-csrf-token'];

  if (!headerToken) {
    req.log?.warn(
      { url: req.url, method: req.method, sid: req.session.id?.slice(0, 8) },
      'CSRF rejeitado: header x-csrf-token ausente',
    );
    res.status(403).json({
      success: false,
      error: 'CSRF token inválido',
      code: 'csrf_missing_header',
    });
    return;
  }

  if (headerToken !== sessionToken) {
    req.log?.warn(
      { url: req.url, method: req.method, sid: req.session.id?.slice(0, 8) },
      'CSRF rejeitado: token do header não confere com o da sessão',
    );
    res.status(403).json({
      success: false,
      error: 'CSRF token inválido',
      code: 'csrf_token_mismatch',
    });
    return;
  }

  next();
}
