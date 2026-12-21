import type { GpaInfo, RmpRating, SourceResult } from "../shared/messages";
import type { ParsedName } from "../shared/names";
import css from "./panel.css?inline";
import { placeCard, type AnchorRect } from "./position";

export type Loadable<T> = { status: "loading" } | SourceResult<T>;

export interface PanelState {
  course: string | null;
  rawInstructor: string | null;
  instructor: ParsedName | null;
  gpa: Loadable<GpaInfo> | null;
  rmp: Loadable<RmpRating> | null;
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

export function rmpSearchUrl(name: string): string {
  return `https://www.ratemyprofessors.com/search/professors/1530?q=${encodeURIComponent(name)}`;
}

export function webSearchUrl(name: string): string {
  return `https://www.google.com/search?q=${encodeURIComponent(`"${name}" site:washington.edu`)}`;
}

function renderGpa(gpa: Loadable<GpaInfo>): HTMLElement {
  switch (gpa.status) {
    case "loading":
      return status("Loading…");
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
    case "unavailable":
      return status(`${gpa.reason} `, "muted", link("Open DawgPath", DAWGPATH_URL));
    case "error":
      return status(`Couldn't load GPA: ${gpa.message}`, "error");
  }
}

function renderRmp(rmp: Loadable<RmpRating>, name: ParsedName): HTMLElement {
  switch (rmp.status) {
    case "loading":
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

function section(title: string, body: HTMLElement): HTMLElement {
  return h("section", {}, h("h3", { text: title }), body);
}

export function renderPanelBody(state: PanelState, onClose: () => void): HTMLElement {
  const close = h("button", { className: "close", text: "×" });
  close.setAttribute("aria-label", "Close Dawg Plan panel");
  close.addEventListener("click", onClose);

  const title = [state.course, state.instructor?.display ?? state.rawInstructor].filter(Boolean).join(" · ");
  const root = h("div", { className: "panel" }, h("header", {}, h("h2", { text: title || "Dawg Plan" }), close));

  if (state.gpa) root.append(section("Average GPA", renderGpa(state.gpa)));
  if (state.instructor) {
    if (state.rmp) root.append(section("RateMyProfessor", renderRmp(state.rmp, state.instructor)));
    root.append(
      section(
        "Instructor",
        h("p", {}, link("Search UW sites", webSearchUrl(state.instructor.display)), document.createTextNode(" · "), link("UW Directory", "https://directory.uw.edu/")),
      ),
    );
  } else if (state.rawInstructor === null) {
    root.append(status("No instructor listed."));
  }
  return root;
}

export function createPanel(onHide: () => void = () => {}) {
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
    if (!a || a.bottom < 0 || a.top > window.innerHeight) {
      hide();
      return;
    }
    const { width, height } = host.getBoundingClientRect();
    const { left, top } = placeCard(a, { width, height }, { width: window.innerWidth, height: window.innerHeight });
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
      const next = renderPanelBody(state, hide);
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
