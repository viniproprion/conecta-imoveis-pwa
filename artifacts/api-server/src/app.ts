import express, { type Express, type Request, type Response, type NextFunction } from "express";
import cors from "cors";
import helmet from "helmet";
import { globalLimiter } from "./lib/rateLimiter.js";
import pinoHttp from "pino-http";
import session from "express-session";
import { CachedSessionStore } from "./lib/cachedSessionStore.js";
import { pool } from "./db.js";
import router from "./routes/index.js";
import { requireCsrf } from "./middlewares/requireCsrf.js";
import { logger } from "./lib/logger.js";
import { captureError } from "./lib/monitor.js";

// ---------------------------------------------------------------------------
// Fail fast: SESSION_SECRET is required for secure cookie signing.
// If it is missing the server must NOT start — a fallback value would allow
// session tokens to be forged in production.
// ---------------------------------------------------------------------------
const sessionSecret = process.env["SESSION_SECRET"];
if (!sessionSecret) {
  throw new Error(
    "SESSION_SECRET environment variable is required but was not set. " +
    "Configure it before starting the server.",
  );
}

const isProduction = process.env["NODE_ENV"] === "production";

const app: Express = express();

// Trust the first proxy hop (Replit's reverse proxy / load balancer).
// Required for:
//   - express-rate-limit to read the real client IP from X-Forwarded-For
//   - secure cookies to work correctly behind HTTPS termination
app.set("trust proxy", 1);

// ---------------------------------------------------------------------------
// Logging (pino-http) — must be first so all subsequent handlers are logged
// ---------------------------------------------------------------------------
app.use(
  pinoHttp({
    logger,
    // customProps runs at response-finish time, so req.route is already set.
    // This adds the Express route pattern (e.g. /properties/:id) alongside
    // the real URL, making it easy to aggregate latency per route in logs.
    customProps: (req) => ({
      route: (req as import('express').Request).route?.path,
    }),
    serializers: {
      req(req) {
        return { id: req.id, method: req.method, url: req.url?.split("?")[0] };
      },
      res(res) {
        return { statusCode: res.statusCode };
      },
    },
  }),
);

// ---------------------------------------------------------------------------
// Security headers (helmet) — applied before any route handler
// ---------------------------------------------------------------------------
app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc:  ["'self'"],
        scriptSrc:   ["'self'"],
        styleSrc:    ["'self'", "'unsafe-inline'"],
        imgSrc:      ["'self'", "data:", "https:"],
        connectSrc:  ["'self'"],
        fontSrc:     ["'self'", "data:"],
        objectSrc:   ["'none'"],
        mediaSrc:    ["'self'"],
        frameSrc:    ["'none'"],
        frameAncestors: ["'none'"],
      },
    },
    crossOriginEmbedderPolicy: false,
  }),
);

// ---------------------------------------------------------------------------
// CORS — permissive in development, strict in production.
// In production, ALLOWED_ORIGIN must be explicitly set. No fallback to "true"
// (any origin) is permitted — that would allow cross-origin requests with
// credentials from any site.
// ---------------------------------------------------------------------------
if (isProduction && !process.env["ALLOWED_ORIGIN"]) {
  throw new Error(
    "ALLOWED_ORIGIN environment variable is required in production but was not set. " +
    "Set it to the frontend origin (e.g. https://seu-dominio.com.br).",
  );
}

app.use(
  cors({
    origin: isProduction ? process.env["ALLOWED_ORIGIN"] : true,
    credentials: true,
  }),
);

// ---------------------------------------------------------------------------
// Global rate limit: 100 requests / 15 min per IP
// Tighter per-route limits for /auth/login and /auth/register are applied in
// routes/auth.ts via authLimiter.
// ---------------------------------------------------------------------------
app.use(globalLimiter);

// ---------------------------------------------------------------------------
// Body parsing
// ---------------------------------------------------------------------------
// 50 kb is generous for this API's payloads — prevents memory exhaustion
// from oversized request bodies sent by authenticated (or compromised) clients.
app.use(express.json({ limit: '50kb' }));
app.use(express.urlencoded({ extended: true, limit: '50kb' }));

// ---------------------------------------------------------------------------
// Session — CachedSessionStore (connect-pg-simple + per-worker L1 cache)
//
// Sessions are persisted in PostgreSQL so every cluster worker can read any
// session regardless of which worker originally created it. A 30-second L1
// Map cache per worker absorbs repeated reads without hitting the DB on
// every request — the same benefit memorystore gave in single-process mode.
//
// Upgrade path: swap CachedSessionStore for connect-redis when Redis is
// available; the L1 cache layer becomes unnecessary with sub-ms Redis reads.
// ---------------------------------------------------------------------------
app.use(
  session({
    store: new CachedSessionStore(pool),
    secret: sessionSecret,
    resave: false,
    saveUninitialized: false,
    rolling: true,
    cookie: {
      httpOnly: true,
      secure: isProduction,
      sameSite: 'lax',
      maxAge: 24 * 60 * 60 * 1000, // 24 h
    },
  }),
);

// ---------------------------------------------------------------------------
// CSRF protection — applied globally after session is initialised.
// Only validates mutating methods (POST/PUT/PATCH/DELETE) when the session
// already holds a csrfToken (i.e. authenticated sessions). Unauthenticated
// requests and public auth routes pass through transparently.
// ---------------------------------------------------------------------------
app.use(requireCsrf);

// ---------------------------------------------------------------------------
// Routes — all mounted under /api
// ---------------------------------------------------------------------------
app.use("/api", router);

// ---------------------------------------------------------------------------
// Global error handler — must be the last middleware registered.
// Catches any error passed via next(err) or thrown inside an async handler
// (Express 5 forwards async rejections automatically). Ensures all error
// responses follow the standard { success: false, error } contract and are
// logged via pino rather than leaking stack traces to the client.
// ---------------------------------------------------------------------------
// eslint-disable-next-line @typescript-eslint/no-unused-vars
app.use((err: unknown, req: Request, res: Response, _next: NextFunction): void => {
  // Middleware-generated HTTP errors (e.g. 413 from body-parser, 429 from
  // rate limiter) carry their own status code. Forward it instead of 500 so
  // clients receive a semantically correct response.
  const httpStatus =
    typeof err === 'object' && err !== null && 'status' in err && typeof (err as Record<string, unknown>).status === 'number'
      ? (err as Record<string, unknown>).status as number
      : 500;
  const statusCode = httpStatus >= 400 && httpStatus < 600 ? httpStatus : 500;
  const message = err instanceof Error ? err.message : 'Erro interno do servidor';
  if (statusCode >= 500) {
    captureError(err, { method: req.method, url: req.url?.split('?')[0], status: statusCode });
    req.log.error({ err }, 'Unhandled error');
  } else {
    req.log.warn({ err }, 'Client error');
  }
  res.status(statusCode).json({ success: false, error: message });
});

export default app;
