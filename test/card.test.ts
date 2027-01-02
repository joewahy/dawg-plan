import { afterEach, describe, expect, it, vi } from "vitest";
import { isCourseRow, loadCard, needsSignIn, showSections } from "../src/content/card";
import { renderPanelBody, type PanelState } from "../src/content/panel";
import { ALL_SECTIONS } from "../src/shared/settings";
import type { Request } from "../src/shared/messages";
import { flush, stubChrome } from "./chrome-stub";

const rating = (lastName: string) => ({
  status: "ok",
  data: { firstName: "X", lastName, department: "Math", avgRating: 4, avgDifficulty: 3, wouldTakeAgainPercent: 80, numRatings: 10, url: "u" },
});
const gpaOk = { status: "ok", data: { course: "MATH 124", title: null, averageGpa: 3.1, gradeCount: 10, instructorAverageGpa: null, coi: null, url: "u" } };

function respond(msg: Request) {
  if (msg.type === "gpa") return gpaOk;
  if (msg.type === "sections")
    return { status: "ok", data: { term: "Winter 2027", instructors: [{ name: "Charles Anthony Camacho", sections: ["A", "B"] }, { name: "Jonah K Ostroff", sections: ["C"] }], unstaffedSections: [] } };
  if (msg.type === "rmp") return rating(msg.instructor.split(" ").at(-1)!);
  return { status: "error", message: "unexpected" };
}

const row = document.createElement("tr");

afterEach(() => vi.unstubAllGlobals());

describe("loadCard", () => {
  it("loads GPA, lecturers and each lecturer's rating for a search-results row", async () => {
    stubChrome(respond);
    const updates: PanelState[] = [];
    const card = loadCard({ course: "MATH 124", instructor: null, row }, (s) => updates.push(s));
    expect(card.state.lecturers).toEqual({ status: "loading" });
    await flush();
    await flush();
    const lecturers = card.state.lecturers;
    expect(card.state.gpa?.status).toBe("ok");
    expect(lecturers?.status).toBe("ok");
    if (lecturers?.status !== "ok") return;
    expect(lecturers.data.rows.map((r) => [r.display, r.rmp?.status])).toEqual([
      ["Charles Camacho", "ok"],
      ["Jonah Ostroff", "ok"],
    ]);
    expect(updates.length).toBeGreaterThan(2);
  });

  it("loads the instructor's rating for a section row, without lecturers", async () => {
    const { sendMessage } = stubChrome(respond);
    const card = loadCard({ course: "MATH 124", section: "A", instructor: "Charles Anthony Camacho", row }, () => {});
    await flush();
    expect(card.state.rmp?.status).toBe("ok");
    expect(card.state.lecturers).toBeNull();
    expect(sendMessage.mock.calls.map(([m]) => m.type).sort()).toEqual(["gpa", "rmp"]);
  });

  it("stops updating after cancel", async () => {
    stubChrome(respond);
    const onUpdate = vi.fn();
    loadCard({ course: "MATH 124", instructor: null, row }, onUpdate).cancel();
    await flush();
    expect(onUpdate).not.toHaveBeenCalled();
  });

  const signInNeeded = { status: "unavailable", reason: "Sign in", signIn: true };

  it("signs in and reports success", async () => {
    stubChrome((msg) => (msg.type === "dawgpath-signin" && !msg.auto ? gpaOk : signInNeeded));
    const card = loadCard({ course: "MATH 124", section: "A", instructor: null, row }, () => {});
    await flush();
    await flush();
    expect(needsSignIn(card.state)).toBe(true);
    expect(await card.signIn()).toBe(true);
    expect(card.state.gpa?.status).toBe("ok");
  });

  it("signs in on its own the first time DawgPath asks, once per card", async () => {
    const { sendMessage } = stubChrome((msg) => (msg.type === "dawgpath-signin" ? gpaOk : signInNeeded));
    const card = loadCard({ course: "MATH 124", section: "A", instructor: null, row }, () => {});
    await flush();
    await flush();
    expect(sendMessage).toHaveBeenCalledWith({ type: "dawgpath-signin", course: "MATH 124", auto: true });
    expect(card.state.gpa?.status).toBe("ok");
  });

  it("falls back to the Sign in button when the automatic attempt is abandoned", async () => {
    const { sendMessage } = stubChrome(() => signInNeeded);
    const card = loadCard({ course: "MATH 124", section: "A", instructor: null, row }, () => {});
    await flush();
    await flush();
    card.refreshGpa();
    await flush();
    await flush();
    expect(needsSignIn(card.state)).toBe(true);
    expect(sendMessage.mock.calls.filter(([m]) => m.type === "dawgpath-signin")).toHaveLength(1);
  });

  it("tells search-results rows from section rows", () => {
    expect(isCourseRow({ course: "MATH 124", instructor: null, row })).toBe(true);
    expect(isCourseRow({ course: "MATH 124", section: "AA", instructor: null, row })).toBe(false);
    expect(isCourseRow({ course: null, instructor: "A B", row })).toBe(false);
  });
});

describe("card sections", () => {
  afterEach(() => showSections(ALL_SECTIONS));

  const load = async (off: Partial<typeof ALL_SECTIONS>) => {
    const { sendMessage } = stubChrome(respond);
    showSections({ ...ALL_SECTIONS, ...off });
    const card = loadCard({ course: "MATH 124", instructor: null, row }, () => {});
    await flush();
    await flush();
    const headings = [...renderPanelBody(card.state, null).querySelectorAll("h3")].map((h) => h.textContent);
    return { asked: new Set(sendMessage.mock.calls.map(([msg]) => msg.type)), headings };
  };

  it("skips lookups for parts that are switched off", async () => {
    expect((await load({ gpa: false, prereqs: false })).asked).toEqual(new Set(["sections", "rmp"]));
    expect((await load({ instructors: false, notes: false })).asked).toEqual(new Set(["gpa"]));
    expect((await load({ instructors: false })).asked).toEqual(new Set(["gpa", "sections"]));
  });

  it("shows only the parts left on", async () => {
    expect((await load({ gpa: false, prereqs: false, notes: false })).headings).toEqual(["Instructors · Winter 2027"]);
    expect((await load({ instructors: false, notes: false, prereqs: false })).headings).toEqual(["Average GPA"]);
  });
});
