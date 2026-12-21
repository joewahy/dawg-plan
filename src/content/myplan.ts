export interface CourseContext {
  course: string | null;
  instructor: string | null;
  /** The row the course and instructor were read from. */
  row: Element;
}

// UNVERIFIED: heuristic detection until a saved MyPlan page is in test/fixtures/.
// Replace with real selectors once the DOM is known.
const CONTAINER = "tr, li, [role='row'], article, section";
const MAX_TEXT = 1500;

const COURSE_CODE = /\b([A-Z][A-Z&]{0,5}(?: [A-Z&]{1,5})?) ?(\d{3})\b/;
const INSTRUCTOR = /\b([A-Z][A-Z'-]+(?: [A-Z][A-Z'-]+)?),\s?([A-Z][A-Za-z'-]+(?: [A-Z]\.?)?)(?=\s|$)/;

export function parseCourseCode(text: string): string | null {
  const m = COURSE_CODE.exec(text);
  return m ? `${m[1]} ${m[2]}` : null;
}

export function findInstructorText(text: string): string | null {
  const m = INSTRUCTOR.exec(text);
  return m ? `${m[1]},${m[2]}` : null;
}

// textContent glues adjacent cells together ("CSE 143A"), so join text nodes with spaces.
function textOf(el: Element): string {
  const walker = el.ownerDocument.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  const parts: string[] = [];
  let length = 0;
  for (let n = walker.nextNode(); n && length <= MAX_TEXT; n = walker.nextNode()) {
    const t = n.nodeValue?.trim();
    if (t) {
      parts.push(t);
      length += t.length + 1;
    }
  }
  return parts.join(" ").replace(/\s+/g, " ");
}

export function contextFor(target: EventTarget | null): CourseContext | null {
  if (!(target instanceof Element)) return null;
  for (let el = target.closest(CONTAINER); el; el = el.parentElement?.closest(CONTAINER) ?? null) {
    const text = textOf(el);
    if (text.length > MAX_TEXT) return null;
    const course = parseCourseCode(text);
    const instructor = findInstructorText(text);
    if (course || instructor) return { course, instructor, row: el };
  }
  return null;
}
