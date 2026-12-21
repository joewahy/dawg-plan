import { extensionAlive } from "../shared/messages";
import { loadCard, type Card } from "./card";
import { parseCourseCode } from "./myplan";
import { createPanel, type Panel } from "./panel";

const clean = (s: string | null | undefined) => (s ?? "").replace(/\s+/g, " ").trim();

/** True while MyPlan shows a course page (#/courses/MATH%20124). */
export const onCoursePage = (doc: Document = document) => !!doc.querySelector("main .cdpCourseDetails");

/**
 * Where the card goes on a course page: the Course Overview list (<dl>, ending
 * with Overlapping Courses), or its heading if the list is missing; and the
 * page's course code. Verified against test/fixtures/myplan-course-math124.html.
 */
export function courseOverview(doc: Document = document): { course: string; anchor: Element } | null {
  const heading = [...doc.querySelectorAll("main .cdpCourseDetails h2")].find((h) => clean(h.textContent) === "Course Overview");
  const course = parseCourseCode(clean(doc.querySelector("main h1")?.textContent));
  if (!heading || !course) return null;
  return { course, anchor: heading.parentElement?.querySelector(":scope > dl") ?? heading };
}

/**
 * Shows the course card (DawgPath GPA and COI, lecture instructors with their
 * RateMyProfessor ratings) at the bottom of a course page's Course Overview,
 * open without hovering. MyPlan is a single-page app, so a MutationObserver
 * follows it between courses. It has no × and stays open while the course
 * page is shown.
 */
export function startCoursePage(): () => void {
  let open: { course: string; anchor: Element; panel: Panel; card: Card } | null = null;

  function close() {
    open?.card.cancel();
    open?.panel.destroy();
    open = null;
  }

  function sync() {
    const page = courseOverview();
    if (open && (open.course !== page?.course || open.anchor !== page?.anchor || !open.anchor.isConnected)) close();
    if (!page || open) return;
    // Orphaned by an extension reload: the reloaded tab gets the new script.
    if (!extensionAlive()) return stop();

    const { course, anchor } = page;
    let card: Card;
    const panel = createPanel(
      undefined,
      { onSignIn: () => void card.signIn() },
      // The list's last item already ends with a 1rem margin; leave room before
      // Course Sections. The overview list is a Bootstrap .row (-12 px side
      // margins), so a 12 px inset lines the card up with MyPlan's headings.
      { spacing: { above: 4, below: 24 }, closable: false, look: "section", inset: 12, distribution: true },
    );
    card = loadCard({ course, instructor: null, section: null, row: anchor }, (state) => panel.render(state));
    panel.render(card.state, anchor);
    open = { course, anchor, panel, card };
  }

  let timer: ReturnType<typeof setTimeout> | undefined;
  const mutations = new MutationObserver(() => {
    clearTimeout(timer);
    timer = setTimeout(sync, 200);
  });
  mutations.observe(document.body, { childList: true, subtree: true });
  sync();

  function stop() {
    mutations.disconnect();
    clearTimeout(timer);
    close();
  }
  return stop;
}
