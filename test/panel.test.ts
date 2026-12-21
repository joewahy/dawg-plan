import { describe, expect, it, vi } from "vitest";
import { renderPanelBody, type PanelState } from "../src/content/panel";
import { parseInstructorName } from "../src/shared/names";

const base: PanelState = {
  course: "CSE 143",
  rawInstructor: "REGES,STUART",
  instructor: parseInstructorName("REGES,STUART"),
  gpa: { status: "loading" },
  rmp: { status: "loading" },
};

const render = (patch: Partial<PanelState> = {}) => renderPanelBody({ ...base, ...patch }, () => {});

describe("renderPanelBody", () => {
  it("shows the course and instructor in the header", () => {
    expect(render().querySelector("h2")?.textContent).toBe("CSE 143 · Stuart Reges");
  });

  it("shows loading states", () => {
    expect(render().textContent).toContain("Loading…");
  });

  it("renders RMP stats and link", () => {
    const el = render({
      rmp: {
        status: "ok",
        data: {
          firstName: "Stuart",
          lastName: "Reges",
          department: "Computer Science",
          avgRating: 3.8,
          avgDifficulty: 3.5,
          wouldTakeAgainPercent: 67.7686,
          numRatings: 263,
          url: "https://www.ratemyprofessors.com/professor/498702",
        },
      },
    });
    expect(el.textContent).toContain("3.8");
    expect(el.textContent).toContain("68%");
    expect(el.textContent).toContain("263 ratings");
    const a = [...el.querySelectorAll("a")].find((x) => x.textContent === "View on RMP");
    expect(a?.getAttribute("rel")).toBe("noopener noreferrer");
  });

  it("renders the course GPA and grade count", () => {
    const el = render({
      gpa: {
        status: "ok",
        data: { course: "CSE 143", title: null, averageGpa: 3.4224, gradeCount: 3422, instructorAverageGpa: null, url: "https://dawgpath.uw.edu/" },
      },
    });
    expect(el.textContent).toContain("3.42");
    expect(el.textContent).toContain("3,422");
  });

  it("links to DawgPath when signed out", () => {
    const el = render({ gpa: { status: "unavailable", reason: "Sign in to DawgPath to see GPA." } });
    expect([...el.querySelectorAll("a")].some((a) => a.textContent === "Open DawgPath")).toBe(true);
  });

  it("offers an RMP search link on no-match", () => {
    const a = [...render({ rmp: { status: "no-match" } }).querySelectorAll("a")].find((x) => x.textContent === "Search RMP");
    expect(a?.href).toContain("search/professors/1530?q=Stuart%20Reges");
  });

  it("shows errors without throwing", () => {
    expect(render({ gpa: { status: "error", message: "offline" } }).textContent).toContain("Couldn't load GPA: offline");
  });

  it("renders page text as text, not HTML", () => {
    const el = render({ course: "<img src=x onerror=alert(1)>", instructor: null, rawInstructor: "X" });
    expect(el.querySelector("img")).toBeNull();
  });

  it("calls onClose from the close button", () => {
    const onClose = vi.fn();
    renderPanelBody(base, onClose).querySelector("button")!.click();
    expect(onClose).toHaveBeenCalled();
  });
});
