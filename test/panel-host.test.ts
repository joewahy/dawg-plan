import { afterEach, describe, expect, it } from "vitest";
import { createPanel, type PanelState } from "../src/content/panel";

const state: PanelState = { course: "MATH 124", rawInstructor: null, instructor: null, gpa: null, rmp: null };

function row() {
  document.body.innerHTML = `<table><tbody><tr id="r"><td>MATH 124</td><td>Calculus I</td></tr></tbody></table>`;
  return document.getElementById("r")!;
}

afterEach(() => {
  document.body.innerHTML = "";
});

describe("createPanel", () => {
  it("floating cards leave the table as it is", () => {
    const r = row();
    const panel = createPanel(undefined, undefined, { floating: true });
    panel.render(state, r);
    expect(document.querySelector("[data-dawg-plan-panel]")?.classList.contains("floating")).toBe(true);
    expect(r.querySelector("td")!.style.paddingBottom).toBe("");
    panel.destroy();
  });

  it("inline cards open space under the row and give it back when removed", () => {
    const r = row();
    const panel = createPanel();
    panel.render(state, r);
    expect(r.querySelector("td")!.style.paddingBottom).not.toBe("");
    panel.destroy();
    expect(r.querySelector("td")!.style.paddingBottom).toBe("");
  });
});
