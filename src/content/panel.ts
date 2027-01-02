import type { CoiInfo, CourseRef, GpaInfo, GradeBucket, RmpRating, SectionNote, SourceResult } from "../shared/messages";
import type { ParsedName } from "../shared/names";
import { ALL_SECTIONS, type Sections } from "../shared/settings";
import css from "./panel.css?inline";
import { cardBox, leftBarOf, reducedMotion, rowBackground, RowSpace, scrollContainerOf, scrollToFit, smoothScrollBy } from "./inline";
import { scheduleLayout, track, untrack, type Placeable } from "./layout";
import { inCalendar } from "./myplan";

export type Loadable<T> = { status: "loading" } | { status: "signing-in" } | SourceResult<T>;

export interface PanelActions {
  onSignIn?: () => void;
  /** Shows a "Keep open" button in the header (hover cards). */
  onPin?: () => void;
}

export interface LecturerRow {
  name: string;
  display: string;
  sections: string[];
  /** Null when the name could not be parsed for a RateMyProfessor lookup. */
  rmp: Loadable<RmpRating> | null;
}

export interface LecturerList {
  term: string | null;
  rows: LecturerRow[];
  unstaffedSections: string[];
  notes?: SectionNote[];
}

export const MAX_LECTURERS = 6;

export interface PanelState {
  /** The sections the student left on; all of them when missing. */
  show?: Sections;
  course: string | null;
  section?: string | null;
  rawInstructor: string | null;
  /** E.g. "Instructor of lecture A", shown under the title. */
  instructorNote?: string | null;
  instructor: ParsedName | null;
  gpa: Loadable<GpaInfo> | null;
  rmp: Loadable<RmpRating> | null;
  /** Lecture instructors for a course row in the search results. */
  lecturers?: Loadable<LecturerList> | null;
}

function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: { className?: string; text?: string; href?: string } = {},
  ...children: (Node | null)[]
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  if (props.className) el.className = props.className;
  if (props.text != null) el.textContent = props.text;
  if (props.href && el instanceof HTMLAnchorElement) {
    el.href = props.href;
    el.target = "_blank";
    el.rel = "noopener noreferrer";
  }
  for (const c of children) if (c) el.append(c);
  return el;
}

const link = (text: string, href: string) => h("a", { text, href });

/** A big number over a small label; outOf puts a small "/ 5" beside the number, as RateMyProfessor does. */
function stat(label: string, value: string, outOf?: number): HTMLElement {
  const number = h("span", { className: "value", text: value }, outOf ? h("span", { className: "of", text: `/ ${outOf}` }) : null);
  return h("div", { className: "stat" }, number, h("span", { className: "label", text: label }));
}

function status(text: string, kind: "muted" | "error" = "muted", ...extra: Node[]): HTMLElement {
  return h("p", { className: kind, text }, ...extra);
}

const DAWGPATH_URL = "https://dawgpath.uw.edu/";

export function dawgPathCourseUrl(course: string): string {
  return `${DAWGPATH_URL}course?id=${encodeURIComponent(course)}&campus=seattle`;
}

/** MyPlan's own page for a course (#/courses/MATH%20124), on the MyPlan page the card is shown on. */
export function myPlanCourseUrl(course: string): string {
  return `${location.origin}${location.pathname}#/courses/${encodeURIComponent(course)}`;
}

export const MAX_PREREQS = 6;

/** A course list from DawgPath's prerequisite map, each course linking to its MyPlan page; long lists end with a link to the rest on DawgPath. */
function renderCourses(courses: CourseRef[], empty: string, course: string): HTMLElement {
  if (!courses.length) return status(empty);
  const list = h("ul", { className: "courses" });
  for (const c of courses.slice(0, MAX_PREREQS)) {
    list.append(h("li", {}, link(c.course, myPlanCourseUrl(c.course)), c.title ? h("span", { className: "muted", text: ` ${c.title}` }) : null));
  }
  if (courses.length > MAX_PREREQS) {
    list.append(h("li", {}, link(`+${courses.length - MAX_PREREQS} more on DawgPath`, dawgPathCourseUrl(course))));
  }
  return list;
}

