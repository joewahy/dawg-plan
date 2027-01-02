import { afterEach, describe, expect, it, vi } from "vitest";
import { ALL_SECTIONS, saveSettings } from "../src/shared/settings";
import { flush, stubChrome } from "./chrome-stub";

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  document.body.innerHTML = "";
});

const panels = () => document.querySelectorAll("[data-dawg-plan-panel]");

describe("content script on/off", () => {
  it("removes its cards when switched off and works again when switched on", async () => {
    stubChrome(() => ({ status: "no-match" }));
    document.body.innerHTML = `<main><table><tbody><tr id="r"><td><a>MATH 124</a></td><td>Calculus I</td></tr></tbody></table></main>`;
    await import("../src/content/index");
    await flush();
    vi.useFakeTimers();
    const hover = () => {
      const cell = document.querySelector("#r td")!;
      cell.dispatchEvent(new MouseEvent("mouseover", { bubbles: true }));
      cell.dispatchEvent(new MouseEvent("mousemove", { bubbles: true }));
      vi.advanceTimersByTime(400);
    };

    hover();
    expect(panels()).toHaveLength(1);
    await saveSettings({ enabled: false, mode: "hover", sections: ALL_SECTIONS });
    expect(panels()).toHaveLength(0);
    hover();
    expect(panels()).toHaveLength(0);
    await saveSettings({ enabled: true, mode: "hover", sections: ALL_SECTIONS });
    hover();
    expect(panels()).toHaveLength(1);
    await saveSettings({ enabled: false, mode: "hover", sections: ALL_SECTIONS });
  });
});
