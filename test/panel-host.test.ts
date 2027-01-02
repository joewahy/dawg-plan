import { afterEach, describe, expect, it, vi } from "vitest";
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

  it("pinning turns a floating card inline and swaps its callbacks", () => {
    const r = row();
    const firstHide = vi.fn();
    const pinnedHide = vi.fn();
    const panel = createPanel(firstHide, { onPin: () => {} }, { floating: true, scrollToFit: true });
    panel.render(state, r);
    const host = document.querySelector("[data-dawg-plan-panel]")!;
    expect(host.shadowRoot!.querySelector(".pin")).not.toBeNull();

    panel.pin(pinnedHide, {});
    expect(host.classList.contains("floating")).toBe(false);
    expect(host.shadowRoot!.querySelector(".pin")).toBeNull();
    expect(r.querySelector("td")!.style.paddingBottom).not.toBe("");

    panel.hide();
    expect(pinnedHide).toHaveBeenCalled();
    expect(firstHide).not.toHaveBeenCalled();
    panel.destroy();
  });

  it("carries the row's left bar down an inline card only", () => {
    document.body.innerHTML = `<ul><li id="r"><div style="border-left: 4px solid rgb(222, 226, 230)">CSE 421</div></li></ul>`;
    const r = document.getElementById("r")!;
    const panel = createPanel(undefined, undefined, { floating: true });
    panel.render(state, r);
    const shadow = document.querySelector("[data-dawg-plan-panel]")!.shadowRoot!;
    expect(shadow.querySelector(".rail")).toBeNull();

    panel.pin(() => {}, {});
    const rail = shadow.querySelector<HTMLElement>(".rail")!;
    expect(rail.style.width).toBe("4px");
    expect(rail.style.background).toBe("rgb(222, 226, 230)");

    panel.hide();
    expect(shadow.querySelector(".rail")).toBeNull();
    panel.destroy();
  });

  it("marks the host with its look, none for the default outlined card", () => {
    const r = row();
    const outlined = createPanel();
    outlined.render(state, r);
    expect(document.querySelector("[data-dawg-plan-panel]")!.className).toBe("");
    outlined.destroy();
    const section = createPanel(undefined, undefined, { look: "section" });
    section.render(state, r);
    expect(document.querySelector("[data-dawg-plan-panel]")!.classList.contains("section")).toBe(true);
    section.destroy();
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
