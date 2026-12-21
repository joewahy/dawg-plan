import { describe, expect, it } from "vitest";
import { fold, parseInstructorName, pickBestMatch, type NameCandidate } from "../src/shared/names";

describe("parseInstructorName", () => {
  it("parses LAST,FIRST M", () => {
    expect(parseInstructorName("REGES,STUART M")).toEqual({
      first: "Stuart",
      middle: "M",
      last: "Reges",
      display: "Stuart Reges",
      key: "stuart reges",
    });
  });

  it("parses Last, First with extra whitespace", () => {
    expect(parseInstructorName("  Reges ,   Stuart ")?.display).toBe("Stuart Reges");
  });

  it("parses First Middle Last", () => {
    const n = parseInstructorName("Stuart M. Reges");
    expect(n?.first).toBe("Stuart");
    expect(n?.middle).toBe("M.");
    expect(n?.last).toBe("Reges");
  });

  it("keeps mixed-case names as written", () => {
    expect(parseInstructorName("McDonald, Ann")?.last).toBe("McDonald");
  });

  it("title-cases hyphenated and apostrophe names", () => {
    expect(parseInstructorName("GARCIA-LOPEZ,MARIA")?.last).toBe("Garcia-Lopez");
    expect(parseInstructorName("O'BRIEN,PAT")?.last).toBe("O'Brien");
  });

  it("drops suffixes", () => {
    expect(parseInstructorName("SMITH JR,JOHN")?.key).toBe("john smith");
    expect(parseInstructorName("John Smith Jr.")?.key).toBe("john smith");
  });

  it("folds diacritics in the key", () => {
    expect(parseInstructorName("Núñez, José")?.key).toBe("jose nunez");
  });

  it("returns null for placeholders and single tokens", () => {
    expect(parseInstructorName("Staff")).toBeNull();
    expect(parseInstructorName("TBA")).toBeNull();
    expect(parseInstructorName("")).toBeNull();
    expect(parseInstructorName("Reges")).toBeNull();
  });
});

describe("fold", () => {
  it("removes case, accents and punctuation", () => {
    expect(fold("O'Brien-Núñez")).toBe("obriennunez");
  });
});

describe("pickBestMatch", () => {
  const c = (firstName: string, lastName: string, numRatings = 10): NameCandidate => ({
    firstName,
    lastName,
    numRatings,
  });
  const pick = (raw: string, cands: NameCandidate[]) => pickBestMatch(parseInstructorName(raw)!, cands);

  it("picks the exact match out of fuzzy search results", () => {
    const reges = c("Stuart", "Reges", 263);
    expect(pick("REGES,STUART", [c("Stuart", "Lingo"), reges, c("Stuart", "Adler")])).toBe(reges);
  });

  it("prefers the duplicate profile with more ratings", () => {
    const big = c("Ann", "Lee", 80);
    expect(pick("LEE,ANN", [c("Ann", "Lee", 3), big])).toBe(big);
  });

  it("accepts a unique nickname prefix", () => {
    const dan = c("Dan", "Grossman");
    expect(pick("GROSSMAN,DANIEL", [dan])).toBe(dan);
  });

  it("accepts a unique initial", () => {
    const s = c("Stuart", "Reges");
    expect(pick("REGES,S", [s, c("Stuart", "Lingo")])).toBe(s);
  });

  it("rejects ambiguous partial matches", () => {
    expect(pick("LEE,J", [c("Jane", "Lee"), c("John", "Lee")])).toBeNull();
  });

  it("matches one half of a hyphenated surname when unique", () => {
    const m = c("Maria", "Garcia");
    expect(pick("GARCIA-LOPEZ,MARIA", [m])).toBe(m);
  });

  it("returns null when the last name differs", () => {
    expect(pick("REGES,STUART", [c("Stuart", "Lingo"), c("Stuart", "Adler")])).toBeNull();
  });

  it("returns null when the first name differs", () => {
    expect(pick("LEE,ANN", [c("Bob", "Lee")])).toBeNull();
  });
});
