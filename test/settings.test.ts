import { afterEach, describe, expect, it, vi } from "vitest";
import { ALL_SECTIONS, loadSettings, onSettingsChange, saveSettings } from "../src/shared/settings";
import { stubChrome } from "./chrome-stub";

afterEach(() => vi.unstubAllGlobals());

describe("settings", () => {
  it("defaults to hover", async () => {
    stubChrome(() => null);
    expect(await loadSettings()).toEqual({ enabled: true, mode: "hover", sections: ALL_SECTIONS });
  });

  it("saves, loads and notifies", async () => {
    const { store } = stubChrome(() => null);
    const listener = vi.fn();
    onSettingsChange(listener);
    await saveSettings({ enabled: false, mode: "always", sections: ALL_SECTIONS });
    expect(await loadSettings()).toEqual({ enabled: false, mode: "always", sections: ALL_SECTIONS });
    expect(listener).toHaveBeenCalledWith({ enabled: false, mode: "always", sections: ALL_SECTIONS });
    // Settings saved before the on/off switch have no "enabled": on.
    store.settings = { mode: "bogus" };
    expect(await loadSettings()).toEqual({ enabled: true, mode: "hover", sections: ALL_SECTIONS });
  });
});