export function rmpSearchUrl(name: string): string {
  return `https://www.ratemyprofessors.com/search/professors/1530?q=${encodeURIComponent(name)}`;
}

export function webSearchUrl(name: string): string {
  return `https://www.google.com/search?q=${encodeURIComponent(`"${name}" site:washington.edu`)}`;
}

function renderGpa(gpa: Loadable<GpaInfo>, actions: PanelActions): HTMLElement {
  switch (gpa.status) {
    case "loading":
      return status("Loading…");
    case "signing-in":
      return status("Signing in to DawgPath…");
    case "ok":
      return h(
        "div",
        { className: "stats" },
        stat("Avg. GPA", gpa.data.averageGpa.toFixed(2)),
        gpa.data.instructorAverageGpa != null ? stat("This Instructor", gpa.data.instructorAverageGpa.toFixed(2)) : null,
        stat("Grades", gpa.data.gradeCount.toLocaleString("en-US")),
        link("DawgPath", dawgPathCourseUrl(gpa.data.course)),
      );
    case "no-match":
      return status("No GPA data for this course.");
    case "unavailable": {
      if (gpa.signIn && actions.onSignIn) {
        const button = h("button", { className: "signin", text: "Sign in" });
        button.addEventListener("click", actions.onSignIn);
        return status(`${gpa.reason} `, "muted", button);
      }
      return status(`${gpa.reason} `, "muted", link("Open DawgPath", DAWGPATH_URL));
    }
    case "error":
      return status(`Couldn't load GPA: ${gpa.message}`, "error");
  }
}

const SVG_NS = "http://www.w3.org/2000/svg";

function svg<K extends keyof SVGElementTagNameMap>(tag: K, attrs: Record<string, string | number> = {}, text?: string): SVGElementTagNameMap[K] {
  const el = document.createElementNS(SVG_NS, tag);
  for (const [name, value] of Object.entries(attrs)) el.setAttribute(name, String(value));
  if (text != null) el.textContent = text;
  return el;
}

/** A step of 1, 2, 5 or 10 times a power of ten that is at least raw. */
function niceStep(raw: number): number {
  const power = 10 ** Math.floor(Math.log10(raw));
  return ([1, 2, 5, 10].find((m) => m * power >= raw) ?? 10) * power;
}

const CHART = { width: 520, height: 150, left: 34, right: 6, top: 8, bottom: 22 };

/** DawgPath's grade histogram: one bar per tenth of a grade point, the count in each bar's tooltip. */
export function renderDistribution(distribution: GradeBucket[], gradeCount: number): HTMLElement {
  const { width, height, left, right, top, bottom } = CHART;
  const plotW = width - left - right;
  const plotH = height - top - bottom;
  const max = Math.max(1, ...distribution.map((b) => b.count));
  const tick = niceStep(max / 4);
  const yMax = Math.ceil(max / tick) * tick;
  const step = plotW / distribution.length;
  const y = (n: number) => top + plotH - (n / yMax) * plotH;

  const chart = svg("svg", { viewBox: `0 0 ${width} ${height}`, class: "dist", role: "img" });
  chart.setAttribute("aria-label", `Grade distribution for ${gradeCount.toLocaleString("en-US")} grades`);
  for (let n = 0; n <= yMax; n += tick) {
    chart.append(svg("line", { class: n ? "grid" : "axis", x1: left, x2: width - right, y1: y(n), y2: y(n) }));
    chart.append(svg("text", { class: "tick", x: left - 5, y: y(n) + 3.5, "text-anchor": "end" }, n.toLocaleString("en-US")));
  }
  distribution.forEach((b, i) => {
    const x = left + i * step;
    if (b.count > 0) {
      const bar = svg("rect", { class: "bar", x: x + step * 0.15, y: y(b.count), width: step * 0.7, height: top + plotH - y(b.count) });
      bar.append(svg("title", {}, `${b.grade.toFixed(1)}: ${b.count.toLocaleString("en-US")} ${b.count === 1 ? "student" : "students"}`));
      chart.append(bar);
    }
    if (i % 5 === 0) chart.append(svg("text", { class: "tick", x: x + step / 2, y: height - 6, "text-anchor": "middle" }, b.grade.toFixed(b.grade % 1 ? 1 : 0)));
  });

  return h(
    "div",
    { className: "distribution" },
    chart as unknown as Node,
    h("p", { className: "muted", text: `${gradeCount.toLocaleString("en-US")} grades over the past 5 years, pass/fail not included.` }),
  );
}

