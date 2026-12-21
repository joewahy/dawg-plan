import { describe, expect, it, vi } from "vitest";
import fixture from "./fixtures/myplan-api-math124.json";
import { lookupSections, parseSections } from "../src/background/sections";

function jsonFetch(body: unknown, status = 200) {
  return vi.fn(
    async () => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } }),
  ) as unknown as typeof fetch;
}

const responseFetch = (res: Partial<Response>) =>
  vi.fn(async () => ({ ok: false, status: 0, type: "basic", headers: new Headers(), ...res })) as unknown as typeof fetch;

describe("parseSections", () => {
  it("groups MATH 124's lectures by instructor and skips quiz sections", () => {
    expect(parseSections(fixture)).toEqual({
      term: "Winter 2027",
      instructors: [
        { name: "Charles Anthony Camacho", sections: ["A", "B"] },
        { name: "Jonah K Ostroff", sections: ["C", "D"] },
      ],
      unstaffedSections: [],
    });
  });

  it("falls back to the instructor field and lists lectures without one", () => {
    const details = {
      courseOfferingInstitutionList: [
        {
          name: "Seattle",
          courseOfferingTermList: [
            {
              term: "Spring 2027",
              activityOfferingItemList: [
                { code: "A", primary: true, instructor: "Ann Lee", allInstructors: [] },
                { code: "B", primary: true, instructor: null, allInstructors: [] },
                { code: "C", primary: true, allInstructors: [{ name: "Ann Lee" }, { name: "Bo Kim" }] },
              ],
            },
          ],
        },
      ],
    };
    expect(parseSections(details)).toEqual({
      term: "Spring 2027",
      instructors: [
        { name: "Ann Lee", sections: ["A", "C"] },
        { name: "Bo Kim", sections: ["C"] },
      ],
      unstaffedSections: ["B"],
    });
  });

  it("returns null when nothing is offered", () => {
    expect(parseSections({ courseOfferingInstitutionList: [] })).toBeNull();
    expect(parseSections(null)).toBeNull();
  });
});

describe("lookupSections", () => {
  it("requests the course with cookies and returns its lectures", async () => {
    const f = jsonFetch(fixture);
    const result = await lookupSections("MATH 124", f);
    expect(result.status).toBe("ok");
    const [url, init] = vi.mocked(f).mock.calls[0]!;
    expect(url).toBe("https://course-app-api.planning.sis.uw.edu/api/courses/MATH%20124/details");
    expect(init).toMatchObject({ credentials: "include", redirect: "manual" });
  });

  it("asks to sign in again on 401", async () => {
    expect(await lookupSections("MATH 124", responseFetch({ status: 401 }))).toMatchObject({ status: "unavailable" });
  });

  it("returns no-match on 404 and throws on server errors", async () => {
    expect(await lookupSections("XYZ 999", responseFetch({ status: 404 }))).toEqual({ status: "no-match" });
    await expect(lookupSections("MATH 124", responseFetch({ status: 500 }))).rejects.toThrow("500");
  });
});
