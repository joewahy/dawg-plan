import { sendRequest } from "../shared/messages";
import { parseInstructorName } from "../shared/names";
import { ALL_SECTIONS, type Sections } from "../shared/settings";
import type { CourseContext } from "./myplan";
import { MAX_LECTURERS, type LecturerRow, type PanelState } from "./panel";

export interface Card {
  readonly state: PanelState;
  /** Runs the DawgPath sign-in flow; resolves true once GPA loaded. */
  signIn(): Promise<boolean>;
  /** Reloads GPA, e.g. after signing in from another card. */
  refreshGpa(): void;
  /** Stops further updates. */
  cancel(): void;
}

function errorMessage(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

/** A course row in the search results: no instructor on the page, so its lectures come from MyPlan. */
export function isCourseRow(ctx: CourseContext): boolean {
  return !!ctx.course && !ctx.instructor && ctx.section == null;
}

let shown: Sections = ALL_SECTIONS;

/** The sections that cards loaded from now on show and look up. */
export function showSections(sections: Sections) {
  shown = sections;
}

/**
 * Builds the card state for a row and starts its lookups. The caller renders
 * card.state first; onUpdate gets every later state until cancel().
 */
export function loadCard(ctx: CourseContext, onUpdate: (state: PanelState) => void): Card {
  let cancelled = false;
  const instructor = ctx.instructor ? parseInstructorName(ctx.instructor) : null;
  const courseRow = isCourseRow(ctx);
  const note = [
    ctx.instructorFrom ? `Instructor of lecture ${ctx.instructorFrom}` : null,
    ctx.otherInstructors?.length ? `Also teaching: ${ctx.otherInstructors.join(", ")}` : null,
  ].filter(Boolean);

  const show = shown;
  const wantsGpa = show.gpa || show.prereqs;
  const wantsLecturers = courseRow && (show.instructors || show.notes);

  let state: PanelState = {
    show,
    course: ctx.course,
    section: ctx.section ?? null,
    rawInstructor: ctx.instructor,
    instructorNote: note.length ? `${note.join(". ")}.` : null,
    instructor,
    gpa: ctx.course && wantsGpa ? { status: "loading" } : null,
    rmp: instructor && show.instructors ? { status: "loading" } : null,
    lecturers: wantsLecturers ? { status: "loading" } : null,
  };

  const update = (patch: Partial<PanelState>) => {
    if (cancelled) return;
    state = { ...state, ...patch };
    onUpdate(state);
  };

  /** One automatic sign-in per card: the first "Sign in" answer starts it without a click. */
  let autoTried = false;

  const signIn = async (auto: boolean): Promise<boolean> => {
    if (!ctx.course) return false;
    update({ gpa: { status: "signing-in" } });
    try {
      const gpa = await sendRequest({ type: "dawgpath-signin", course: ctx.course, auto });
      update({ gpa });
      return gpa.status === "ok";
    } catch (err) {
      update({ gpa: { status: "error", message: errorMessage(err) } });
      return false;
    }
  };

  const loadGpa = () => {
    if (!ctx.course || !wantsGpa) return;
    sendRequest({ type: "gpa", course: ctx.course }).then(
      (gpa) => {
        update({ gpa });
        if (!autoTried && !cancelled && gpa.status === "unavailable" && gpa.signIn) {
          autoTried = true;
          void signIn(true);
        }
      },
      (err) => update({ gpa: { status: "error", message: errorMessage(err) } }),
    );
  };

  const setRating = (index: number, rmp: LecturerRow["rmp"]) => {
    const lecturers = state.lecturers;
    if (lecturers?.status !== "ok") return;
    const rows = lecturers.data.rows.map((row, i) => (i === index ? { ...row, rmp } : row));
    update({ lecturers: { status: "ok", data: { ...lecturers.data, rows } } });
  };

  const loadLecturers = (course: string) => {
    sendRequest({ type: "sections", course }).then(
      (result) => {
        if (result.status !== "ok") return update({ lecturers: result });
        const rows: LecturerRow[] = result.data.instructors.map(({ name, sections }) => {
          const parsed = parseInstructorName(name);
          return { name, display: parsed?.display ?? name, sections, rmp: parsed ? { status: "loading" } : null };
        });
        update({
          lecturers: {
            status: "ok",
            data: { term: result.data.term, rows, unstaffedSections: result.data.unstaffedSections, notes: result.data.notes },
          },
        });
        rows.slice(0, MAX_LECTURERS).forEach((row, i) => {
          if (!row.rmp || cancelled || !show.instructors) return;
          sendRequest({ type: "rmp", instructor: row.name }).then(
            (rmp) => setRating(i, rmp),
            (err) => setRating(i, { status: "error", message: errorMessage(err) }),
          );
        });
      },
      (err) => update({ lecturers: { status: "error", message: errorMessage(err) } }),
    );
  };

  loadGpa();
  if (wantsLecturers && ctx.course) loadLecturers(ctx.course);
  if (instructor && ctx.instructor && show.instructors) {
    sendRequest({ type: "rmp", instructor: ctx.instructor }).then(
      (rmp) => update({ rmp }),
      (err) => update({ rmp: { status: "error", message: errorMessage(err) } }),
    );
  }

  return {
    get state() {
      return state;
    },
    signIn: () => signIn(false),
    refreshGpa() {
      if (!wantsGpa) return;
      update({ gpa: { status: "loading" } });
      loadGpa();
    },
    cancel() {
      cancelled = true;
    },
  };
}

export function needsSignIn(state: PanelState): boolean {
  return state.gpa?.status === "unavailable" && !!state.gpa.signIn;
}
