import overrides from "../../data/instructor-overrides.json";
import type { RmpRating, SourceResult } from "../shared/messages";
import { pickBestMatch, type ParsedName } from "../shared/names";

const ENDPOINT = "https://www.ratemyprofessors.com/graphql";
// Static value RMP's own web client sends; not a user credential.
const AUTH = "Basic dGVzdDp0ZXN0";
const UW_SEATTLE_SCHOOL_ID = "U2Nob29sLTE1MzA="; // base64("School-1530")

const TEACHER_FIELDS =
  "legacyId firstName lastName department avgRating avgDifficulty wouldTakeAgainPercent numRatings";

const SEARCH_QUERY = `query($q: TeacherSearchQuery!) {
  newSearch { teachers(query: $q, first: 10) { edges { node { ${TEACHER_FIELDS} } } } }
}`;

const NODE_QUERY = `query($id: ID!) { node(id: $id) { ... on Teacher { ${TEACHER_FIELDS} } } }`;

export interface RmpTeacherNode {
  legacyId: number;
  firstName: string;
  lastName: string;
  department: string;
  avgRating: number;
  avgDifficulty: number;
  wouldTakeAgainPercent: number;
  numRatings: number;
}

const rmpOverrides: Record<string, number | null> = overrides.rmp;

export function toRating(node: RmpTeacherNode): RmpRating {
  return {
    firstName: node.firstName,
    lastName: node.lastName,
    department: node.department,
    avgRating: node.avgRating,
    avgDifficulty: node.avgDifficulty,
    wouldTakeAgainPercent: node.wouldTakeAgainPercent >= 0 ? node.wouldTakeAgainPercent : null,
    numRatings: node.numRatings,
    url: `https://www.ratemyprofessors.com/professor/${node.legacyId}`,
  };
}

async function query<T>(body: object, fetchFn: typeof fetch): Promise<T> {
  const res = await fetchFn(ENDPOINT, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: AUTH },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`RateMyProfessor returned ${res.status}`);
  const json = (await res.json()) as { data?: T; errors?: { message: string }[] };
  if (!json.data) throw new Error(json.errors?.[0]?.message ?? "RateMyProfessor returned no data");
  return json.data;
}

export async function searchTeachers(text: string, fetchFn: typeof fetch): Promise<RmpTeacherNode[]> {
  type Data = { newSearch: { teachers: { edges: { node: RmpTeacherNode }[] } } };
  const data = await query<Data>(
    { query: SEARCH_QUERY, variables: { q: { text, schoolID: UW_SEATTLE_SCHOOL_ID } } },
    fetchFn,
  );
  return data.newSearch.teachers.edges.map((e) => e.node);
}

export async function getTeacher(legacyId: number, fetchFn: typeof fetch): Promise<RmpTeacherNode | null> {
  const data = await query<{ node: RmpTeacherNode | null }>(
    { query: NODE_QUERY, variables: { id: btoa(`Teacher-${legacyId}`) } },
    fetchFn,
  );
  return data.node;
}

export async function lookupRmp(name: ParsedName, fetchFn: typeof fetch): Promise<SourceResult<RmpRating>> {
  if (name.key in rmpOverrides) {
    const id = rmpOverrides[name.key];
    if (id == null) return { status: "no-match" };
    const node = await getTeacher(id, fetchFn);
    return node ? { status: "ok", data: toRating(node) } : { status: "no-match" };
  }

  const candidates = await searchTeachers(`${name.first} ${name.last}`, fetchFn);
  const best = pickBestMatch(name, candidates);
  return best ? { status: "ok", data: toRating(best) } : { status: "no-match" };
}