export function formatCoi(n: number): string {
  const fixed = Math.abs(n).toFixed(1);
  if (fixed === "0.0") return "0.0";
  return n > 0 ? `+${fixed}` : `−${fixed}`;
}

function coiMeaning(n: number): string {
  if (n < 0) return "Fewer students earned credit than predicted.";
  if (n > 0) return "More students earned credit than predicted.";
  return "Students earned credit about as predicted.";
}

const scalePercent = (n: number) => `${Math.round((Math.max(-5, Math.min(5, n)) + 5) * 1000) / 100}%`;

function renderCoi(coi: CoiInfo): HTMLElement {
  const deptLabel = `${coi.department ?? "Dept."} Avg.`;
  const scale = h("div", { className: "coi-scale" }, h("div", { className: "coi-zero" }));
  scale.setAttribute("role", "img");
  scale.setAttribute("aria-label", `COI ${formatCoi(coi.course)} on a scale from −5 to 5`);
  if (coi.departmentAverage != null) {
    const avg = h("div", { className: "coi-avg" });
    avg.style.left = scalePercent(coi.departmentAverage);
    avg.title = `${deptLabel} ${formatCoi(coi.departmentAverage)}`;
    scale.append(avg);
  }
  const dot = h("div", { className: "coi-dot" });
  dot.style.left = scalePercent(coi.course);
  scale.append(dot);

  return h(
    "div",
    {},
    h(
      "div",
      { className: "stats" },
      stat("COI (−5 to 5)", formatCoi(coi.course)),
      coi.departmentAverage != null ? stat(deptLabel, formatCoi(coi.departmentAverage)) : null,
    ),
    scale,
    h("div", { className: "coi-ends" }, h("span", { text: "−5" }), h("span", { text: "0" }), h("span", { text: "5" })),
    h("p", { className: "muted", text: coiMeaning(coi.course) }),
  );
}

function renderRmp(rmp: Loadable<RmpRating>, name: ParsedName): HTMLElement {
  switch (rmp.status) {
    case "loading":
    case "signing-in":
      return status("Loading…");
    case "ok": {
      const r = rmp.data;
      if (r.numRatings === 0) return status("No ratings yet. ", "muted", link("RateMyProfessor", r.url));
      return h(
        "div",
        {},
        h(
          "div",
          { className: "stats" },
          stat("Rating", r.avgRating.toFixed(1), 5),
          stat("Difficulty", r.avgDifficulty.toFixed(1), 5),
          stat("Would Take Again", r.wouldTakeAgainPercent == null ? "n/a" : `${Math.round(r.wouldTakeAgainPercent)}%`),
        ),
        h("p", { className: "muted" }, document.createTextNode(`${r.numRatings} ratings · ${r.department} · `), link("View on RMP", r.url)),
      );
    }
    case "no-match":
      return status("No RateMyProfessor match. ", "muted", link("Search RMP", rmpSearchUrl(name.display)));
    case "unavailable":
      return status(rmp.reason);
    case "error":
      return status(`Couldn't load rating: ${rmp.message}`, "error");
  }
}

function ratingLine(row: LecturerRow): HTMLElement | null {
  const rmp = row.rmp;
  if (!rmp) return null;
  switch (rmp.status) {
    case "loading":
    case "signing-in":
      return status("Loading rating…");
    case "ok": {
      const r = rmp.data;
      if (r.numRatings === 0) return status("No ratings yet · ", "muted", link("RMP", r.url));
      return h(
        "div",
        { className: "stats" },
        stat("Rating", r.avgRating.toFixed(1), 5),
        stat("Difficulty", r.avgDifficulty.toFixed(1), 5),
        stat("Ratings", r.numRatings.toLocaleString("en-US")),
        link("RMP", r.url),
      );
    }
    case "no-match":
      return status("No RateMyProfessor match · ", "muted", link("Search", rmpSearchUrl(row.display)));
    case "unavailable":
      return status(rmp.reason);
    case "error":
      return status("Rating unavailable.", "error");
  }
}

