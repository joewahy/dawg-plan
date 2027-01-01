import { describe, expect, it, vi } from "vitest";
import { cardBox, OPEN_MS, pickBackground, rowBackground, RowSpace, SCROLL_MS, scrollToFit, smoothScrollBy, spaceTargets } from "../src/content/inline";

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

  const widen = { minWidth: 720, viewportWidth: 1000 };

  it("widens a card under a narrow row", () => {
    expect(cardBox({ left: 140, top: 200, width: 350 }, 40, { x: 0, y: 0 }, 8, 4, widen)).toMatchObject({ left: 148, width: 720 });
  });

  it("keeps a widened card inside the window", () => {
    expect(cardBox({ left: 500, top: 200, width: 350 }, 40, { x: 0, y: 0 }, 8, 4, widen)).toMatchObject({ left: 272, width: 720 });
    expect(cardBox({ left: 140, top: 200, width: 350 }, 40, { x: 0, y: 0 }, 8, 4, { ...widen, viewportWidth: 500 })).toMatchObject({ left: 8, width: 484 });
  });

  it("leaves a wide row's card alone", () => {
    expect(cardBox({ left: 100, top: 200, width: 900 }, 40, { x: 0, y: 0 }, 8, 4, widen)).toMatchObject({ left: 108, width: 884 });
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

describe("pickBackground", () => {
  const none = { backgroundColor: "rgba(0, 0, 0, 0)", boxShadow: "none" };

  it("is white when nothing is painted", () => {
    expect(pickBackground([none, none])).toBe("rgb(255, 255, 255)");
  });

  it("takes the first opaque background from the inside out", () => {
    expect(pickBackground([none, { backgroundColor: "rgb(245, 246, 248)", boxShadow: "none" }, { backgroundColor: "rgb(0, 0, 0)", boxShadow: "none" }])).toBe(
      "rgb(245, 246, 248)",
    );
  });

  it("lays a Bootstrap stripe tint over the background", () => {
    const stripe = { backgroundColor: "rgba(0, 0, 0, 0)", boxShadow: "rgba(0, 0, 0, 0.05) 0px 0px 0px 9999px inset" };
    expect(pickBackground([stripe, { backgroundColor: "rgb(255, 255, 255)", boxShadow: "none" }])).toBe("rgb(242, 242, 242)");
  });

  it("ignores ordinary shadows", () => {
    const shadow = { backgroundColor: "rgba(0, 0, 0, 0)", boxShadow: "rgba(0, 0, 0, 0.2) 0px 2px 4px 0px" };
    expect(pickBackground([shadow])).toBe("rgb(255, 255, 255)");
  });
});

describe("rowBackground", () => {
  it("reads the row's color from the page", () => {
    document.body.innerHTML = `<table><tbody><tr id="r" style="background-color: rgb(240, 241, 243)"><td>MATH 124</td></tr></tbody></table>`;
    expect(rowBackground(document.getElementById("r")!)).toBe("rgb(240, 241, 243)");
  });
});
