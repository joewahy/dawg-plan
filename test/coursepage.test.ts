import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { courseOverview, onCoursePage, startCoursePage } from "../src/content/coursepage";
import courseHtml from "./fixtures/myplan-course-math124.html?raw";
import { flush, stubChrome } from "./chrome-stub";

const coursePage = courseHtml.slice(courseHtml.indexOf("<body>") + 6, courseHtml.lastIndexOf("</body>"));
const panels = () => [...document.querySelectorAll("[data-dawg-plan-panel]")];
const settle = () => new Promise((r) => setTimeout(r, 250));

let sendMessage: ReturnType<typeof stubChrome>["sendMessage"];
beforeEach(() => {
  ({ sendMessage } = stubChrome(() => ({ status: "no-match" })));
});
afterEach(() => {
  document.body.innerHTML = "";
});

describe("courseOverview", () => {
  it("finds the overview list and course code on a course page", () => {
    document.body.innerHTML = coursePage;
    const page = courseOverview();
    expect(page?.course).toBe("MATH 124");
    expect(page?.anchor.tagName).toBe("DL");
    expect(page?.anchor.lastElementChild?.previousElementSibling?.textContent).toContain("Overlapping Courses");
    expect(onCoursePage()).toBe(true);
  });

  it("is null elsewhere", () => {
    document.body.innerHTML = `<main><table><tr><td>MATH 124</td></tr></table></main>`;
    expect(courseOverview()).toBeNull();
    expect(onCoursePage()).toBe(false);
  });
});

describe("startCoursePage", () => {
  it("opens the course card under Overlapping Courses without hovering", async () => {
    document.body.innerHTML = coursePage;
    const stop = startCoursePage();
    expect(panels()).toHaveLength(1);
    expect(panels()[0]!.classList.contains("section")).toBe(true);
    expect(document.querySelector<HTMLElement>(".cdpCourseDetails dl")!.style.marginBottom).not.toBe("");
    await flush();
    const types = sendMessage.mock.calls.map(([msg]) => msg);
    expect(types).toContainEqual({ type: "gpa", course: "MATH 124" });
    expect(types).toContainEqual({ type: "sections", course: "MATH 124" });
    stop();
    expect(panels()).toHaveLength(0);
  });

  it("has no × and swaps to the next course when MyPlan navigates", async () => {
    document.body.innerHTML = coursePage;
    const stop = startCoursePage();
    expect(panels()[0]!.shadowRoot!.querySelector(".close")).toBeNull();

    document.querySelector("main h1")!.textContent = "MATH 125 Calculus with Analytic Geometry II (5)";
    await settle();
    expect(panels()).toHaveLength(1);
    expect(sendMessage.mock.calls.map(([msg]) => msg)).toContainEqual({ type: "gpa", course: "MATH 125" });
    stop();
  });

  it("opens no card off course pages", async () => {
    document.body.innerHTML = `<main><table><tr><td>MATH 124</td></tr></table></main>`;
    const stop = startCoursePage();
    await settle();
    expect(panels()).toHaveLength(0);
    stop();
  });
});
