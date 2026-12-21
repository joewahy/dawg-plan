import { describe, expect, it, vi } from "vitest";
import fixture from "./fixtures/dawgpath-cse331.json";
import { averageGpa, lookupGpa, parseCoi } from "../src/background/gpa";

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

describe("lookupGpa", () => {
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
