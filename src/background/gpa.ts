import type { CoiInfo, CourseRef, GpaInfo, GradeBucket, SourceResult } from "../shared/messages";

const API = "https://dawgpath.uw.edu/api/v1/courses/details/";
export const DAWGPATH_HOME = "https://dawgpath.uw.edu/";
const SIGN_IN: SourceResult<GpaInfo> = { status: "unavailable", reason: "Sign in to DawgPath to see GPA.", signIn: true };

interface DawgPathDetails {
  course_id?: string;
  course_title?: string;
  department_abbrev?: string;
  coi_data?: { course_coi?: number | null; curric_coi?: number | null } | null;
  /** gpa is the grade times ten as a string ("0".."40"). */
  gpa_distro?: { count: number; gpa: string }[] | null;
  prereq_graph?: PrereqGraph | null;
}

/**
 * DawgPath's prerequisite map, columns of a pandas frame keyed by row: each
 * edge runs from a prerequisite to the course that requires it, and nodes give
 * the courses' titles. Shape from uw-it-aca/pathways (prereq-course-list.vue).
 */
export interface PrereqGraph {
  x?: {
    nodes?: {
      department_abbrev?: Record<string, string> | null;
      course_number?: Record<string, number> | null;
      course_title?: Record<string, string> | null;
    } | null;
    edges?: { from?: Record<string, string> | null; to?: Record<string, string> | null } | null;
  } | null;
}

const clean = (s: string) => s.replace(/\s+/g, " ").trim();
const byCourse = (a: CourseRef, b: CourseRef) => a.course.localeCompare(b.course, "en", { numeric: true });

/** Like DawgPath's list view: edges into the course are its prerequisites, edges out of it what it is a prerequisite for. */
export function parsePrereqs(graph: PrereqGraph | null | undefined, course: string): { prereqs: CourseRef[]; prereqFor: CourseRef[] } {
  const nodes = graph?.x?.nodes;
  const titles = new Map<string, string>();
  for (const [key, dept] of Object.entries(nodes?.department_abbrev ?? {})) {
    const number = nodes?.course_number?.[key];
    const title = nodes?.course_title?.[key];
    if (number != null && title) titles.set(clean(`${dept} ${number}`), title);
  }
  const self = clean(course);
  const list = (ids: Record<string, string> | null | undefined): CourseRef[] =>
    [...new Set(Object.values(ids ?? {}).filter((id) => typeof id === "string").map(clean))]
      .filter((id) => id && id !== self)
      .map((id) => ({ course: id, title: titles.get(id) ?? null }))
      .sort(byCourse);
  const edges = graph?.x?.edges;
  return { prereqs: list(edges?.from), prereqFor: list(edges?.to) };
}

export function averageGpa(distro: { count: number; gpa: string }[]): { average: number; count: number } | null {
  let count = 0;
  let points = 0;
  for (const bucket of distro) {
    const grade = Number(bucket.gpa) / 10;
    if (!Number.isFinite(grade) || !(bucket.count > 0)) continue;
    count += bucket.count;
    points += bucket.count * grade;
  }
  return count ? { average: points / count, count } : null;
}

/** Counts per grade from 0.0 to 4.0 in steps of 0.1 (41 buckets), zeros for grades with no students. */
export function gradeDistribution(distro: { count: number; gpa: string }[]): GradeBucket[] {
  const buckets = Array.from({ length: 41 }, (_, i) => ({ grade: i / 10, count: 0 }));
  for (const bucket of distro) {
    const tenths = Math.round(Number(bucket.gpa));
    if (!Number.isFinite(tenths) || tenths < 0 || tenths > 40 || !(bucket.count > 0)) continue;
    buckets[tenths]!.count += bucket.count;
  }
  return buckets;
}

const finite = (n: unknown): number | null => (typeof n === "number" && Number.isFinite(n) ? n : null);

export function parseCoi(details: DawgPathDetails): CoiInfo | null {
  const course = finite(details.coi_data?.course_coi);
  if (course == null) return null;
  return {
    course,
    departmentAverage: finite(details.coi_data?.curric_coi),
    department: details.department_abbrev ?? null,
  };
}

export async function lookupGpa(course: string, fetchFn: typeof fetch): Promise<SourceResult<GpaInfo>> {
  // Not following redirects: a logged-out session redirects to UW sign-in.
  const res = await fetchFn(API + encodeURIComponent(course), {
    credentials: "include",
    redirect: "manual",
    headers: { Accept: "application/json" },
  });
  if (res.type === "opaqueredirect" || res.status === 401 || res.status === 403) return SIGN_IN;
  if (res.status === 404) return { status: "no-match" };
  if (!res.ok) throw new Error(`DawgPath returned ${res.status}`);
  if (!(res.headers.get("content-type") ?? "").includes("json")) return SIGN_IN;

  const details = (await res.json()) as DawgPathDetails | null;
  const stats = details?.gpa_distro ? averageGpa(details.gpa_distro) : null;
  if (!stats) return { status: "no-match" };

  return {
    status: "ok",
    data: {
      course: details?.course_id ?? course,
      title: details?.course_title ?? null,
      averageGpa: stats.average,
      gradeCount: stats.count,
      distribution: gradeDistribution(details?.gpa_distro ?? []),
      instructorAverageGpa: null,
      coi: details ? parseCoi(details) : null,
      url: DAWGPATH_HOME,
      ...parsePrereqs(details?.prereq_graph, details?.course_id ?? course),
    },
  };
}
