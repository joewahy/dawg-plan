import { describe, expect, it, vi } from "vitest";
import fixture from "./fixtures/dawgpath-cse331.json";
import { ensureSignedIn, SILENT_MS, TIMEOUT_MS, type SignInDeps } from "../src/background/signin";

const signedOut = () => ({ ok: false, status: 0, type: "opaqueredirect", headers: new Headers() }) as Response;
const signedIn = () =>
  new Response(JSON.stringify(fixture), { status: 200, headers: { "Content-Type": "application/json" } });

const opener = { id: 7, index: 2, windowId: 1 } as chrome.tabs.Tab;

/** signedInAfter: number of API probes that answer "signed out" before the session works. */
function setup(signedInAfter: number, { closeTabAfterPolls = Infinity } = {}) {
  let t = 0;
  let probes = 0;
  let polls = 0;
  const open = new Set<number>();
  const fetchFn = vi.fn(async () => (probes++ < signedInAfter ? signedOut() : signedIn())) as unknown as typeof fetch;
  const tabs = {
    create: vi.fn(async () => {
      open.add(99);
      return { id: 99 } as chrome.tabs.Tab;
    }),
    update: vi.fn(async () => ({}) as chrome.tabs.Tab),
    remove: vi.fn(async (id: number) => {
      open.delete(id);
    }),
    get: vi.fn(async (id: number) => {
      if (++polls > closeTabAfterPolls) open.delete(id);
      if (!open.has(id)) throw new Error("No tab");
      return { id } as chrome.tabs.Tab;
    }),
  };
  const deps: SignInDeps = {
    fetchFn,
    tabs: tabs as unknown as SignInDeps["tabs"],
    sleep: async (ms) => {
      t += ms;
    },
    now: () => t,
  };
  return { deps, tabs, fetchFn };
}

describe("ensureSignedIn", () => {
  it("does nothing when already signed in", async () => {
    const { deps, tabs } = setup(0);
    expect(await ensureSignedIn("CSE 331", opener, deps)).toBe("ok");
    expect(tabs.create).not.toHaveBeenCalled();
  });

  it("signs in silently in a background tab next to MyPlan, then closes it", async () => {
    const { deps, tabs } = setup(3);
    expect(await ensureSignedIn("CSE 331", opener, deps)).toBe("ok");
    expect(tabs.create).toHaveBeenCalledWith({
      url: "https://dawgpath.uw.edu/saml/login?next=/",
      active: false,
      windowId: 1,
      index: 3,
      openerTabId: 7,
    });
    expect(tabs.update).not.toHaveBeenCalled();
    expect(tabs.remove).toHaveBeenCalledWith(99);
  });

  it("shows the tab when UW asks for a password, then returns to MyPlan", async () => {
    const polls = SILENT_MS / 1000;
    const { deps, tabs } = setup(polls + 3);
    expect(await ensureSignedIn("CSE 331", opener, deps)).toBe("ok");
    expect(tabs.update).toHaveBeenNthCalledWith(1, 99, { active: true });
    expect(tabs.update).toHaveBeenNthCalledWith(2, 7, { active: true });
    expect(tabs.remove).toHaveBeenCalledWith(99);
  });

  it("reports cancelled when the sign-in tab is closed", async () => {
    const { deps } = setup(Infinity, { closeTabAfterPolls: 2 });
    expect(await ensureSignedIn("CSE 331", opener, deps)).toBe("cancelled");
  });

  it("gives up after the timeout and closes the tab", async () => {
    const { deps, tabs } = setup(Infinity);
    expect(await ensureSignedIn("CSE 331", opener, deps)).toBe("timeout");
    expect(tabs.remove).toHaveBeenCalledWith(99);
    expect(tabs.get.mock.calls.length).toBe(TIMEOUT_MS / 1000);
  });

  it("shares one sign-in tab between concurrent clicks", async () => {
    const { deps, tabs } = setup(3);
    const [a, b] = await Promise.all([
      ensureSignedIn("CSE 331", opener, deps),
      ensureSignedIn("CSE 143", opener, deps),
    ]);
    expect([a, b]).toEqual(["ok", "ok"]);
    expect(tabs.create).toHaveBeenCalledTimes(1);
  });

  it("treats network errors while probing as still signed out", async () => {
    const { deps, fetchFn } = setup(0);
    vi.mocked(fetchFn).mockRejectedValueOnce(new TypeError("Failed to fetch"));
    expect(await ensureSignedIn("CSE 331", opener, deps)).toBe("ok");
  });
});
