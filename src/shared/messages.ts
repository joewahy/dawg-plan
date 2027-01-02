export type SourceResult<T> =
  | { status: "ok"; data: T }
  | { status: "no-match" }
  | { status: "unavailable"; reason: string; signIn?: boolean }
  | { status: "error"; message: string };

export interface RmpRating {
  firstName: string;
  lastName: string;
  department: string;
  avgRating: number;
  avgDifficulty: number;
  wouldTakeAgainPercent: number | null;
  numRatings: number;
  url: string;
}

/** DawgPath's Course Outcome Index, on a -5..5 scale. Negative: fewer students earned credit than predicted. */
export interface CoiInfo {
  course: number;
  /** Average across the department's courses (DawgPath's curric_coi). */
  departmentAverage: number | null;
  department: string | null;
}

export interface CourseRef {
  course: string;
  title: string | null;
}

/** One bar of DawgPath's course grade distribution: students who earned this grade (0.0 to 4.0 in steps of 0.1). */
export interface GradeBucket {
  grade: number;
  count: number;
}

export interface GpaInfo {
  course: string;
  title: string | null;
  averageGpa: number;
  gradeCount: number;
  /** All 41 grades from 0.0 to 4.0, zeros included; pass/fail grades are not in DawgPath's data. */
  distribution?: GradeBucket[];
  instructorAverageGpa: number | null;
  coi: CoiInfo | null;
  url: string;
  /** From DawgPath's prerequisite map: courses this one requires. */
  prereqs?: CourseRef[];
  /** Courses that list this one as a prerequisite. */
  prereqFor?: CourseRef[];
}

/** Lecture instructors for a course's first offered term, from MyPlan. */
export interface CourseSections {
  term: string | null;
  instructors: { name: string; sections: string[] }[];
  /** Lecture sections with no instructor listed. */
  unstaffedSections: string[];
  /** The Time Schedule's notes for the lectures (e.g. "No Grads Period 1 (11/5/2026-11/22/2026)"). */
  notes: SectionNote[];
}

export interface SectionNote {
  text: string;
  /** The lecture sections it applies to; empty when it applies to all of them. */
  sections: string[];
}

export type Request =
  | { type: "rmp"; instructor: string }
  | { type: "gpa"; course: string }
  | { type: "sections"; course: string }
  /** For the popup: whether DawgPath answers this browser session. */
  | { type: "dawgpath-status" }
  /** auto: started by the page without a click; backs off for a while if the student abandons it. */
  | { type: "dawgpath-signin"; course: string; auto?: boolean };

export interface ResponseFor {
  rmp: SourceResult<RmpRating>;
  gpa: SourceResult<GpaInfo>;
  sections: SourceResult<CourseSections>;
  "dawgpath-status": SourceResult<null>;
  "dawgpath-signin": SourceResult<GpaInfo>;
}

/** chrome.storage.local key, rewritten after a sign-in from the popup so MyPlan tabs reload their cards. */
export const SIGNED_IN_KEY = "signin:done-at";

/**
 * False once the extension was reloaded or removed under this content script.
 * Chrome leaves the old script running on open tabs, but every chrome.* call
 * then throws "Extension context invalidated".
 */
export const extensionAlive = () => !!globalThis.chrome?.runtime?.id;

export function sendRequest<R extends Request>(req: R): Promise<ResponseFor[R["type"]]> {
  return chrome.runtime.sendMessage(req);
}
