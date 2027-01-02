import { SIGNED_IN_KEY, type Request, type SourceResult } from "../shared/messages";
import { parseInstructorName } from "../shared/names";
import { createCache, createRateLimiter, DAY, type StorageLike } from "./cache";
import { lookupGpa } from "./gpa";
import { lookupRmp } from "./rmp";
import { lookupSections } from "./sections";
import { ensureSignedIn } from "./signin";

const cache = createCache(chrome.storage.local as unknown as StorageLike);
const rmpLimit = createRateLimiter(750);
const rateLimitedFetch: typeof fetch = (input, init) => rmpLimit(() => fetch(input, init));
const dawgPathLimit = createRateLimiter(250);
const dawgPathFetch: typeof fetch = (input, init) => dawgPathLimit(() => fetch(input, init));
const myPlanLimit = createRateLimiter(250);
const myPlanFetch: typeof fetch = (input, init) => myPlanLimit(() => fetch(input, init));

function ttlFor(result: SourceResult<unknown>): number {
  if (result.status === "ok") return 7 * DAY;
  if (result.status === "no-match") return DAY;
  return 0;
}

function normalizeCourse(course: string): string {
  return course.replace(/\s+/g, " ").trim().toUpperCase();
}

/** Any course will do for asking DawgPath whether we're signed in. */
const PROBE_COURSE = "CSE 142";

/** After an automatic sign-in was abandoned, don't open another tab on every page for this long. */
const AUTO_COOLDOWN_MS = 30 * 60 * 1000;
const AUTO_COOLDOWN_KEY = "signin:auto-until";

async function inAutoCooldown(): Promise<boolean> {
  const { [AUTO_COOLDOWN_KEY]: until } = await chrome.storage.session.get(AUTO_COOLDOWN_KEY);
  return typeof until === "number" && Date.now() < until;
}

function startAutoCooldown() {
  return chrome.storage.session.set({ [AUTO_COOLDOWN_KEY]: Date.now() + AUTO_COOLDOWN_MS });
}

async function handle(msg: Request, sender: chrome.runtime.MessageSender): Promise<SourceResult<unknown>> {
  switch (msg.type) {
    case "rmp": {
      const name = parseInstructorName(msg.instructor);
      if (!name) return { status: "no-match" };
      return cache.wrap(`rmp:v1:${name.key}`, () => lookupRmp(name, rateLimitedFetch), ttlFor);
    }
    case "gpa": {
      const course = normalizeCourse(msg.course);
      return cache.wrap(`gpa:v4:${course}`, () => lookupGpa(course, dawgPathFetch), ttlFor);
    }
    case "sections": {
      const course = normalizeCourse(msg.course);
      return cache.wrap(`sections:v2:${course}`, () => lookupSections(course, myPlanFetch), (r) =>
        r.status === "ok" ? DAY : 0,
      );
    }
    case "dawgpath-status": {
      // Not cached: the popup wants the session as it is now.
      const result = await lookupGpa(PROBE_COURSE, dawgPathFetch);
      if (result.status === "unavailable") return result;
      return { status: "ok", data: null };
    }
    case "dawgpath-signin": {
      const course = normalizeCourse(msg.course);
      const deps = { fetchFn: dawgPathFetch, tabs: chrome.tabs };
      if (msg.auto && (await inAutoCooldown())) return lookupGpa(course, dawgPathFetch);
      // The popup has no tab of its own: sign in next to the one it was opened over.
      const opener = sender.tab ?? (await chrome.tabs.query({ active: true, currentWindow: true }))[0];
      const outcome = await ensureSignedIn(course, opener, deps);
      if (!sender.tab && outcome === "ok") await chrome.storage.local.set({ [SIGNED_IN_KEY]: Date.now() });
      if (msg.auto && outcome !== "ok") {
        await startAutoCooldown();
        return lookupGpa(course, dawgPathFetch);
      }
      if (outcome === "cancelled") return { status: "unavailable", reason: "Sign-in was cancelled.", signIn: true };
      if (outcome === "timeout") return { status: "unavailable", reason: "Sign-in timed out.", signIn: true };
      return handle({ type: "gpa", course: msg.course }, sender);
    }
    default:
      return { status: "error", message: "Unknown request" };
  }
}

chrome.runtime.onMessage.addListener((msg: Request, sender, sendResponse) => {
  handle(msg, sender).then(sendResponse, (err: unknown) =>
    sendResponse({ status: "error", message: err instanceof Error ? err.message : String(err) }),
  );
  return true;
});
