import { describe, expect, it, vi } from "vitest";
import fixture from "./fixtures/rmp-search-stuart-reges.json";
import { lookupRmp, toRating, type RmpTeacherNode } from "../src/background/rmp";
import { parseInstructorName } from "../src/shared/names";

function fakeFetch(body: unknown, status = 200) {
  return vi.fn(async () => new Response(JSON.stringify(body), { status })) as unknown as typeof fetch;
}

describe("lookupRmp", () => {
  it("picks the right professor from real search results", async () => {
    const result = await lookupRmp(parseInstructorName("REGES,STUART")!, fakeFetch(fixture));
    expect(result.status).toBe("ok");
    if (result.status !== "ok") return;
    expect(result.data.lastName).toBe("Reges");
    expect(result.data.department).toBe("Computer Science");
    expect(result.data.url).toBe("https://www.ratemyprofessors.com/professor/498702");
  });

  it("returns no-match when nobody in the results fits", async () => {
    const result = await lookupRmp(parseInstructorName("REGES,ALICE")!, fakeFetch(fixture));
    expect(result).toEqual({ status: "no-match" });
  });

  it("sends the UW Seattle school id and search text", async () => {
    const f = fakeFetch(fixture);
    await lookupRmp(parseInstructorName("REGES,STUART")!, f);
    const body = JSON.parse((vi.mocked(f).mock.calls[0]![1] as RequestInit).body as string);
    expect(body.variables.q).toEqual({ text: "Stuart Reges", schoolID: "U2Nob29sLTE1MzA=" });
  });

  it("throws on HTTP errors so the result is not cached", async () => {
    await expect(lookupRmp(parseInstructorName("REGES,STUART")!, fakeFetch({}, 403))).rejects.toThrow("403");
  });

  it("throws on GraphQL errors", async () => {
    const f = fakeFetch({ errors: [{ message: "bad query" }] });
    await expect(lookupRmp(parseInstructorName("REGES,STUART")!, f)).rejects.toThrow("bad query");
  });
});

describe("toRating", () => {
  it("maps a missing would-take-again value to null", () => {
    const node = { ...fixture.data.newSearch.teachers.edges[0]!.node, wouldTakeAgainPercent: -1 } as RmpTeacherNode;
    expect(toRating(node).wouldTakeAgainPercent).toBeNull();
  });
});
