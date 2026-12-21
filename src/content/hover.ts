import { extensionAlive } from "../shared/messages";
import { loadCard, type Card } from "./card";
import { contextFor, type CourseContext } from "./myplan";
import { createPanel } from "./panel";

const SHOW_DELAY = 300;
const HIDE_DELAY = 150;

/**
 * Opens one card under the row the pointer rests on. skip(row) lets Always
 * mode keep its own cards. Returns a function that stops listening.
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

  const panel = createPanel(
    () => {
      card?.cancel();
      card = null;
      currentRow = null;
      pointerMoved = false;
    },
    { onSignIn: () => void card?.signIn() },
    { scrollToFit: true, floating: true },
  );

  function show(ctx: CourseContext) {
    clearTimeout(hideTimer);
    if (ctx.row === currentRow) return;
    card?.cancel();
    currentRow = ctx.row;
    card = loadCard(ctx, (state) => panel.render(state));
    panel.render(card.state, ctx.row);
    pointerMoved = false;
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
        if (ctx && !skip(ctx.row)) show(ctx);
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
  }
  return stop;
}
