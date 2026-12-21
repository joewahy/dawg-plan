import { describe, expect, it } from "vitest";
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
