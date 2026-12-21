import { lookupGpa } from "./gpa";

const LOGIN_URL = "https://dawgpath.uw.edu/saml/login?next=/";
export const TIMEOUT_MS = 5 * 60 * 1000;
const POLL_MS = 1000;

export type SignInOutcome = "ok" | "cancelled" | "timeout";

type Tabs = Pick<typeof chrome.tabs, "create" | "update" | "remove" | "get">;

export interface SignInDeps {
  fetchFn: typeof fetch;
  tabs: Tabs;
  sleep?: (ms: number) => Promise<void>;
  now?: () => number;
}

async function isSignedIn(course: string, fetchFn: typeof fetch): Promise<boolean> {
  try {
    const result = await lookupGpa(course, fetchFn);
    return !(result.status === "unavailable" && result.signIn);
  } catch {
    return false;
  }
}

async function tabExists(tabs: Tabs, id: number): Promise<boolean> {
  try {
    await tabs.get(id);
    return true;
  } catch {
    return false;
  }
}

/**
 * Opens DawgPath's SAML login in a tab next to the opener and switches to it
 * at once, so the student can sign in if UW asks. When UW SSO completes on its
 * own the tab only flashes by. The tab is closed and the opener refocused once
 * DawgPath answers. course is only used to probe the API.
 */
async function run(course: string, opener: chrome.tabs.Tab | undefined, deps: SignInDeps): Promise<SignInOutcome> {
  const { fetchFn, tabs } = deps;
  const sleep = deps.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  const now = deps.now ?? Date.now;

  if (await isSignedIn(course, fetchFn)) return "ok";

  const tab = await tabs.create({
    url: LOGIN_URL,
    active: true,
    windowId: opener?.windowId,
    index: opener ? opener.index + 1 : undefined,
    openerTabId: opener?.id,
  });
  const tabId = tab.id!;
  const start = now();

  try {
    while (now() - start < TIMEOUT_MS) {
      await sleep(POLL_MS);
      if (!(await tabExists(tabs, tabId))) return "cancelled";
      if (await isSignedIn(course, fetchFn)) {
        if (opener?.id != null) await tabs.update(opener.id, { active: true }).catch(() => undefined);
        return "ok";
      }
    }
    return "timeout";
  } finally {
    await tabs.remove(tabId).catch(() => undefined);
  }
}

let inFlight: Promise<SignInOutcome> | null = null;

/** Clicking Sign in on several cards shares one sign-in tab. */
export function ensureSignedIn(course: string, opener: chrome.tabs.Tab | undefined, deps: SignInDeps) {
  inFlight ??= run(course, opener, deps).finally(() => {
    inFlight = null;
  });
  return inFlight;
}
