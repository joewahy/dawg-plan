import { beforeEach, describe, expect, it } from "vitest";
import { parseInstructorName } from "../src/shared/names";
import html from "./fixtures/myplan-course-math124.html?raw";
import { contextFor, findInstructorText, parseCourseCode } from "../src/content/myplan";

describe("parseCourseCode", () => {
  it.each([
    ["CSE 143 Computer Programming II", "CSE 143"],
    ["CSE143", "CSE 143"],
    ["A A 210 Engineering Statics", "A A 210"],
    ["C LIT 200", "C LIT 200"],
  ])("%s -> %s", (text, code) => {
    expect(parseCourseCode(text)).toBe(code);
  });

  it("returns null without a code", () => {
    expect(parseCourseCode("Computer Programming")).toBeNull();
  });
});

describe("findInstructorText", () => {
  it("finds LAST,FIRST names", () => {
    expect(findInstructorText("A 12345 MWF 9:30 REGES,STUART M Open")).toBe("REGES,STUART M");
  });

  it("returns null when absent", () => {
    expect(findInstructorText("CSE 143 lecture")).toBeNull();
  });
});

describe("contextFor", () => {
  it("reads course and instructor from the enclosing row", () => {
    document.body.innerHTML = `<table><tr><td>CSE 143</td><td><span id="t">A</span></td><td>REGES,STUART</td></tr></table>`;
    const ctx = contextFor(document.getElementById("t"));
    expect(ctx).toMatchObject({ course: "CSE 143", instructor: "REGES,STUART" });
    expect(ctx?.row.tagName).toBe("TR");
  });

  it("ignores elements outside any course container", () => {
    document.body.innerHTML = `<div id="t">hello</div>`;
    expect(contextFor(document.getElementById("t"))).toBeNull();
  });
});

describe("contextFor on a MyPlan course page (MATH 124 fixture)", () => {
  const bodyHtml = html.slice(html.indexOf("<body>") + 6, html.lastIndexOf("</body>"));
  const at = (section: string, selector = "td:nth-child(3)") =>
    document.querySelector(`[id="section-code-2027-1-MATH-124-${section}"]`)!.closest("tbody")!.querySelector(selector);

  beforeEach(() => {
    document.body.innerHTML = bodyHtml;
  });

  it("reads the lecture's course, section and instructor", () => {
    expect(contextFor(at("A"))).toMatchObject({
      course: "MATH 124",
      section: "A",
      instructor: "Charles Anthony Camacho",
      otherInstructors: [],
      instructorFrom: null,
    });
  });

  it("uses the lecture's instructor for its quiz sections", () => {
    expect(contextFor(at("AB"))).toMatchObject({ section: "AB", instructor: "Charles Anthony Camacho", instructorFrom: "A" });
    expect(contextFor(at("CA"))).toMatchObject({ section: "CA", instructor: "Jonah K Ostroff", instructorFrom: "C" });
  });

  it("handles a suspended quiz and a to-be-arranged lecture", () => {
    expect(contextFor(at("AE"))).toMatchObject({ section: "AE", instructor: "Charles Anthony Camacho", instructorFrom: "A" });
    expect(contextFor(at("D"))).toMatchObject({ section: "D", instructor: "Jonah K Ostroff", instructorFrom: null });
  });

  it("anchors on the whole section, including its details row", () => {
    const tbody = document.getElementById("winter-a") as HTMLTableSectionElement;
    const details = tbody.rows[1]!.querySelector("li")!;
    expect(contextFor(details)?.row).toBe(tbody);
  });

  it("ignores the table header", () => {
    expect(contextFor(document.querySelector(".cdpSectionsTable thead th"))).toBeNull();
  });

  it("parses the instructor name for RateMyProfessor lookups", () => {
    expect(parseInstructorName(contextFor(at("C"))!.instructor!)?.key).toBe("jonah ostroff");
  });
});
