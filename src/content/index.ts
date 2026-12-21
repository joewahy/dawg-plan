import { sendRequest } from "../shared/messages";
import { parseInstructorName } from "../shared/names";
import { contextFor, type CourseContext } from "./myplan";
import { createPanel, type PanelState } from "./panel";
import type { AnchorRect } from "./position";

const SHOW_DELAY = 300;
const HIDE_DELAY = 400;

let currentRow: Element | null = null;
let request = 0;
let state: PanelState | null = null;
let showTimer: number | undefined;
let hideTimer: number | undefined;
let updateCurrent: ((patch: Partial<PanelState>) => void) | null = null;

const panel = createPanel(
  () => {
    currentRow = null;
    request++;
  },
  { onSignIn: signIn },
);

function errorMessage(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

// Rightmost edge among the row's ancestors that don't span the whole viewport,
// i.e. MyPlan's centered white content column. The card sits in the margin past it.
function contentRight(row: Element, rowRight: number): number {
  const viewportWidth = document.documentElement.clientWidth;
  let right = rowRight;
  for (let el = row.parentElement; el && el !== document.body; el = el.parentElement) {
    const r = el.getBoundingClientRect();
    if (r.width > 0 && r.right < viewportWidth - 1) right = Math.max(right, r.right);
  }
  return right;
}

function anchorFor(row: Element): () => AnchorRect | null {
  return () => {
    if (!row.isConnected) return null;
    const r = row.getBoundingClientRect();
    return { left: r.left, right: r.right, top: r.top, bottom: r.bottom, outerRight: contentRight(row, r.right) };
  };
}

function show(ctx: CourseContext) {
  clearTimeout(hideTimer);
  if (ctx.row === currentRow) return;
  currentRow = ctx.row;
  const id = ++request;

  const instructor = ctx.instructor ? parseInstructorName(ctx.instructor) : null;
  state = {
    course: ctx.course,
    rawInstructor: ctx.instructor,
    instructor,
    gpa: ctx.course ? { status: "loading" } : null,
    rmp: instructor ? { status: "loading" } : null,
  };
  panel.render(state, anchorFor(ctx.row));

  const update = (patch: Partial<PanelState>) => {
    if (id !== request || !state) return;
    state = { ...state, ...patch };
    panel.render(state);
  };
  updateCurrent = update;

  if (ctx.course) {
    sendRequest({ type: "gpa", course: ctx.course }).then(
      (gpa) => update({ gpa }),
      (err) => update({ gpa: { status: "error", message: errorMessage(err) } }),
    );
  }
  if (instructor && ctx.instructor) {
    sendRequest({ type: "rmp", instructor: ctx.instructor }).then(
      (rmp) => update({ rmp }),
      (err) => update({ rmp: { status: "error", message: errorMessage(err) } }),
    );
  }
}

function signIn() {
  const course = state?.course;
  const update = updateCurrent;
  if (!course || !update) return;
  update({ gpa: { status: "signing-in" } });
  sendRequest({ type: "dawgpath-signin", course }).then(
    (gpa) => update({ gpa }),
    (err) => update({ gpa: { status: "error", message: errorMessage(err) } }),
  );
}

function scheduleHide() {
  clearTimeout(hideTimer);
  if (panel.isOpen()) hideTimer = window.setTimeout(panel.hide, HIDE_DELAY);
}

function trigger(target: Element, delay: number) {
  clearTimeout(showTimer);
  showTimer = window.setTimeout(() => {
    try {
      const ctx = contextFor(target);
      if (ctx) show(ctx);
    } catch (err) {
      console.warn("[Dawg Plan]", err);
    }
  }, delay);
}

// Delegated listeners keep working when MyPlan re-renders its SPA views.
document.addEventListener(
  "mouseover",
  (e) => {
    const target = e.target;
    if (!(target instanceof Element)) return;
    // Pointer on the card or still on the same row: keep the card open.
    if (panel.contains(target) || currentRow?.contains(target)) {
      clearTimeout(hideTimer);
      clearTimeout(showTimer);
      return;
    }
    scheduleHide();
    trigger(target, SHOW_DELAY);
  },
  { passive: true },
);

document.addEventListener(
  "mouseout",
  (e) => {
    if (!e.relatedTarget) {
      clearTimeout(showTimer);
      scheduleHide();
    }
  },
  { passive: true },
);

document.addEventListener(
  "click",
  (e) => {
    if (e.target instanceof Element && !panel.contains(e.target)) trigger(e.target, 0);
  },
  { passive: true },
);

document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") panel.hide();
});
