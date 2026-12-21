export interface StorageLike {
  get(key: string): Promise<Record<string, unknown>>;
  set(items: Record<string, unknown>): Promise<void>;
}

interface Entry<T> {
  value: T;
  expires: number;
}

export function createCache(storage: StorageLike, now: () => number = Date.now) {
  const inFlight = new Map<string, Promise<unknown>>();

  async function get<T>(key: string): Promise<T | undefined> {
    const entry = (await storage.get(key))[key] as Entry<T> | undefined;
    if (!entry || entry.expires <= now()) return undefined;
    return entry.value;
  }

  async function set<T>(key: string, value: T, ttlMs: number): Promise<void> {
    await storage.set({ [key]: { value, expires: now() + ttlMs } satisfies Entry<T> });
  }

  // Returns a cached value, or runs fn once even if called concurrently.
  // ttlFor decides how long to keep the result; return 0 to skip caching.
  function wrap<T>(key: string, fn: () => Promise<T>, ttlFor: (value: T) => number): Promise<T> {
    const pending = inFlight.get(key);
    if (pending) return pending as Promise<T>;

    const p = (async () => {
      const hit = await get<T>(key);
      if (hit !== undefined) return hit;
      const value = await fn();
      const ttl = ttlFor(value);
      if (ttl > 0) await set(key, value, ttl);
      return value;
    })().finally(() => inFlight.delete(key));

    inFlight.set(key, p);
    return p;
  }

  return { get, set, wrap };
}

export function createRateLimiter(minIntervalMs: number, now: () => number = Date.now) {
  let chain: Promise<unknown> = Promise.resolve();
  let last = -Infinity;

  return function schedule<T>(fn: () => Promise<T>): Promise<T> {
    const run = chain.then(async () => {
      const wait = last + minIntervalMs - now();
      if (wait > 0) await new Promise((r) => setTimeout(r, wait));
      last = now();
      return fn();
    });
    chain = run.catch(() => undefined);
    return run;
  };
}

export const DAY = 24 * 60 * 60 * 1000;
