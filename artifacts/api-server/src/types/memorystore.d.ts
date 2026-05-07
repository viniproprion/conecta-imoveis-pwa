declare module 'memorystore' {
  import session from 'express-session';
  interface MemoryStoreOptions {
    checkPeriod?: number;
    max?: number;
    ttl?: number | ((options: MemoryStoreOptions, sess: session.SessionData, sessionId: string) => number);
    stale?: boolean;
    noDisposeOnSet?: boolean;
    dispose?: (key: string, value: session.SessionData) => void;
    serializer?: { stringify: (obj: unknown) => string; parse: (str: string) => unknown };
  }
  function MemoryStoreFactory(session: { Store: typeof session.Store }): new (options?: MemoryStoreOptions) => session.Store;
  export = MemoryStoreFactory;
}
