export interface ParsedName {
  first: string;
  middle: string;
  last: string;
  /** "First Last", for display and search. */
  display: string;
  /** Folded "first last", used for cache and override keys. */
  key: string;
}

const PLACEHOLDER = /^(staff|tba|tbd|to be arranged|instructor tba)$/i;
const SUFFIX = /^(jr|sr|ii|iii|iv)\.?$/i;

export function fold(s: string): string {
  return s
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z]/g, "");
}

function titleCase(s: string): string {
  if (s !== s.toUpperCase() && s !== s.toLowerCase()) return s;
  return s.toLowerCase().replace(/(^|[\s'-])(\p{L})/gu, (_, sep: string, c: string) => sep + c.toUpperCase());
}

function dropSuffixes(tokens: string[]): string[] {
  const out = [...tokens];
  while (out.length > 1 && SUFFIX.test(out[out.length - 1]!)) out.pop();
  return out;
}

/** Parses "LAST,FIRST M", "Last, First", or "First M Last". Returns null for placeholders like "Staff". */
export function parseInstructorName(raw: string): ParsedName | null {
  const s = raw.replace(/\s+/g, " ").trim();
  if (!s || PLACEHOLDER.test(s)) return null;

  let first: string;
  let middle: string;
  let last: string;

  const comma = s.indexOf(",");
  if (comma >= 0) {
    last = dropSuffixes(s.slice(0, comma).trim().split(" ")).join(" ");
    const given = s.slice(comma + 1).trim().split(" ").filter((t) => t && !SUFFIX.test(t));
    first = given[0] ?? "";
    middle = given.slice(1).join(" ");
  } else {
    const parts = dropSuffixes(s.split(" "));
    if (parts.length < 2) return null;
    first = parts[0]!;
    last = parts[parts.length - 1]!;
    middle = parts.slice(1, -1).join(" ");
  }

  if (!fold(first) || !fold(last)) return null;

  first = titleCase(first);
  middle = titleCase(middle);
  last = titleCase(last);
  return { first, middle, last, display: `${first} ${last}`, key: `${fold(first)} ${fold(last)}` };
}

export interface NameCandidate {
  firstName: string;
  lastName: string;
  numRatings: number;
}

const STRONG = 4;

function lastNameScore(a: string, b: string): number {
  if (fold(a) === fold(b)) return 2;
  const partsA = a.split(/[\s-]+/).map(fold).filter((p) => p.length > 1);
  const partsB = b.split(/[\s-]+/).map(fold).filter((p) => p.length > 1);
  if (partsA.length > 1 && partsA.includes(fold(b))) return 1;
  if (partsB.length > 1 && partsB.includes(fold(a))) return 1;
  return 0;
}

function firstNameScore(a: string, candidateFirst: string): number {
  const fa = fold(a);
  const options = [fold(candidateFirst), fold(candidateFirst.split(/\s+/)[0] ?? "")];
  if (options.includes(fa)) return 2;
  for (const fb of options) {
    if (!fb) continue;
    const [short, long] = fa.length <= fb.length ? [fa, fb] : [fb, fa];
    if (short.length >= 3 && long.startsWith(short)) return 1;
    if (fa.length === 1 && fb.startsWith(fa)) return 1;
  }
  return 0;
}

export function matchScore(name: ParsedName, c: NameCandidate): number {
  const l = lastNameScore(name.last, c.lastName);
  if (!l) return 0;
  const f = firstNameScore(name.first, c.firstName);
  if (!f) return 0;
  return l + f;
}

/**
 * Picks the candidate that matches the name. Exact matches win; among equally
 * exact matches (RMP often has duplicate profiles) the one with most ratings wins.
 * Partial matches (nickname prefix, initial, one half of a hyphenated surname)
 * are accepted only when unambiguous. Returns null rather than guessing.
 */
export function pickBestMatch<T extends NameCandidate>(name: ParsedName, candidates: T[]): T | null {
  const scored = candidates.map((c) => ({ c, score: matchScore(name, c) })).filter((x) => x.score > 0);
  if (!scored.length) return null;
  const top = Math.max(...scored.map((x) => x.score));
  const best = scored.filter((x) => x.score === top);
  if (top < STRONG && best.length > 1) return null;
  best.sort((a, b) => b.c.numRatings - a.c.numRatings);
  return best[0]!.c;
}
