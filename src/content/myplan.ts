export interface CourseContext {
  course: string | null;
  /** Section code ("A", "AB") when hovering a row of a course page's sections table. */
  section?: string | null;
  instructor: string | null;
  /** Further instructors listed on the same section. */
  otherInstructors?: string[];
  /** Lecture section the instructor was taken from, for quiz/lab sections that list none. */
  instructorFrom?: string | null;
  /** The row the course and instructor were read from. */
  row: Element;
}

// Course pages (#/courses/MATH%20124) list sections in this table, one <tbody>
// per section: the first row holds the section, the second its hidden details.
// Verified against test/fixtures/myplan-course-math124.html.
const SECTIONS_TABLE = ".cdpSectionsTable table";
const CAPTION_COURSE = /List of sections for (.+?) being offered/;

const clean = (s: string | null | undefined) => (s ?? "").replace(/\s+/g, " ").trim();

function sectionCode(row: HTMLTableRowElement | undefined): string | null {
  return clean(row?.querySelector(".code")?.textContent) || null;
}

function columnIndex(table: HTMLTableElement, label: string): number {
  const headers = [...(table.tHead?.rows[0]?.cells ?? [])];
  return headers.findIndex((th) => clean(th.textContent) === label);
}

function instructorsIn(row: HTMLTableRowElement | undefined, column: number): string[] {
  const cell = column >= 0 ? row?.cells[column] : undefined;
  if (!cell) return [];
  const names = [...cell.querySelectorAll(":scope > div")].map((d) => clean(d.textContent)).filter(Boolean);
  if (names.length) return names;
  const text = clean(cell.textContent);
  return text ? [text] : [];
}

function courseOf(table: HTMLTableElement): string | null {
  const fromCaption = CAPTION_COURSE.exec(clean(table.caption?.textContent))?.[1];
  if (fromCaption) return fromCaption;
  return parseCourseCode(clean(table.ownerDocument.querySelector("main h1")?.textContent));
}

function sectionContext(target: Element): CourseContext | null {
  const tbody = target.closest(`${SECTIONS_TABLE} > tbody`);
  const table = tbody?.closest("table");
  const row = (tbody as HTMLTableSectionElement | null)?.rows[0];
  if (!tbody || !table || !row) return null;

  const column = columnIndex(table, "Instructor");
  const section = sectionCode(row);
  let instructors = instructorsIn(row, column);
  let instructorFrom: string | null = null;

  // Quiz and lab sections (AA, AB, ...) list no instructor; use their lecture's (A).
  if (!instructors.length && section && section.length > 1) {
    const lectureCode = section[0]!;
    const lecture = [...table.tBodies].map((b) => b.rows[0]).find((r) => sectionCode(r) === lectureCode);
    instructors = instructorsIn(lecture, column);
    if (instructors.length) instructorFrom = lectureCode;
  }

  return {
    course: courseOf(table),
    section,
    instructor: instructors[0] ?? null,
    otherInstructors: instructors.slice(1),
    instructorFrom,
    row: tbody,
  };
}

// Fallback for other pages (e.g. search results): look for a course code or a
// "LAST,FIRST" name in the hovered row's text.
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

// Schedule Builder's calendar view, found by its weekday headers (its markup is
// unverified). The row is the class block itself, not a container of the whole
// week, which would put the card below the calendar with the first class in it.
const BLOCK_CODE = /\b[A-Z][A-Z&]{0,5}(?: [A-Z&]{1,5})? ?\d{3} [A-Z]{1,2}\b/g;
const MAX_BLOCK_TEXT = 60;
/** Taller than any class block, shorter than a day column. */
const MAX_BLOCK_HEIGHT = 300;

export function inCalendar(el: Element): boolean {
  for (let p: Element | null = el; p && p !== p.ownerDocument.body; p = p.parentElement) {
    // A section with its own title is more than the calendar.
    if (p.querySelector("h1, h2, h3, h4, h5, h6, [role='heading']")) return false;
    const text = p.textContent ?? "";
    if (/monday/i.test(text) && /friday/i.test(text)) return true;
  }
  return false;
}

/** The outermost box around the target that holds exactly one class. */
function calendarContext(target: Element): CourseContext | null {
  let block: CourseContext | null = null;
  for (let el: Element | null = target; el; el = el.parentElement) {
    const text = textOf(el);
    if (text.length > MAX_BLOCK_TEXT || el.getBoundingClientRect().height > MAX_BLOCK_HEIGHT) break;
    const codes = text.match(BLOCK_CODE);
    if (!codes) continue;
    if (codes.length > 1) break;
    block = { course: parseCourseCode(codes[0]), instructor: null, row: el };
  }
  return block;
}

export function contextFor(target: EventTarget | null): CourseContext | null {
  if (!(target instanceof Element)) return null;
  const section = sectionContext(target);
  if (section) return section;
  if (inCalendar(target)) return calendarContext(target);
  for (let el = target.closest(CONTAINER); el; el = el.parentElement?.closest(CONTAINER) ?? null) {
    const text = textOf(el);
    if (text.length > MAX_TEXT) return null;
    const course = parseCourseCode(text);
    const instructor = findInstructorText(text);
    if (course || instructor) return { course, instructor, row: el };
  }
  return null;
}
