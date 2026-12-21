/**
 * Keeps every open card aligned with its row. Cards are absolutely positioned
 * in the document, so plain page scrolling needs no work. But a card opening,
 * growing or closing moves every row below it, so all cards are re-placed
 * together: first every read, then every write, to avoid layout thrashing.
 */
export interface Placeable {
  /** Reads layout and returns the writes to apply, or null when there is nothing to place. */
  measure(): (() => void) | null;
}

const placeables = new Set<Placeable>();
let frame = 0;
let observing = false;

export function runLayout() {
  cancelAnimationFrame(frame);
  frame = 0;
  const writes = [...placeables].map((p) => p.measure());
  for (const write of writes) write?.();
}

export function scheduleLayout() {
  if (!frame) frame = requestAnimationFrame(runLayout);
}

function observe() {
  if (observing) return;
  observing = true;
  if (typeof ResizeObserver !== "undefined") new ResizeObserver(scheduleLayout).observe(document.documentElement);
  window.addEventListener("resize", scheduleLayout, { passive: true });
  // Scrolling inside one of MyPlan's own containers moves rows but not our cards.
  window.addEventListener("scroll", (e) => e.target !== document && scheduleLayout(), { capture: true, passive: true });
}

export function track(p: Placeable) {
  placeables.add(p);
  observe();
}

export function untrack(p: Placeable) {
  placeables.delete(p);
}