function renderLecturers(lecturers: Loadable<LecturerList>): HTMLElement {
  switch (lecturers.status) {
    case "loading":
    case "signing-in":
      return status("Loading instructors…");
    case "no-match":
      return status("MyPlan lists no sections for this course.");
    case "unavailable":
      return status(lecturers.reason);
    case "error":
      return status(`Couldn't load instructors: ${lecturers.message}`, "error");
    case "ok": {
      const { rows, unstaffedSections } = lecturers.data;
      const body = h("div", { className: "lecturers" });
      if (!rows.length) body.append(status("No instructors listed yet."));
      for (const row of rows.slice(0, MAX_LECTURERS)) {
        const label = row.sections.length > 1 ? "Lectures" : "Lecture";
        body.append(
          h(
            "div",
            { className: "lecturer" },
            h("div", {}, h("strong", { text: row.display }), h("span", { className: "muted", text: ` · ${label} ${row.sections.join(", ")}` })),
            ratingLine(row),
          ),
        );
      }
      if (rows.length > MAX_LECTURERS) body.append(status(`+${rows.length - MAX_LECTURERS} more instructors`));
      if (unstaffedSections.length) body.append(status(`No instructor listed for ${unstaffedSections.join(", ")}.`));
      return body;
    }
  }
}

/**
 * The Time Schedule's notes for the lectures; notes that cover only some
 * lectures are grouped under one label naming them. All the notes together
 * are cut to 3 lines (see panel.css), with a View more button once they run
 * longer than that.
 */
function renderNotes(notes: SectionNote[], expanded: boolean, onToggle?: (expanded: boolean) => void): HTMLElement {
  const list = h("div", { className: expanded ? "notes" : "notes collapsed" });
  // One label per lecture group, not per note; notes for every lecture come first, unlabelled.
  const groups = new Map<string, { sections: string[]; texts: string[] }>([["", { sections: [], texts: [] }]]);
  for (const { text, sections } of notes) {
    const key = sections.join(",");
    const group = groups.get(key) ?? { sections, texts: [] };
    group.texts.push(text);
    groups.set(key, group);
  }
  for (const { sections, texts } of groups.values()) {
    if (sections.length) list.append(h("p", { className: "note-label", text: `${sections.length > 1 ? "Lectures" : "Lecture"} ${sections.join(", ")}` }));
    for (const text of texts) list.append(h("p", { text }));
  }

  // The button sits outside the list: the collapsed list clips what overflows it.
  const toggle = h("button", { className: "more", text: expanded ? "View less" : "View more" });
  toggle.hidden = !expanded;
  toggle.setAttribute("aria-expanded", String(expanded));
  toggle.addEventListener("click", () => {
    const open = list.classList.toggle("collapsed") === false;
    list.classList.remove("cut");
    toggle.textContent = open ? "View less" : "View more";
    toggle.setAttribute("aria-expanded", String(open));
    onToggle?.(open);
  });

  // Whether the notes are cut off depends on the card's width, so check once laid out and on every resize.
  if (typeof ResizeObserver !== "undefined") {
    new ResizeObserver(() => {
      if (!list.classList.contains("collapsed")) return;
      const cut = list.scrollHeight > list.clientHeight + 1;
      list.classList.toggle("cut", cut);
      toggle.hidden = !cut;
    }).observe(list);
  }
  return h("div", { className: "notes-wrap" }, list, toggle);
}

function section(title: string, body: HTMLElement, className?: string): HTMLElement {
  return h("section", { className }, h("h3", { text: title }), body);
}

export interface BodyOptions {
  /**
   * Show the grade distribution chart over the Course Outcome Index (course pages).
   */
  distribution?: boolean;
  /** Show the notes in full rather than cut to a few lines. */
  notesExpanded?: boolean;
  /** Called when the student expands or collapses the notes. */
  onNotesToggle?: (expanded: boolean) => void;
}

