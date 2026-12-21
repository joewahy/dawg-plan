export type SourceResult<T> =
  | { status: "ok"; data: T }
  | { status: "no-match" }
  | { status: "unavailable"; reason: string }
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

export interface GpaInfo {
  course: string;
  title: string | null;
  averageGpa: number;
  gradeCount: number;
  instructorAverageGpa: number | null;
  url: string;
}

export type Request =
  | { type: "rmp"; instructor: string }
  | { type: "gpa"; course: string };

export interface ResponseFor {
  rmp: SourceResult<RmpRating>;
  gpa: SourceResult<GpaInfo>;
}

export function sendRequest<R extends Request>(req: R): Promise<ResponseFor[R["type"]]> {
  return chrome.runtime.sendMessage(req);
}
