import type { Request, SourceResult } from "../shared/messages";
import { parseInstructorName } from "../shared/names";
import { createCache, createRateLimiter, DAY, type StorageLike } from "./cache";
import { lookupGpa } from "./gpa";
import { lookupRmp } from "./rmp";

const cache = createCache(chrome.storage.local as unknown as StorageLike);
const rmpLimit = createRateLimiter(750);
const rateLimitedFetch: typeof fetch = (input, init) => rmpLimit(() => fetch(input, init));
const dawgPathLimit = createRateLimiter(250);
const dawgPathFetch: typeof fetch = (input, init) => dawgPathLimit(() => fetch(input, init));

function ttlFor(result: SourceResult<unknown>): number {
  if (result.status === "ok") return 7 * DAY;
  if (result.status === "no-match") return DAY;
  return 0;
}

async function handle(msg: Request): Promise<SourceResult<unknown>> {
  switch (msg.type) {
    case "rmp": {
      const name = parseInstructorName(msg.instructor);
      if (!name) return { status: "no-match" };
      return cache.wrap(`rmp:v1:${name.key}`, () => lookupRmp(name, rateLimitedFetch), ttlFor);
    }
    case "gpa": {
      const course = msg.course.replace(/\s+/g, " ").trim().toUpperCase();
      return cache.wrap(`gpa:v1:${course}`, () => lookupGpa(course, dawgPathFetch), ttlFor);
    }
    default:
      return { status: "error", message: "Unknown request" };
  }
}

chrome.runtime.onMessage.addListener((msg: Request, _sender, sendResponse) => {
  handle(msg).then(sendResponse, (err: unknown) =>
    sendResponse({ status: "error", message: err instanceof Error ? err.message : String(err) }),
  );
  return true;
});
