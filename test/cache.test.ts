import { describe, expect, it, vi } from "vitest";
import { createCache, createRateLimiter, type StorageLike } from "../src/background/cache";

function memoryStorage(): StorageLike {
  const data: Record<string, unknown> = {};
  return {
    async get(key) {
      return key in data ? { [key]: data[key] } : {};
    },
    async set(items) {
      Object.assign(data, items);
    },
  };
}

describe("createCache", () => {
  it("returns stored values until they expire", async () => {
    let t = 1000;
    const cache = createCache(memoryStorage(), () => t);
    await cache.set("k", "v", 500);
    expect(await cache.get("k")).toBe("v");
    t = 1500;
    expect(await cache.get("k")).toBeUndefined();
  });

  it("wrap runs fn once for concurrent callers and caches the result", async () => {
    const cache = createCache(memoryStorage());
    const fn = vi.fn(async () => 42);
    const [a, b] = await Promise.all([cache.wrap("k", fn, () => 1000), cache.wrap("k", fn, () => 1000)]);
    expect([a, b]).toEqual([42, 42]);
    expect(await cache.wrap("k", fn, () => 1000)).toBe(42);
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it("wrap skips caching when ttl is 0", async () => {
    const cache = createCache(memoryStorage());
    const fn = vi.fn(async () => "err");
    await cache.wrap("k", fn, () => 0);
    await cache.wrap("k", fn, () => 0);
    expect(fn).toHaveBeenCalledTimes(2);
  });

  it("wrap does not cache thrown errors", async () => {
    const cache = createCache(memoryStorage());
    const fn = vi.fn().mockRejectedValueOnce(new Error("boom")).mockResolvedValueOnce("ok");
    await expect(cache.wrap("k", fn, () => 1000)).rejects.toThrow("boom");
    expect(await cache.wrap("k", fn, () => 1000)).toBe("ok");
  });
});

describe("createRateLimiter", () => {
  it("spaces calls by the minimum interval", async () => {
    vi.useFakeTimers();
    const schedule = createRateLimiter(100, () => Date.now());
    const times: number[] = [];
    const p = Promise.all([1, 2, 3].map(() => schedule(async () => times.push(Date.now()))));
    await vi.runAllTimersAsync();
    await p;
    vi.useRealTimers();
    expect(times[1]! - times[0]!).toBeGreaterThanOrEqual(100);
    expect(times[2]! - times[1]!).toBeGreaterThanOrEqual(100);
  });

  it("keeps going after a failed call", async () => {
    const schedule = createRateLimiter(0);
    await expect(schedule(async () => Promise.reject(new Error("x")))).rejects.toThrow("x");
    expect(await schedule(async () => "next")).toBe("next");
  });
});
