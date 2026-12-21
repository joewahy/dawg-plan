import type { CourseSections, SectionNote, SourceResult } from "../shared/messages";

// MyPlan's own course API, called with the student's MyPlan session cookies.
const API = "https://course-app-api.planning.sis.uw.edu/api/courses/";

interface ActivityOffering {
  code?: string;
  primary?: boolean;
  activityOfferingType?: string;
  instructor?: string | null;
  allInstructors?: { name?: string | null }[] | null;
  timeScheduleGeneratedComments?: string[] | null;
}

interface CourseDetails {
  courseOfferingInstitutionList?: {
    name?: string;
    courseOfferingTermList?: { term?: string; activityOfferingItemList?: ActivityOffering[] | null }[] | null;
  }[] | null;
}

function instructorsOf(offering: ActivityOffering): string[] {
  const names = (offering.allInstructors ?? []).map((i) => i.name?.trim()).filter((n): n is string => !!n);
  if (names.length) return names;
  return offering.instructor?.trim() ? [offering.instructor.trim()] : [];
}

/**
 * Groups the primary (lecture) sections of the first offered term by instructor.
 * Only instructor names, section codes and the lectures' Time Schedule notes
 * are kept; nothing else from the response (it also carries the student's own
 * plan) is returned or cached.
 */
export function parseSections(details: CourseDetails | null): CourseSections | null {
  const institutions = details?.courseOfferingInstitutionList ?? [];
  const institution = institutions.find((i) => i.name === "Seattle") ?? institutions[0];
  const term = institution?.courseOfferingTermList?.find((t) => t.activityOfferingItemList?.length);
  if (!term) return null;

  const byInstructor = new Map<string, string[]>();
  const unstaffed: string[] = [];
  const notesBySection = new Map<string, string[]>();
  let lectures = 0;
  for (const offering of term.activityOfferingItemList ?? []) {
    if (!offering.primary || !offering.code) continue;
    lectures++;
    for (const text of offering.timeScheduleGeneratedComments ?? []) {
      const note = text?.trim();
      if (note) notesBySection.set(note, [...(notesBySection.get(note) ?? []), offering.code]);
    }
    const names = instructorsOf(offering);
    if (!names.length) unstaffed.push(offering.code);
    for (const name of names) byInstructor.set(name, [...(byInstructor.get(name) ?? []), offering.code]);
  }

  return {
    term: term.term ?? null,
    instructors: [...byInstructor].map(([name, sections]) => ({ name, sections })),
    unstaffedSections: unstaffed,
    notes: [...notesBySection].map(([text, sections]): SectionNote => ({ text, sections: sections.length === lectures ? [] : sections })),
  };
}

export async function lookupSections(course: string, fetchFn: typeof fetch): Promise<SourceResult<CourseSections>> {
  const res = await fetchFn(`${API}${encodeURIComponent(course)}/details`, {
    credentials: "include",
    redirect: "manual",
    headers: { Accept: "application/json" },
  });
  if (res.type === "opaqueredirect" || res.status === 401 || res.status === 403) {
    return { status: "unavailable", reason: "Sign in to MyPlan again to see instructors." };
  }
  if (res.status === 404) return { status: "no-match" };
  if (!res.ok) throw new Error(`MyPlan returned ${res.status}`);

  const sections = parseSections((await res.json()) as CourseDetails | null);
  return sections ? { status: "ok", data: sections } : { status: "no-match" };
}