/** onClose null leaves out the × button. */
export function renderPanelBody(state: PanelState, onClose: (() => void) | null, actions: PanelActions = {}, options: BodyOptions = {}): HTMLElement {
  let close: HTMLElement | null = null;
  if (onClose) {
    close = h("button", { className: "close", text: "×" });
    close.setAttribute("aria-label", "Close DawgPlan panel");
    close.addEventListener("click", onClose);
  }
  let pin: HTMLElement | null = null;
  if (actions.onPin) {
    pin = h("button", { className: "pin", text: "Keep open" });
    pin.title = "Keep this card open under the course";
    pin.addEventListener("click", actions.onPin);
  }

  const course = state.course && state.section ? `${state.course} ${state.section}` : state.course;
  const title = [course, state.instructor?.display ?? state.rawInstructor].filter(Boolean).join(" · ");
  const root = h("div", { className: "panel" }, h("header", {}, h("h2", { text: title || "DawgPlan" }), h("div", { className: "actions" }, pin, close)));
  // Prerequisite lists go in a column of their own on the right.
  // Course cards (instructor lists) use columns: Average GPA and the instructors
  // stacked on the left, so the gap between them does not depend on whether a
  // tall Course Outcome Index sits beside them; the index and chart in the middle.
  const columns = !!options.distribution || !!state.lecturers;
  const main = h("div", { className: columns ? "col" : "main" });
  const middle = columns ? h("div", { className: "col" }) : null;
  const side = h("div", { className: "side" });
  const show = state.show ?? ALL_SECTIONS;
  if (state.instructorNote && show.instructors) main.append(status(state.instructorNote));

  if (state.gpa && show.gpa) main.append(section("Average GPA", renderGpa(state.gpa, actions)));
  // The prerequisites come with the GPA, so without that section its loading and sign-in states show here.
  else if (state.gpa && show.prereqs && state.gpa.status !== "ok") main.append(section("Prerequisites", renderGpa(state.gpa, actions)));
  if (show.gpa && options.distribution && state.gpa?.status === "ok" && state.gpa.data.distribution?.length) {
    (middle ?? main).append(section("Grade Distribution", renderDistribution(state.gpa.data.distribution, state.gpa.data.gradeCount), "full"));
  }
  if (show.gpa && state.gpa?.status === "ok" && state.gpa.data.coi) {
    (middle ?? main).append(section("Course Outcome Index", renderCoi(state.gpa.data.coi)));
  }
  if (show.notes && state.lecturers?.status === "ok" && state.lecturers.data.notes?.length) {
    (middle ?? main).append(section("Notes", renderNotes(state.lecturers.data.notes, !!options.notesExpanded, options.onNotesToggle)));
  } else if (show.notes && !show.instructors && state.lecturers) {
    // With the instructors off, say why there are no notes (yet).
    const body = state.lecturers.status === "ok" ? status("No notes for this course.") : renderLecturers(state.lecturers);
    (middle ?? main).append(section("Notes", body));
  }
  if (show.prereqs && state.gpa?.status === "ok" && state.gpa.data.prereqs && state.gpa.data.prereqFor) {
    const { course: id, prereqs, prereqFor } = state.gpa.data;
    side.append(section("Prerequisites", renderCourses(prereqs, "None listed.", id)));
    side.append(section("Prerequisite For", renderCourses(prereqFor, "No courses list it.", id)));
  }
  if (state.lecturers && show.instructors) {
    const term = state.lecturers.status === "ok" ? state.lecturers.data.term : null;
    // "Instructor" once the list turns out to hold one; plural while loading or for several.
    const heading = state.lecturers.status === "ok" && state.lecturers.data.rows.length === 1 ? "Instructor" : "Instructors";
    main.append(section(term ? `${heading} · ${term}` : heading, renderLecturers(state.lecturers), "full"));
  }
  if (!show.instructors) {
    // Nothing about the instructor.
  } else if (state.instructor) {
    if (state.rmp) main.append(section("RateMyProfessor", renderRmp(state.rmp, state.instructor)));
    main.append(
      section(
        "Instructor",
        h("p", {}, link("Search UW sites", webSearchUrl(state.instructor.display)), document.createTextNode(" · "), link("UW Directory", "https://directory.uw.edu/")),
      ),
    );
  } else if (state.rawInstructor === null && !state.lecturers) {
    main.append(
      status(state.section ? "No instructor listed for this section." : "Open the course and hover a section to see its instructor."),
    );
  }
  root.append(h("div", { className: "columns" }, main.childElementCount ? main : null, middle?.childElementCount ? middle : null, side.childElementCount ? side : null));
  return root;
}

