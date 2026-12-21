import { describe, expect, it, vi } from "vitest";
import { cardBox, OPEN_MS, RowSpace, SCROLL_MS, scrollToFit, smoothScrollBy, spaceTargets } from "../src/content/inline";

function table() {
  document.body.innerHTML = `<table>
    <tbody id="a"><tr id="main"><td>A</td><td>MWF</td></tr><tr id="details" hidden><td colspan="2">x</td></tr></tbody>
    <tbody id="b"><tr><td>B</td><td>TTh</td></tr><tr id="shown"><td colspan="2">y</td></tr></tbody>
  </table><div id="card-row">CSE 143</div>`;
}

describe("spaceTargets", () => {
  it("uses the cells of a table row", () => {
    table();
    const targets = spaceTargets(document.getElementById("main")!);
    expect(targets.map((t) => t.prop)).toEqual(["paddingBottom", "paddingBottom"]);
  });

  it("uses the last visible row of a section tbody", () => {
    table();
    expect(spaceTargets(document.getElementById("a")!)[0]!.el.parentElement!.id).toBe("main");
    expect(spaceTargets(document.getElementById("b")!)[0]!.el.parentElement!.id).toBe("shown");
  });

  it("uses the bottom margin of other elements", () => {
    table();
    expect(spaceTargets(document.getElementById("card-row")!)).toEqual([
      { el: document.getElementById("card-row"), prop: "marginBottom" },
    ]);
  });
});

describe("RowSpace", () => {
  it("adds space on top of each cell's own padding and restores it on close", () => {
    table();
    const cell = document.querySelector<HTMLElement>("#main td")!;
    cell.style.paddingBottom = "6px";
    const space = new RowSpace();
    space.open(document.getElementById("main")!);
    space.set(100, false);
    expect(cell.style.paddingBottom).toBe("106px");
    space.close(false);
    expect(cell.style.paddingBottom).toBe("6px");
  });

  it("animates and restores inline styles after collapsing", () => {
    vi.useFakeTimers();
    table();
    const cell = document.querySelector<HTMLElement>("#main td")!;
    const base = getComputedStyle(cell).paddingBottom;
    const space = new RowSpace();
    space.open(document.getElementById("main")!);
    space.set(80, true);
    expect(cell.style.transition).toContain("padding-bottom");
    space.close(true);
    expect(cell.style.paddingBottom).toBe(base);
    vi.advanceTimersByTime(OPEN_MS + 50);
    expect(cell.style.paddingBottom).toBe("");
    expect(cell.style.transition).toBe("");
    vi.useRealTimers();
  });

  it("closes the previous row when opening another", () => {
    table();
    const first = document.querySelector<HTMLElement>("#main td")!;
    const space = new RowSpace();
    space.open(document.getElementById("main")!);
    space.set(50, false);
    space.open(document.getElementById("card-row")!);
    expect(first.style.paddingBottom).toBe("");
    space.set(50, false);
    expect(document.getElementById("card-row")!.style.marginBottom).toBe("50px");
  });
});

describe("cardBox", () => {
  it("sits below the row's original height, inset from its sides", () => {
    expect(cardBox({ left: 100, top: 200, width: 800 }, 40, { x: 0, y: 500 })).toEqual({ left: 108, top: 744, width: 784 });
  });

  it("leaves the requested gap above the card", () => {
    expect(cardBox({ left: 100, top: 200, width: 800 }, 40, { x: 0, y: 500 }, 8, 16).top).toBe(756);
  });
});

describe("scrollToFit", () => {
  it("doesn't scroll when the card fits", () => {
    expect(scrollToFit(700, 400, 800)).toBe(0);
  });

  it("scrolls just enough to show the card's bottom", () => {
    expect(scrollToFit(900, 600, 800)).toBe(108);
  });

  it("never pushes the hovered row above the top of the window", () => {
    expect(scrollToFit(1400, 300, 800)).toBe(292);
  });
});

describe("smoothScrollBy", () => {
  it("reaches the target even when the page sets scroll-behavior: smooth", () => {
    vi.useFakeTimers({ toFake: ["requestAnimationFrame", "cancelAnimationFrame", "performance"] });
    const el = document.createElement("div");
    let top = 100;
    Object.defineProperty(el, "scrollTop", { get: () => top });
    // Mimics CSS smooth scrolling: anything but an instant jump only gets partway.
    el.scrollTo = ((opts: ScrollToOptions) => {
      const target = opts.top ?? top;
      top = opts.behavior === "instant" ? target : top + (target - top) / 4;
    }) as Element["scrollTo"];
    smoothScrollBy(el, 200);
    vi.advanceTimersByTime(SCROLL_MS + 50);
    expect(top).toBe(300);
    vi.useRealTimers();
  });
});
