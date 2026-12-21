import { afterEach, describe, expect, it, vi } from "vitest";
import { loadSettings, onSettingsChange, saveSettings } from "../src/shared/settings";
import { stubChrome } from "./chrome-stub";

afterEach(() => vi.unstubAllGlobals());

describe("settings", () => {
  it("defaults to hover", async () => {
    stubChrome(() => null);
    expect(await loadSettings()).toEqual({ mode: "hover" });
  });

  it("saves, loads and notifies", async () => {
    const { store } = stubChrome(() => null);
    const listener = vi.fn();
    onSettingsChange(listener);
    await saveSettings({ mode: "always" });
    expect(await loadSettings()).toEqual({ mode: "always" });
    expect(listener).toHaveBeenCalledWith({ mode: "always" });
    store.settings = { mode: "bogus" };
    expect(await loadSettings()).toEqual({ mode: "hover" });
  });
});