const LEAVE_MS = 140;
/** Narrowest card that fits its three columns side by side. */
const MIN_WIDTH = 720;
/** Default space above and below the card inside the opened row. */
const SPACING = { above: 4, below: 8 };

export interface Panel {
  /** Renders the state; given a row, opens space under it and animates the card in. */
  render(state: PanelState, row?: Element): void;
  /** Animates the card out and calls onHide. */
  hide(): void;
  /** Removes the card at once, without calling onHide. */
  destroy(): void;
  contains(el: Node): boolean;
  isOpen(): boolean;
  /**
   * Turns a floating card into an inline one that stays open: the rows below
   * slide down to make room. onHide and actions replace the ones it was made with.
   */
  pin(onHide: () => void, actions: PanelActions): void;
}

export interface PanelOptions {
  /** Smoothly scroll the window down when the card would end below it (hover mode). */
  scrollToFit?: boolean;
  /**
   * Float over the rows below instead of opening space for the card in the
   * list (hover mode). Inline is the default, used by Always mode.
   */
  floating?: boolean;
  /** Gap in px between the row and the card, and between the card and what follows. */
  spacing?: { above: number; below: number };
  /** Show the × button. Default true. */
  closable?: boolean;
  /**
   * outlined (default): white with a gray border. soft: light gray fill, no
   * border (hover cards). section: no box, title underlined like MyPlan's
   * section headings (course pages).
   */
  look?: "outlined" | "soft" | "section";
  /** Gap in px between the row's sides and the card. Default 8. */
  inset?: number;
  /** Show the grade distribution chart (course pages). */
  distribution?: boolean;
}

/**
 * Height assumed for a card still loading, by kind, so the window scrolls once
 * for its full size. Raised to the tallest card actually seen.
 */
const expectedHeight = { course: 250, section: 150 };

