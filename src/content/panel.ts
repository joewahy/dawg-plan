import type { CoiInfo, GpaInfo, RmpRating, SourceResult } from "../shared/messages";
import type { ParsedName } from "../shared/names";
import css from "./panel.css?inline";
import { placeCard, type AnchorRect } from "./position";

export type Loadable<T> = { status: "loading" } | { status: "signing-in" } | SourceResult<T>;

export interface PanelActions {
  onSignIn?: () => void;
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
}

export const MAX_LECTURERS = 6;

export interface PanelState {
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

function stat(label: string, value: string): HTMLElement {
  return h("div", { className: "stat" }, h("span", { className: "value", text: value }), h("span", { className: "label", text: label }));
}

function status(text: string, kind: "muted" | "error" = "muted", ...extra: Node[]): HTMLElement {
  return h("p", { className: kind, text }, ...extra);
}

const DAWGPATH_URL = "https://dawgpath.uw.edu/";
const CARD_WIDTH = 300;
const CARD_MIN_WIDTH = 220;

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
        stat("course avg GPA", gpa.data.averageGpa.toFixed(2)),
        gpa.data.instructorAverageGpa != null ? stat("this instructor", gpa.data.instructorAverageGpa.toFixed(2)) : null,
        stat("grades", gpa.data.gradeCount.toLocaleString("en-US")),
        link("DawgPath", gpa.data.url),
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
  const deptLabel = `${coi.department ?? "dept"} avg`;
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
          stat("rating / 5", r.avgRating.toFixed(1)),
          stat("difficulty / 5", r.avgDifficulty.toFixed(1)),
          stat("would take again", r.wouldTakeAgainPercent == null ? "–" : `${Math.round(r.wouldTakeAgainPercent)}%`),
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
      return status(
        `${r.avgRating.toFixed(1)}/5 · difficulty ${r.avgDifficulty.toFixed(1)} · ${r.numRatings} ratings · `,
        "muted",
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
      const body = h("div", {});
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

function section(title: string, body: HTMLElement): HTMLElement {
  return h("section", {}, h("h3", { text: title }), body);
}

export function renderPanelBody(state: PanelState, onClose: () => void, actions: PanelActions = {}): HTMLElement {
  const close = h("button", { className: "close", text: "×" });
  close.setAttribute("aria-label", "Close Dawg Plan panel");
  close.addEventListener("click", onClose);

  const course = state.course && state.section ? `${state.course} ${state.section}` : state.course;
  const title = [course, state.instructor?.display ?? state.rawInstructor].filter(Boolean).join(" · ");
  const root = h("div", { className: "panel" }, h("header", {}, h("h2", { text: title || "Dawg Plan" }), close));
  if (state.instructorNote) root.append(status(state.instructorNote));

  if (state.gpa) root.append(section("Average GPA", renderGpa(state.gpa, actions)));
  if (state.gpa?.status === "ok" && state.gpa.data.coi) {
    root.append(section("Course Outcome Index", renderCoi(state.gpa.data.coi)));
  }
  if (state.lecturers) {
    const term = state.lecturers.status === "ok" ? state.lecturers.data.term : null;
    root.append(section(term ? `Instructors · ${term}` : "Instructors", renderLecturers(state.lecturers)));
  }
  if (state.instructor) {
    if (state.rmp) root.append(section("RateMyProfessor", renderRmp(state.rmp, state.instructor)));
    root.append(
      section(
        "Instructor",
        h("p", {}, link("Search UW sites", webSearchUrl(state.instructor.display)), document.createTextNode(" · "), link("UW Directory", "https://directory.uw.edu/")),
      ),
    );
  } else if (state.rawInstructor === null && !state.lecturers) {
    root.append(
      status(state.section ? "No instructor listed for this section." : "Open the course and hover a section to see its instructor."),
    );
  }
  return root;
}

export function createPanel(onHide: () => void = () => {}, actions: PanelActions = {}) {
  const host = document.createElement("div");
  host.id = "dawg-plan-panel";
  const shadow = host.attachShadow({ mode: "open" });
  const style = document.createElement("style");
  style.textContent = css;
  shadow.append(style);
  let body: HTMLElement | null = null;
  let anchor: (() => AnchorRect | null) | null = null;
  let frame = 0;

  function position() {
    if (!anchor || !host.isConnected) return;
    const a = anchor();
    if (!a || a.bottom < 0 || a.top > document.documentElement.clientHeight) {
      hide();
      return;
    }
    const heightFor = (w: number) => {
      host.style.width = `${w}px`;
      return host.getBoundingClientRect().height;
    };
    const viewport = { width: document.documentElement.clientWidth, height: document.documentElement.clientHeight };
    const { left, top, width } = placeCard(a, { preferredWidth: CARD_WIDTH, minWidth: CARD_MIN_WIDTH, heightFor }, viewport);
    host.style.width = `${width}px`;
    host.style.left = `${left}px`;
    host.style.top = `${top}px`;
  }

  function schedulePosition() {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(position);
  }

  function hide() {
    if (!host.isConnected) return;
    host.remove();
    anchor = null;
    window.removeEventListener("scroll", schedulePosition, true);
    window.removeEventListener("resize", schedulePosition);
    onHide();
  }

  return {
    /** Renders the state; when getAnchor is given, the card follows that rect. */
    render(state: PanelState, getAnchor?: () => AnchorRect | null) {
      const next = renderPanelBody(state, hide, actions);
      if (body) body.replaceWith(next);
      else shadow.append(next);
      body = next;
      if (getAnchor) anchor = getAnchor;
      if (!host.isConnected) {
        document.body.append(host);
        // Capture catches scrolling inside MyPlan's own scroll containers too.
        window.addEventListener("scroll", schedulePosition, { capture: true, passive: true });
        window.addEventListener("resize", schedulePosition, { passive: true });
      }
      position();
    },
    hide,
    contains: (el: Node) => host.contains(el),
    isOpen: () => host.isConnected,
  };
}
