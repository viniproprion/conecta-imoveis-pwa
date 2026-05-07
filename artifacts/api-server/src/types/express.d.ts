import type { AuthUser } from './index.js';

declare module 'express-session' {
  interface SessionData {
    userId: string;
    csrfToken: string;
  }
}

declare global {
  namespace Express {
    interface Request {
      user: AuthUser;
    }
  }
}

export {};
