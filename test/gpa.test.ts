import { describe, expect, it, vi } from "vitest";
import fixture from "./fixtures/dawgpath-cse331.json";
import { averageGpa, gradeDistribution, lookupGpa, parseCoi, parsePrereqs, type PrereqGraph } from "../src/background/gpa";

// Shape of DawgPath's prereq_graph, after uw-it-aca/pathways' test data: CSE 344
// requires CSE 311 (two prerequisite groups) and is required by CSE 444.
const graph: PrereqGraph = {
  x: {
    nodes: {
      department_abbrev: { "0": "CSE", "1": "CSE", "2": "CSE" },
      course_number: { "0": 311, "1": 344, "2": 444 },
      course_title: { "0": "Foundations of Computing I", "1": "Introduction to Data Management", "2": "Database Systems Internals" },
    },
    edges: {
      from: { "10": "CSE 311", "11": "CSE 311", "12": "CSE 344" },
      to: { "10": "CSE 344", "11": "CSE 344", "12": "CSE 444" },
    },
  },
};

function jsonFetch(body: unknown, status = 200) {
  return vi.fn(
    async () => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } }),
  ) as unknown as typeof fetch;
}

const responseFetch = (res: Partial<Response>) =>
  vi.fn(async () => ({ ok: false, status: 0, type: "basic", headers: new Headers(), ...res })) as unknown as typeof fetch;

describe("averageGpa", () => {
  it("averages the DawgPath distribution (grades are stored times ten)", () => {
    const stats = averageGpa(fixture.gpa_distro);
    expect(stats?.count).toBe(3422);
    expect(stats?.average).toBeCloseTo(3.4224, 4);
  });

  it("returns null for an empty distribution", () => {
    expect(averageGpa([{ count: 0, gpa: "40" }])).toBeNull();
  });

  it("skips malformed buckets", () => {
    expect(averageGpa([{ count: 2, gpa: "x" }, { count: 1, gpa: "30" }])).toEqual({ average: 3, count: 1 });
  });
});

describe("gradeDistribution", () => {
  it("fills all 41 grades from 0.0 to 4.0, zeros included", () => {
    const d = gradeDistribution([{ count: 5, gpa: "0" }, { count: 7, gpa: "37" }, { count: 2, gpa: "40" }]);
    expect(d).toHaveLength(41);
    expect(d[0]).toEqual({ grade: 0, count: 5 });
    expect(d[37]).toEqual({ grade: 3.7, count: 7 });
    expect(d[40]).toEqual({ grade: 4, count: 2 });
    expect(d[20]!.count).toBe(0);
  });

  it("skips malformed and out-of-range buckets", () => {
    const d = gradeDistribution([{ count: 3, gpa: "x" }, { count: 3, gpa: "41" }, { count: -1, gpa: "30" }]);
    expect(d.reduce((n, b) => n + b.count, 0)).toBe(0);
  });

  it("matches the average's grade count on a real response", () => {
    const d = gradeDistribution(fixture.gpa_distro);
    expect(d.reduce((n, b) => n + b.count, 0)).toBe(averageGpa(fixture.gpa_distro)!.count);
  });
});

describe("parseCoi", () => {
  it("returns null when the course has no COI", () => {
    expect(parseCoi({ coi_data: null })).toBeNull();
    expect(parseCoi({ coi_data: { course_coi: null, curric_coi: 0.3 } })).toBeNull();
  });

  it("keeps the course COI when the department average is missing", () => {
    expect(parseCoi({ department_abbrev: "MATH", coi_data: { course_coi: -1.2 } })).toEqual({
      course: -1.2,
      departmentAverage: null,
      department: "MATH",
    });
  });
});

describe("parsePrereqs", () => {
  it("lists the course's prerequisites and the courses that require it, with titles", () => {
    expect(parsePrereqs(graph, "CSE 344")).toEqual({
      prereqs: [{ course: "CSE 311", title: "Foundations of Computing I" }],
      prereqFor: [{ course: "CSE 444", title: "Database Systems Internals" }],
    });
  });

  it("is empty without a graph", () => {
    expect(parsePrereqs(null, "CSE 344")).toEqual({ prereqs: [], prereqFor: [] });
    expect(parsePrereqs({ x: { nodes: null, edges: null } }, "CSE 344")).toEqual({ prereqs: [], prereqFor: [] });
  });

  it("sorts by course and keeps courses with no title", () => {
    const g: PrereqGraph = { x: { edges: { from: { "1": "MATH 126", "2": "MATH 125" }, to: { "1": "CSE 344", "2": "CSE 344" } } } };
    expect(parsePrereqs(g, "CSE 344").prereqs).toEqual([
      { course: "MATH 125", title: null },
      { course: "MATH 126", title: null },
    ]);
  });
});

describe("lookupGpa", () => {
  it("includes the prerequisite map", async () => {
    const result = await lookupGpa("CSE 344", jsonFetch({ ...fixture, course_id: "CSE 344", prereq_graph: graph }));
    expect(result).toMatchObject({ status: "ok", data: { prereqs: [{ course: "CSE 311" }], prereqFor: [{ course: "CSE 444" }] } });
  });

  it("returns the course average from a real response", async () => {
    const result = await lookupGpa("CSE 331", jsonFetch(fixture));
    expect(result).toMatchObject({
      status: "ok",
      data: {
        course: "CSE 331",
        title: "Software Design and Implementation",
        gradeCount: 3422,
        instructorAverageGpa: null,
        coi: { course: -1, departmentAverage: -0.1, department: "CSE" },
      },
    });
  });

  it("includes the grade distribution", async () => {
    const result = await lookupGpa("CSE 331", jsonFetch(fixture));
    expect(result.status === "ok" && result.data.distribution).toHaveLength(41);
  });

  it("requests the encoded course with cookies and no redirect following", async () => {
    const f = jsonFetch(fixture);
    await lookupGpa("A A 210", f);
    const [url, init] = vi.mocked(f).mock.calls[0]!;
    expect(url).toBe("https://dawgpath.uw.edu/api/v1/courses/details/A%20A%20210");
    expect(init).toMatchObject({ credentials: "include", redirect: "manual" });
  });

  it.each([
    ["a redirect to sign-in", { type: "opaqueredirect" as ResponseType }],
    ["401", { status: 401 }],
    ["403", { status: 403 }],
    ["an HTML page", { ok: true, status: 200, headers: new Headers({ "Content-Type": "text/html" }) }],
  ])("asks to sign in on %s", async (_, res) => {
    expect(await lookupGpa("CSE 331", responseFetch(res))).toMatchObject({ status: "unavailable", signIn: true });
  });

  it("returns no-match on 404", async () => {
    expect(await lookupGpa("CSE 999", responseFetch({ status: 404 }))).toEqual({ status: "no-match" });
  });

  it("returns no-match when there is no distribution", async () => {
    expect(await lookupGpa("CSE 999", jsonFetch({ course_id: "CSE 999", gpa_distro: [] }))).toEqual({ status: "no-match" });
    expect(await lookupGpa("CSE 999", jsonFetch(null))).toEqual({ status: "no-match" });
  });

  it("throws on server errors so the result is not cached", async () => {
    await expect(lookupGpa("CSE 331", responseFetch({ status: 500 }))).rejects.toThrow("500");
  });
});