export function createPanel(onHide: () => void = () => {}, actions: PanelActions = {}, options: PanelOptions = {}): Panel {
  const host = document.createElement("div");
  host.setAttribute("data-dawg-plan-panel", "");
  if (options.floating) host.classList.add("floating");
  if (options.look && options.look !== "outlined") host.classList.add(options.look);
  const shadow = host.attachShadow({ mode: "open" });
  const style = document.createElement("style");
  style.textContent = css;
  shadow.append(style);
  const rowSpace = new RowSpace();
  let body: HTMLElement | null = null;
  let leaveTimer: ReturnType<typeof setTimeout> | undefined;
  let kind: keyof typeof expectedHeight = "section";
  let fittedHeight = 0;
  let notesExpanded = false;
  let floating = !!options.floating;
  let fitToWindow = !!options.scrollToFit;
  let state: PanelState | null = null;
  const spacing = options.spacing ?? SPACING;
  // Carries the row's left bar down beside an inline card, so the two read as one.
  const rail = document.createElement("div");
  rail.className = "rail";
  let barRow: Element | null = null;
  let bar: Element | null = null;

  const isOpen = () => host.isConnected && !host.classList.contains("leaving");

  const placeable: Placeable = {
    measure() {
      const row = rowSpace.row;
      if (!row || !isOpen()) return null;
      if (!row.isConnected) return () => destroy();
      // Course-page cards stay within their column of the page.
      const widen = options.look === "section" ? undefined : { minWidth: MIN_WIDTH, viewportWidth: document.documentElement.clientWidth };
      const box = cardBox(row.getBoundingClientRect(), rowSpace.baseHeight, { x: window.scrollX, y: window.scrollY }, options.inset ?? 8, spacing.above, widen);
      const height = host.getBoundingClientRect().height;
      if (!floating && options.look !== "section" && row !== barRow) {
        barRow = row;
        bar = leftBarOf(row);
      }
      const from = !floating && bar ? { rect: bar.getBoundingClientRect(), style: getComputedStyle(bar) } : null;
      return () => {
        if (from) {
          const top = box.top - window.scrollY;
          rail.style.left = `${from.rect.left + window.scrollX - box.left}px`;
          rail.style.top = `${from.rect.bottom - top}px`;
          rail.style.height = `${Math.max(0, top + height - from.rect.bottom)}px`;
          rail.style.width = from.style.borderLeftWidth;
          rail.style.background = from.style.borderLeftColor;
          if (!rail.isConnected) shadow.append(rail);
        } else rail.remove();
        host.style.left = `${box.left}px`;
        host.style.top = `${box.top}px`;
        host.style.width = `${box.width}px`;
        if (!floating) rowSpace.set(height + spacing.above + spacing.below, true);
      };
    },
  };

  // Places this card right away in two passes (the first sets its width, the
  // second measures its height at that width); the shared layout then
  // re-places the cards whose rows moved.
  function placeNow() {
    placeable.measure()?.();
    placeable.measure()?.();
    scheduleLayout();
  }

  // Swaps the opened row. When the previous row was above the new one, its
  // space collapsing would pull the new row up under the cursor, so scroll by
  // the same amount to keep the new row where it was.
  function moveTo(row: Element) {
    const before = row.getBoundingClientRect().top;
    rowSpace.close(false);
    const shift = row.getBoundingClientRect().top - before;
    if (shift) scrollContainerOf(row).scrollBy({ top: shift, behavior: "instant" });
    rowSpace.open(row);
    // Inline cards are see-through, so they show their row's color; a floating
    // card covers other rows and takes this color instead.
    // A calendar block is tinted (more so under the pointer); its card stays white.
    host.style.setProperty("--dp-row-bg", inCalendar(row) ? "#fff" : rowBackground(row));
  }

  // Scrolls so the whole card is in view, once for the size a loaded card
  // usually reaches, then again only if it grows past that.
  function fitInWindow() {
    const row = rowSpace.row;
    if (!fitToWindow || !row || !isOpen()) return;
    const height = Math.max(host.getBoundingClientRect().height, expectedHeight[kind]);
    expectedHeight[kind] = height;
    if (height <= fittedHeight) return;
    fittedHeight = height;
    const rect = row.getBoundingClientRect();
    const cardBottom = rect.top + rowSpace.baseHeight + spacing.above + height;
    smoothScrollBy(scrollContainerOf(row), scrollToFit(cardBottom, rect.top, document.documentElement.clientHeight));
  }

  function hide() {
    if (!isOpen()) return;
    rowSpace.close(true);
    untrack(placeable);
    rail.remove();
    host.classList.add("leaving");
    leaveTimer = setTimeout(() => host.remove(), reducedMotion() ? 0 : LEAVE_MS);
    scheduleLayout();
    onHide();
  }

  function destroy() {
    clearTimeout(leaveTimer);
    rowSpace.close(false);
    untrack(placeable);
    host.remove();
    scheduleLayout();
  }

  function draw(next: PanelState, enter: boolean) {
    state = next;
    const el = renderPanelBody(next, options.closable === false ? null : hide, actions, {
      distribution: options.distribution,
      notesExpanded,
      onNotesToggle: (open) => {
        notesExpanded = open;
        scheduleLayout();
      },
    });
    if (enter) el.classList.add("enter");
    if (body) body.replaceWith(el);
    else shadow.append(el);
    body = el;
  }

  return {
    render(next, row) {
      kind = next.lecturers ? "course" : "section";
      if (row) {
        clearTimeout(leaveTimer);
        host.classList.remove("leaving");
        moveTo(row);
        track(placeable);
        fittedHeight = 0;
        notesExpanded = false;
      }
      draw(next, !!row);
      if (!host.isConnected) document.body.append(host);
      placeNow();
      fitInWindow();
    },
    hide,
    destroy,
    contains: (el) => host.contains(el),
    isOpen,
    pin(pinnedOnHide, pinnedActions) {
      if (!isOpen() || !state) return;
      onHide = pinnedOnHide;
      actions = pinnedActions;
      floating = false;
      // It is in view now; later growth shouldn't pull the page back to it.
      fitToWindow = false;
      host.classList.remove("floating");
      draw(state, false);
      placeNow();
    },
  };
}
