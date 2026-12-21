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

export interface GpaInfo {
  course: string;
  title: string | null;
  averageGpa: number;
  gradeCount: number;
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
}

export type Request =
  | { type: "rmp"; instructor: string }
  | { type: "gpa"; course: string }
  | { type: "sections"; course: string }
  | { type: "dawgpath-signin"; course: string };

export interface ResponseFor {
  rmp: SourceResult<RmpRating>;
  gpa: SourceResult<GpaInfo>;
  sections: SourceResult<CourseSections>;
  "dawgpath-signin": SourceResult<GpaInfo>;
}

/**
 * False once the extension was reloaded or removed under this content script.
 * Chrome leaves the old script running on open tabs, but every chrome.* call
 * then throws "Extension context invalidated".
 */
export const extensionAlive = () => !!globalThis.chrome?.runtime?.id;

export function sendRequest<R extends Request>(req: R): Promise<ResponseFor[R["type"]]> {
  return chrome.runtime.sendMessage(req);
}
