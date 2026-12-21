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

  it("includes the section in the title and shows the instructor note", () => {
    const el = render({ section: "AB", instructorNote: "Instructor of lecture A." });
    expect(el.querySelector("h2")?.textContent).toBe("CSE 143 AB · Stuart Reges");
    expect(el.textContent).toContain("Instructor of lecture A.");
  });

  it("explains where instructors are when a row has none", () => {
    const course = render({ instructor: null, rawInstructor: null, rmp: null });
    expect(course.textContent).toContain("Open the course and hover a section");
    const quiz = render({ section: "AE", instructor: null, rawInstructor: null, rmp: null });
    expect(quiz.textContent).toContain("No instructor listed for this section.");
  });

  it("lists lecture instructors with their ratings for a course row", () => {
    const el = render({
      instructor: null,
      rawInstructor: null,
      rmp: null,
      lecturers: {
        status: "ok",
        data: {
          term: "Winter 2027",
          unstaffedSections: ["E"],
          rows: [
            {
              name: "Charles Anthony Camacho",
              display: "Charles Camacho",
              sections: ["A", "B"],
              rmp: {
                status: "ok",
                data: {
                  firstName: "Charles",
                  lastName: "Camacho",
                  department: "Mathematics",
                  avgRating: 4.06,
                  avgDifficulty: 3.2,
                  wouldTakeAgainPercent: 80,
                  numRatings: 115,
                  url: "https://www.ratemyprofessors.com/professor/1",
                },
              },
            },
            { name: "Jonah K Ostroff", display: "Jonah Ostroff", sections: ["C"], rmp: { status: "no-match" } },
            { name: "Pat Q", display: "Pat Q", sections: ["D"], rmp: { status: "loading" } },
          ],
        },
      },
    });
    const text = el.textContent ?? "";
    expect(text).toContain("Instructors · Winter 2027");
    expect(text).toContain("Charles Camacho · Lectures A, B");
    const values = [...el.querySelectorAll(".lecturer .value")].map((v) => v.firstChild?.textContent);
    expect(values).toEqual(["4.1", "3.2", "115"]);
    // Rating and difficulty carry a small "/ 5" beside the number; the count doesn't.
    expect([...el.querySelectorAll(".lecturer .value")].map((v) => v.querySelector(".of")?.textContent ?? null)).toEqual(["/ 5", "/ 5", null]);
    expect(text).toContain("Jonah Ostroff · Lecture C");
    expect(text).toContain("No RateMyProfessor match");
    expect(text).toContain("Loading rating…");
    expect(text).toContain("No instructor listed for E.");
    expect(text).not.toContain("Open the course");
  });

  it("caps the instructor list", () => {
    const rows = Array.from({ length: 8 }, (_, i) => ({ name: `P ${i}`, display: `P ${i}`, sections: ["A"], rmp: null }));
    const el = render({ instructor: null, rawInstructor: null, rmp: null, lecturers: { status: "ok", data: { term: null, rows, unstaffedSections: [] } } });
    expect(el.querySelectorAll(".lecturer").length).toBe(6);
    expect(el.textContent).toContain("+2 more instructors");
  });

  it("says Instructor for one lecturer and Instructors otherwise", () => {
    const one = { name: "Chris Thachuk", display: "Chris Thachuk", sections: ["A"], rmp: null };
    const heading = (rows: (typeof one)[]) =>
      render({ instructor: null, rawInstructor: null, rmp: null, lecturers: { status: "ok", data: { term: "Winter 2027", rows, unstaffedSections: [] } } })
        .querySelector("section.full h3")!.textContent;
    expect(heading([one])).toBe("Instructor · Winter 2027");
    expect(heading([one, { ...one, name: "B", display: "B" }])).toBe("Instructors · Winter 2027");
    expect(heading([])).toBe("Instructors · Winter 2027");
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
    const a = [...el.querySelectorAll("a")].find((x) => x.textContent === "DawgPath");
    expect(a?.getAttribute("href")).toBe("https://dawgpath.uw.edu/course?id=CSE%20143&campus=seattle");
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
    expect(el.textContent).toContain("CSE Avg.");
    expect(el.textContent).toContain("Fewer students earned credit than predicted.");
    expect(el.querySelector<HTMLElement>(".coi-dot")?.style.left).toBe("40%");
    expect(el.querySelector<HTMLElement>(".coi-avg")?.style.left).toBe("49%");
  });

  it("puts the grade distribution above the COI on course pages only", () => {
    const distribution = Array.from({ length: 41 }, (_, i) => ({ grade: i / 10, count: i === 40 ? 240 : i === 37 ? 1 : 0 }));
    const state = {
      ...base,
      instructor: null,
      rawInstructor: null,
      gpa: {
        status: "ok" as const,
        data: {
          course: "CSE 421",
          title: null,
          averageGpa: 3.5,
          gradeCount: 1866,
          distribution,
          instructorAverageGpa: null,
          coi: { course: 0.2, departmentAverage: -0.1, department: "CSE" },
          url: "u",
        },
      },
    };
    const el = renderPanelBody(state, null, {}, { distribution: true });
    const cols = [...el.querySelectorAll(".columns > .col")].map((c) => [...c.querySelectorAll("h3")].map((x) => x.textContent));
    expect(cols).toEqual([["Average GPA"], ["Grade Distribution", "Course Outcome Index"]]);
    expect(el.querySelectorAll("svg .bar")).toHaveLength(2);
    expect(el.querySelector("svg .bar title")?.textContent).toBe("3.7: 1 student");
    expect(el.textContent).toContain("1,866 grades");
    expect(renderPanelBody(state, null).querySelector("svg")).toBeNull();
  });

  it("keeps the instructors under Average GPA in course cards, with or without a COI", () => {
    const data = { course: "CSE 331", title: null, averageGpa: 3.4, gradeCount: 10, instructorAverageGpa: null, url: "u" };
    const lecturers = { status: "ok" as const, data: { term: "Winter 2027", rows: [], unstaffedSections: [] } };
    for (const coi of [null, { course: -1, departmentAverage: -0.1, department: "CSE" }]) {
      const el = renderPanelBody({ ...base, instructor: null, rawInstructor: null, lecturers, gpa: { status: "ok", data: { ...data, coi } } }, null);
      const left = el.querySelector(".columns > .col");
      expect([...left!.querySelectorAll("h3")].map((x) => x.textContent)).toEqual(["Average GPA", "Instructors · Winter 2027"]);
    }
  });

  it("shows the Time Schedule notes under the Course Outcome Index", () => {
    const data = { course: "CSE 163", title: null, averageGpa: 3.4, gradeCount: 10, instructorAverageGpa: null, url: "u", coi: { course: -1.4, departmentAverage: -0.1, department: "CSE" } };
    const notes = [
      { text: "Offered jointly with CSE 414 B", sections: ["A"] },
      { text: "No Grads Period 1 (11/5/2026-11/22/2026)", sections: [] },
      { text: "No Grads Period 1 (A)", sections: ["A"] },
      { text: "Offered jointly with CSE 414 A", sections: ["B", "C"] },
      { text: "Data science only", sections: ["B", "C"] },
    ];
    const lecturers = { status: "ok" as const, data: { term: "Winter 2027", rows: [], unstaffedSections: [], notes } };
    const el = renderPanelBody({ ...base, instructor: null, rawInstructor: null, lecturers, gpa: { status: "ok", data } }, null);
    const middle = el.querySelectorAll(".columns > .col")[1]!;
    expect([...middle.querySelectorAll("h3")].map((x) => x.textContent)).toEqual(["Course Outcome Index", "Notes"]);
    // Notes for every lecture first; then one label per lecture group, however many notes it has.
    expect([...middle.querySelectorAll(".notes p")].map((x) => x.textContent)).toEqual([
      "No Grads Period 1 (11/5/2026-11/22/2026)",
      "Lecture A",
      "Offered jointly with CSE 414 B",
      "No Grads Period 1 (A)",
      "Lectures B, C",
      "Offered jointly with CSE 414 A",
      "Data science only",
    ]);
  });

  it("offers View more only when the notes together are cut off, and expands them", () => {
    const resizeCallbacks: (() => void)[] = [];
    vi.stubGlobal("ResizeObserver", class { constructor(cb: () => void) { resizeCallbacks.push(cb); } observe() {} disconnect() {} });
    let scrollHeight = 60;
    vi.spyOn(HTMLElement.prototype, "scrollHeight", "get").mockImplementation(() => scrollHeight);
    vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(42);
    try {
      const notes = Array.from({ length: 6 }, (_, i) => ({ text: `Note ${i + 1}`, sections: [] }));
      const lecturers = { status: "ok" as const, data: { term: "Winter 2027", rows: [], unstaffedSections: [], notes } };
      const onNotesToggle = vi.fn();
      const el = renderPanelBody({ ...base, instructor: null, rawInstructor: null, lecturers }, null, {}, { onNotesToggle });
      const more = el.querySelector<HTMLButtonElement>("button.more")!;
      expect(more.hidden).toBe(true);
      resizeCallbacks.forEach((cb) => cb());
      expect(more.hidden).toBe(false);
      expect(more.textContent).toBe("View more");
      expect(el.querySelector(".notes")!.classList.contains("collapsed")).toBe(true);
      expect(el.querySelector(".notes")!.classList.contains("cut")).toBe(true);

      more.click();
      expect(more.textContent).toBe("View less");
      expect(el.querySelector(".notes")!.classList.contains("collapsed")).toBe(false);
      expect(onNotesToggle).toHaveBeenLastCalledWith(true);
      more.click();
      expect(onNotesToggle).toHaveBeenLastCalledWith(false);

      scrollHeight = 42;
      resizeCallbacks.forEach((cb) => cb());
      expect(more.hidden).toBe(true);
    } finally {
      vi.restoreAllMocks();
      vi.unstubAllGlobals();
    }
  });

  it("keeps the notes expanded across redraws when asked to", () => {
    const notes = [{ text: "Long note", sections: [] }];
    const lecturers = { status: "ok" as const, data: { term: "Winter 2027", rows: [], unstaffedSections: [], notes } };
    const el = renderPanelBody({ ...base, instructor: null, rawInstructor: null, lecturers }, null, {}, { notesExpanded: true });
    expect(el.querySelector(".notes")!.classList.contains("collapsed")).toBe(false);
    expect(el.querySelector<HTMLButtonElement>("button.more")!.textContent).toBe("View less");
  });

  it("leaves out Notes when the lectures have none", () => {
    const lecturers = { status: "ok" as const, data: { term: "Winter 2027", rows: [], unstaffedSections: [], notes: [] } };
    expect(renderPanelBody({ ...base, instructor: null, rawInstructor: null, lecturers }, null).textContent).not.toContain("Notes");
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

  it("lists prerequisites and what the course is a prerequisite for, linking to MyPlan", () => {
    const prereqFor = Array.from({ length: 8 }, (_, i) => ({ course: `CSE ${450 + i}`, title: null }));
    const el = render({
      gpa: {
        status: "ok",
        data: {
          course: "CSE 344",
          title: null,
          averageGpa: 3.4,
          gradeCount: 10,
          instructorAverageGpa: null,
          coi: null,
          url: "https://dawgpath.uw.edu/",
          prereqs: [{ course: "CSE 311", title: "Foundations of Computing I" }],
          prereqFor,
        },
      },
    });
    const text = el.textContent ?? "";
    expect(text).toContain("CSE 311 Foundations of Computing I");
    expect(text).toContain("+2 more on DawgPath");
    const link = [...el.querySelectorAll("a")].find((a) => a.textContent === "CSE 311")!;
    expect(link.href).toBe(`${location.origin}${location.pathname}#/courses/CSE%20311`);
    expect([...el.querySelectorAll("a")].find((a) => a.textContent === "+2 more on DawgPath")!.href).toBe(
      "https://dawgpath.uw.edu/course?id=CSE%20344&campus=seattle",
    );
    // Only the prerequisite lists sit in the right-hand column.
    expect([...el.querySelectorAll(".side h3")].map((h) => h.textContent)).toEqual(["Prerequisites", "Prerequisite For"]);
    expect(el.querySelector(".main")!.textContent).not.toContain("Prerequisite");
  });

  it("has no right-hand column without prerequisite data", () => {
    expect(render().querySelector(".side")).toBeNull();
  });

  it("says when nothing is listed", () => {
    const data = { course: "CSE 344", title: null, averageGpa: 3.4, gradeCount: 10, instructorAverageGpa: null, coi: null, url: "u", prereqs: [], prereqFor: [] };
    const text = render({ gpa: { status: "ok", data } }).textContent ?? "";
    expect(text).toContain("None listed.");
    expect(text).toContain("No courses list it.");
  });

  it("calls onClose from the close button", () => {
    const onClose = vi.fn();
    renderPanelBody(base, onClose).querySelector("button")!.click();
    expect(onClose).toHaveBeenCalled();
  });

  it("leaves out the close button without onClose", () => {
    expect(renderPanelBody(base, null).querySelector(".close")).toBeNull();
  });
});

describe("formatCoi", () => {
  it("signs values and avoids negative zero", () => {
    expect(formatCoi(1.25)).toBe("+1.3");
    expect(formatCoi(-1.2)).toBe("\u22121.2");
    expect(formatCoi(-0.01)).toBe("0.0");
  });
});
