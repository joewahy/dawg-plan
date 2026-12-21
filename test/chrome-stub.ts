import { vi } from "vitest";
import type { Request } from "../src/shared/messages";

/** Installs a fake chrome.runtime/storage; respond decides each message's reply. */
export function stubChrome(respond: (msg: Request) => unknown) {
  const sendMessage = vi.fn(async (msg: Request) => respond(msg));
  const store: Record<string, unknown> = {};
  const listeners: ((changes: Record<string, { newValue: unknown }>, area: string) => void)[] = [];
  vi.stubGlobal("chrome", {
    runtime: { id: "test-extension", sendMessage },
    storage: {
      sync: {
        get: vi.fn(async (key: string) => (key in store ? { [key]: store[key] } : {})),
        set: vi.fn(async (items: Record<string, unknown>) => {
          Object.assign(store, items);
          for (const [k, v] of Object.entries(items)) for (const l of listeners) l({ [k]: { newValue: v } }, "sync");
        }),
      },
      onChanged: { addListener: (l: (typeof listeners)[number]) => listeners.push(l) },
    },
  });
  return { sendMessage, store };
}

export const flush = () => new Promise((r) => setTimeout(r, 0));
