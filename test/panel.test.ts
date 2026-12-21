import { describe, expect, it, vi } from "vitest";
import { formatCoi, renderPanelBody, type PanelState } from "../src/content/panel";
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
        data: { course: "CSE 143", title: null, averageGpa: 3.4224, gradeCount: 3422, instructorAverageGpa: null, coi: null, url: "https://dawgpath.uw.edu/" },
      },
    });
    expect(el.textContent).toContain("3.42");
    expect(el.textContent).toContain("3,422");
    expect(el.textContent).not.toContain("Course Outcome Index");
  });

  it("renders the COI with its department average and meaning", () => {
    const el = render({
      gpa: {
        status: "ok",
        data: {
          course: "CSE 331",
          title: null,
          averageGpa: 3.42,
          gradeCount: 3422,
          instructorAverageGpa: null,
          coi: { course: -1, departmentAverage: -0.1, department: "CSE" },
          url: "https://dawgpath.uw.edu/",
        },
      },
    });
    expect(el.textContent).toContain("Course Outcome Index");
    expect(el.textContent).toContain("\u22121.0");
    expect(el.textContent).toContain("CSE avg");
    expect(el.textContent).toContain("Fewer students earned credit than predicted.");
    expect(el.querySelector<HTMLElement>(".coi-dot")?.style.left).toBe("40%");
    expect(el.querySelector<HTMLElement>(".coi-avg")?.style.left).toBe("49%");
  });

  it("links to DawgPath when signed out", () => {
    const el = render({ gpa: { status: "unavailable", reason: "Sign in to DawgPath to see GPA." } });
    expect([...el.querySelectorAll("a")].some((a) => a.textContent === "Open DawgPath")).toBe(true);
  });

  it("shows a Sign in button that calls onSignIn", () => {
    const onSignIn = vi.fn();
    const el = renderPanelBody(
      { ...base, gpa: { status: "unavailable", reason: "Sign in to DawgPath to see GPA.", signIn: true } },
      () => {},
      { onSignIn },
    );
    const button = el.querySelector<HTMLButtonElement>("button.signin");
    expect(button?.textContent).toBe("Sign in");
    button!.click();
    expect(onSignIn).toHaveBeenCalled();
  });

  it("shows the signing-in state", () => {
    expect(render({ gpa: { status: "signing-in" } }).textContent).toContain("Signing in to DawgPath…");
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

describe("formatCoi", () => {
  it("signs values and avoids negative zero", () => {
    expect(formatCoi(1.25)).toBe("+1.3");
    expect(formatCoi(-1.2)).toBe("\u22121.2");
    expect(formatCoi(-0.01)).toBe("0.0");
  });
});
