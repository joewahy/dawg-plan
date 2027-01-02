import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { startHover } from "../src/content/hover";
import { stubChrome } from "./chrome-stub";

const list = `<main><table><tbody>
  <tr id="r1"><td><a>MATH 124</a><div>18 sections</div></td><td>Calculus I</td></tr>
  <tr id="r2"><td><a>MATH 125</a><div>14 sections</div></td><td>Calculus II</td></tr>
</tbody></table></main>`;

const panels = () => [...document.querySelectorAll("[data-dawg-plan-panel]")];
const hoverRow = (id: string) => {
  const cell = document.querySelector(`#${id} td`)!;
  cell.dispatchEvent(new MouseEvent("mouseover", { bubbles: true }));
  cell.dispatchEvent(new MouseEvent("mousemove", { bubbles: true }));
  vi.advanceTimersByTime(400);
};

beforeEach(() => {
  vi.useFakeTimers();
  stubChrome(() => ({ status: "no-match" }));
  document.body.innerHTML = list;
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  document.body.innerHTML = "";
});

describe("startHover", () => {
  it("keeps a pinned card open inline and goes on hovering with a new one", () => {
    const stop = startHover();
    hoverRow("r1");
    expect(panels()).toHaveLength(1);
    const pinnedHost = panels()[0]!;
    expect(pinnedHost.classList.contains("soft")).toBe(true);
    (pinnedHost.shadowRoot!.querySelector(".pin") as HTMLButtonElement).click();
    expect(pinnedHost.classList.contains("floating")).toBe(false);
    // A pinned card keeps the hover cards' soft look.
    expect(pinnedHost.classList.contains("soft")).toBe(true);

    hoverRow("r2");
    expect(panels()).toHaveLength(2);
    expect(panels()[1]!.classList.contains("floating")).toBe(true);

    // Leaving the page hides the hover card; the pinned one stays.
    document.body.dispatchEvent(new MouseEvent("mouseout", { bubbles: true, relatedTarget: null }));
    vi.advanceTimersByTime(400);
    expect(panels()).toEqual([pinnedHost]);

    // Hovering the pinned row doesn't open a second card for it.
    hoverRow("r1");
    expect(panels()).toEqual([pinnedHost]);

    stop();
    expect(panels()).toHaveLength(0);
  });

  it("offers no Keep open on the academic year plan", () => {
    document.body.innerHTML = `<h1>Academic Year 2026-2027</h1>${list}`;
    const stop = startHover();
    hoverRow("r1");
    const shadow = panels()[0]!.shadowRoot!;
    expect(shadow.querySelector(".close")).not.toBeNull();
    expect(shadow.querySelector(".pin")).toBeNull();
    stop();
  });

  it("offers Keep open for Backup rows but not Registered Courses rows", () => {
    const row = (id: string, course: string) => `<table><tbody><tr id="${id}"><td><a>${course}</a></td><td>Title</td></tr></tbody></table>`;
    document.body.innerHTML = `<main><h1>Winter 2027</h1>
      <div><h2>Backup</h2>${row("backup", "CSE 421")}</div>
      <div><h2>Registered Courses</h2>${row("registered", "CSE 333")}</div></main>`;
    const stop = startHover();
    const pin = () => panels()[0]!.shadowRoot!.querySelector(".pin");
    hoverRow("registered");
    expect(pin()).toBeNull();
    hoverRow("backup");
    expect(pin()).not.toBeNull();
    stop();
  });

  it("opens a card on the hovered calendar class, without Keep open", () => {
    document.body.innerHTML = `<main><h2>Registered Schedule</h2><table>
      <thead><tr><th>MONDAY</th><th>FRIDAY</th></tr></thead>
      <tbody><tr>
        <td><div id="b331"><span>CSE 331 B</span></div></td>
        <td><div id="b333"><i></i><span>CSE 333 A</span></div></td>
      </tr></tbody></table></main>`;
    const stop = startHover();
    document.querySelector("#b333 span")!.dispatchEvent(new MouseEvent("mouseover", { bubbles: true }));
    vi.advanceTimersByTime(400);
    const shadow = panels()[0]!.shadowRoot!;
    expect(shadow.querySelector("h2")!.textContent).toBe("CSE 333");
    expect(shadow.querySelector(".pin")).toBeNull();
    stop();
  });
});
