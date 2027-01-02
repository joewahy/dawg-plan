import { extensionAlive } from "../shared/messages";
import { loadCard, type Card } from "./card";
import { contextFor, inCalendar, type CourseContext } from "./myplan";
import { createPanel, type Panel } from "./panel";

const SHOW_DELAY = 300;
const HIDE_DELAY = 150;

/**
 * The academic year plan lays courses out as boxes in quarter columns, where a
 * card cannot open inline without overlapping them.
 */
const onPlanPage = () => [...document.querySelectorAll("h1, h2, h3")].some((h) => /^\s*Academic Year \d{4}/.test(h.textContent ?? ""));

const SECTION_TITLE = /^\s*(Registered Courses|Planned|Backup)\b/;

/**
 * Whether the row is in a quarter page's Registered Courses sidebar, which is
 * too narrow to keep a card open in. The nearest ancestor with a section title
 * decides, so Planned and Backup rows don't count.
 */
function inRegisteredCourses(row: Element): boolean {
  for (let el = row.parentElement; el; el = el.parentElement) {
    const titles = [...el.querySelectorAll("h1, h2, h3, h4, h5, h6, [role='heading']")]
      .map((h) => SECTION_TITLE.exec(h.textContent ?? "")?.[1])
      .filter(Boolean);
    if (titles.length) return titles.every((t) => t === "Registered Courses");
  }
  return false;
}

/**
 * Opens one card under the row the pointer rests on. skip(row) lets Always
 * mode keep its own cards. "Keep open" pins the card inline under its row
 * until closed, and hover carries on with a new card. Returns a function that
 * stops listening.
 */
export function startHover(skip: (row: Element) => boolean = () => false): () => void {
  const listeners = new AbortController();
  const opts = { passive: true, signal: listeners.signal };
  let currentRow: Element | null = null;
  let card: Card | null = null;
  let showTimer: number | undefined;
  let hideTimer: number | undefined;
  let lastScroll = 0;
  let pointerMoved = true;
  const pinned = new Map<Element, { panel: Panel; card: Card }>();

  const newPanel = () =>
    createPanel(
      () => {
        card?.cancel();
        card = null;
        currentRow = null;
        pointerMoved = false;
      },
      {
        onSignIn: () => void card?.signIn(),
        // Read at each draw: MyPlan changes pages without reloading.
        get onPin() {
          const noRoom = onPlanPage() || (currentRow && (inRegisteredCourses(currentRow) || inCalendar(currentRow)));
          return noRoom ? undefined : pin;
        },
      },
      { scrollToFit: true, floating: true, look: "soft" },
    );
  let panel = newPanel();

  function show(ctx: CourseContext) {
    clearTimeout(hideTimer);
    if (ctx.row === currentRow) return;
    card?.cancel();
    currentRow = ctx.row;
    const target = panel;
    card = loadCard(ctx, (state) => target.render(state));
    panel.render(card.state, ctx.row);
    pointerMoved = false;
  }

  // Hands the open card and its lookups over to the pinned set.
  function pin() {
    if (!card || !currentRow) return;
    clearTimeout(showTimer);
    clearTimeout(hideTimer);
    for (const [row, p] of pinned) if (!row.isConnected) (p.card.cancel(), pinned.delete(row));
    const row = currentRow;
    const kept = { panel, card };
    pinned.set(row, kept);
    kept.panel.pin(
      () => {
        kept.card.cancel();
        pinned.delete(row);
      },
      { onSignIn: () => void kept.card.signIn() },
    );
    card = null;
    currentRow = null;
    // The rows below slide down under a still cursor.
    pointerMoved = false;
    panel = newPanel();
  }

  function scheduleHide() {
    clearTimeout(hideTimer);
    if (panel.isOpen()) hideTimer = window.setTimeout(panel.hide, HIDE_DELAY);
  }

  function trigger(target: Element, delay: number) {
    clearTimeout(showTimer);
    showTimer = window.setTimeout(() => {
      // Rows move under a still cursor while scrolling; don't open cards for them.
      if (Date.now() - lastScroll < SHOW_DELAY) return trigger(target, SHOW_DELAY);
      // Orphaned by an extension reload: the reloaded tab gets the new script.
      if (!extensionAlive()) return stop();
      try {
        const ctx = contextFor(target);
        if (ctx && !skip(ctx.row) && !pinned.has(ctx.row)) show(ctx);
        else if (ctx) scheduleHide();
      } catch (err) {
        console.warn("[Dawg Plan]", err);
      }
    }, delay);
  }

  function onPointerOver(target: EventTarget | null) {
    if (!(target instanceof Element)) return;
    // Pointer on the card or still on the same row: keep the card open.
    if (panel.contains(target) || currentRow?.contains(target)) {
      clearTimeout(hideTimer);
      clearTimeout(showTimer);
      return;
    }
    scheduleHide();
    trigger(target, SHOW_DELAY);
  }

  // Delegated listeners keep working when MyPlan re-renders its SPA views.
  // Opening or closing a card moves the rows below it, which fires mouseover on
  // whatever slid under a still cursor; those are ignored until the mouse moves.
  document.addEventListener("mouseover", (e) => pointerMoved && onPointerOver(e.target), opts);
  document.addEventListener(
    "mousemove",
    (e) => {
      if (pointerMoved) return;
      pointerMoved = true;
      onPointerOver(e.target);
    },
    opts,
  );
  document.addEventListener(
    "mouseout",
    (e) => {
      if (!e.relatedTarget) {
        clearTimeout(showTimer);
        scheduleHide();
      }
    },
    opts,
  );
  document.addEventListener(
    "click",
    (e) => {
      if (e.target instanceof Element && !panel.contains(e.target)) trigger(e.target, 0);
    },
    opts,
  );
  window.addEventListener("scroll", () => (lastScroll = Date.now()), { ...opts, capture: true });
  document.addEventListener("keydown", (e) => e.key === "Escape" && panel.hide(), { signal: listeners.signal });

  function stop() {
    listeners.abort();
    clearTimeout(showTimer);
    clearTimeout(hideTimer);
    card?.cancel();
    panel.destroy();
    for (const p of pinned.values()) {
      p.card.cancel();
      p.panel.destroy();
    }
    pinned.clear();
  }
  return stop;
}
