import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { courseRows, startAlways } from "../src/content/always";
import courseHtml from "./fixtures/myplan-course-math124.html?raw";
import { flush, stubChrome } from "./chrome-stub";

const list = `<main><table><thead><tr><th>COURSE CODE</th><th>COURSE TITLE</th></tr></thead><tbody>
  <tr id="r1"><td><a>MATH 124</a><div>18 sections</div></td><td>Calculus I</td></tr>
  <tr id="r2"><td><a>MATH 125</a><div>14 sections</div></td><td>Calculus II</td></tr>
</tbody></table><ul><li>Gen Ed: NSc (1)</li></ul></main>`;

const panels = () => document.querySelectorAll("[data-dawg-plan-panel]");

beforeEach(() => stubChrome(() => ({ status: "no-match" })));
afterEach(() => {
  vi.unstubAllGlobals();
  document.body.innerHTML = "";
});

describe("courseRows", () => {
  it("finds the course rows of the search results", () => {
    document.body.innerHTML = list;
    expect(courseRows().map((r) => r.id)).toEqual(["r1", "r2"]);
  });

  it("leaves course-page section rows to hover", () => {
    document.body.innerHTML = courseHtml.slice(courseHtml.indexOf("<body>") + 6, courseHtml.lastIndexOf("</body>"));
    expect(courseRows()).toEqual([]);
  });
});

describe("startAlways", () => {
  it("opens a card under every course row and removes them on stop", async () => {
    document.body.innerHTML = list;
    const mode = startAlways();
    expect(panels().length).toBe(2);
    expect(mode.has(document.getElementById("r1")!)).toBe(true);
    mode.stop();
    expect(panels().length).toBe(0);
  });

  it("picks up rows MyPlan adds later", async () => {
    document.body.innerHTML = list;
    const mode = startAlways();
    document.querySelector("tbody")!.insertAdjacentHTML("beforeend", `<tr id="r3"><td>MATH 126</td><td>Calculus III</td></tr>`);
    await new Promise((r) => setTimeout(r, 250));
    expect(mode.has(document.getElementById("r3")!)).toBe(true);
    mode.stop();
  });

  it("stops quietly once the extension is reloaded under it", async () => {
    const { sendMessage } = stubChrome(() => ({ status: "no-match" }));
    document.body.innerHTML = list;
    const mode = startAlways();
    expect(panels().length).toBe(2);
    sendMessage.mockClear();
    (chrome.runtime as { id?: string }).id = undefined;
    document.querySelector("tbody")!.insertAdjacentHTML("beforeend", `<tr id="r3"><td>MATH 126</td><td>Calculus III</td></tr>`);
    await new Promise((r) => setTimeout(r, 250));
    expect(panels().length).toBe(0);
    expect(sendMessage).not.toHaveBeenCalled();
    mode.stop();
  });

  it("drops cards whose rows disappear", async () => {
    document.body.innerHTML = list;
    const mode = startAlways();
    const r1 = document.getElementById("r1")!;
    r1.remove();
    await new Promise((r) => setTimeout(r, 250));
    expect(mode.has(r1)).toBe(false);
    expect(panels().length).toBe(1);
    mode.stop();
    await flush();
  });
});
