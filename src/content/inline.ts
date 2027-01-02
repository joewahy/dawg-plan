export const OPEN_MS = 200;

type Prop = "paddingBottom" | "marginBottom";
const CSS_PROP: Record<Prop, string> = { paddingBottom: "padding-bottom", marginBottom: "margin-bottom" };
const EASE = "cubic-bezier(0.2, 0, 0, 1)";

export const reducedMotion = () => window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;

/**
 * Elements whose bottom spacing grows to open room under a row: every cell of
 * a table row (or of a section <tbody>'s last visible row), else the element's
 * bottom margin. Only inline styles are touched, so MyPlan's React DOM is left
 * structurally unchanged.
 */
export function spaceTargets(row: Element): { el: HTMLElement; prop: Prop }[] {
  let tr: HTMLTableRowElement | null = null;
  if (row instanceof HTMLTableSectionElement) tr = [...row.rows].reverse().find((r) => !r.hidden) ?? null;
  else if (row instanceof HTMLTableRowElement) tr = row;
  if (tr) return [...tr.cells].map((el) => ({ el, prop: "paddingBottom" as const }));
  return row instanceof HTMLElement ? [{ el: row, prop: "marginBottom" }] : [];
}

interface Saved {
  el: HTMLElement;
  prop: Prop;
  inline: string;
  transition: string;
  base: number;
}

/** The element drawing the colored bar down a row's left side, if it has one (MyPlan's quarter page). */
export function leftBarOf(row: Element): Element | null {
  const left = row.getBoundingClientRect().left;
  for (const el of [row, ...row.querySelectorAll("*")]) {
    const { borderLeftWidth, borderLeftStyle } = getComputedStyle(el);
    // Thinner borders are boxes and dividers; bars further right belong to badges or buttons.
    if (parseFloat(borderLeftWidth) >= 3 && borderLeftStyle !== "none" && el.getBoundingClientRect().left - left <= 16) return el;
  }
  return null;
}

/** Opens and animates empty space under one row at a time. */
export class RowSpace {
  row: Element | null = null;
  /** Row height before any space was added. */
  baseHeight = 0;
  space = 0;
  private saved: Saved[] = [];
  private restoreTimer: ReturnType<typeof setTimeout> | undefined;

  open(row: Element) {
    this.close(false);
    this.row = row;
    this.baseHeight = row.getBoundingClientRect().height;
    this.space = 0;
    this.saved = spaceTargets(row).map(({ el, prop }) => ({
      el,
      prop,
      inline: el.style[prop],
      transition: el.style.transition,
      base: parseFloat(getComputedStyle(el)[prop]) || 0,
    }));
  }

  set(space: number, animate: boolean) {
    if (space === this.space) return;
    this.space = space;
    const ms = animate && !reducedMotion() ? OPEN_MS : 0;
    for (const s of this.saved) {
      s.el.style.transition = ms ? `${CSS_PROP[s.prop]} ${ms}ms ${EASE}` : s.transition;
      s.el.style[s.prop] = `${s.base + space}px`;
    }
  }

  /** Collapses the space; with animate, inline styles are restored once it has shrunk. */
  close(animate: boolean) {
    clearTimeout(this.restoreTimer);
    const saved = this.saved;
    this.saved = [];
    this.row = null;
    this.space = 0;
    const restore = () => {
      for (const s of saved) {
        s.el.style[s.prop] = s.inline;
        s.el.style.transition = s.transition;
      }
    };
    if (!animate || reducedMotion() || !saved.length) return restore();
    for (const s of saved) {
      s.el.style.transition = `${CSS_PROP[s.prop]} ${OPEN_MS}ms ${EASE}`;
      s.el.style[s.prop] = `${s.base}px`;
    }
    this.restoreTimer = setTimeout(restore, OPEN_MS + 20);
  }
}

export function scrollContainerOf(el: Element): Element {
  for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
    const { overflowY } = getComputedStyle(p);
    if ((overflowY === "auto" || overflowY === "scroll") && p.scrollHeight > p.clientHeight) return p;
  }
  return document.scrollingElement ?? document.documentElement;
}

/**
 * Card box in document coordinates: inside the opened space, inset from the row's
 * sides. A row narrower than widen.minWidth (the DARS audit's tables) gets a
 * wider card, shifted left if needed to stay inside the window.
 */
export function cardBox(
  row: { left: number; top: number; width: number },
  baseHeight: number,
  scroll: { x: number; y: number },
  inset = 8,
  above = 4,
  widen?: { minWidth: number; viewportWidth: number },
) {
  let left = row.left + inset;
  let width = Math.max(0, row.width - 2 * inset);
  if (widen) {
    const wide = Math.min(widen.minWidth, widen.viewportWidth - 2 * inset);
    if (wide > width) {
      width = wide;
      left = Math.max(inset, Math.min(left, widen.viewportWidth - inset - width));
    }
  }
  return { left: left + scroll.x, top: row.top + scroll.y + baseHeight + above, width };
}

const EDGE = 8;

/**
 * How far to scroll down so a card ending at cardBottom (viewport px) fits in
 * the window. Never scrolls the hovered row's top above the window's top edge.
 */
export function scrollToFit(cardBottom: number, rowTop: number, viewportHeight: number): number {
  const overflow = cardBottom + EDGE - viewportHeight;
  if (overflow <= 0) return 0;
  return Math.max(0, Math.min(overflow, rowTop - EDGE));
}

export const SCROLL_MS = 320;
const easeOut = (t: number) => 1 - (1 - t) ** 3;
let scrollAnimation = 0;

// Setting scrollTop honours the page's CSS `scroll-behavior: smooth` (Bootstrap
// sets it on :root), which would turn each frame into a slow browser scroll.
const jumpTo = (container: Element, top: number) => container.scrollTo({ top, behavior: "instant" });

/**
 * Scrolls container down by `by` px with an ease-out over SCROLL_MS. Each frame
 * sets an absolute position, so it keeps up while the opening space is still
 * growing the page. Stops if the user scrolls meanwhile.
 */
export function smoothScrollBy(container: Element, by: number) {
  cancelAnimationFrame(scrollAnimation);
  if (by <= 0) return;
  const start = container.scrollTop;
  if (reducedMotion()) {
    jumpTo(container, start + by);
    return;
  }
  const began = performance.now();
  let expected = start;
  const step = (now: number) => {
    // A different position than we last set means the user scrolled: let them.
    if (Math.abs(container.scrollTop - expected) > 2) return;
    const t = Math.min(1, (now - began) / SCROLL_MS);
    jumpTo(container, start + by * easeOut(t));
    expected = container.scrollTop;
    if (t < 1) scrollAnimation = requestAnimationFrame(step);
  };
  scrollAnimation = requestAnimationFrame(step);
}

type Rgba = [number, number, number, number];

function parseColor(c: string): Rgba | null {
  const m = /rgba?\(([\d.]+),\s*([\d.]+),\s*([\d.]+)(?:,\s*([\d.]+))?\)/.exec(c);
  return m ? [Number(m[1]), Number(m[2]), Number(m[3]), m[4] == null ? 1 : Number(m[4])] : null;
}

/** A huge inset box-shadow is how Bootstrap tables paint striped and hovered rows. */
function insetTint(boxShadow: string): Rgba | null {
  if (!/inset/.test(boxShadow) || !/\b\d{3,}px/.test(boxShadow)) return null;
  return parseColor(boxShadow);
}

/**
 * The color a row shows, from its computed styles innermost first (a cell,
 * the row, then its ancestors): the first opaque background, with any table
 * stripe tint above it laid on top. White when nothing is painted.
 */
export function pickBackground(layers: { backgroundColor: string; boxShadow: string }[]): string {
  let tint: Rgba | null = null;
  let base: Rgba = [255, 255, 255, 1];
  for (const layer of layers) {
    tint ??= insetTint(layer.boxShadow);
    const bg = parseColor(layer.backgroundColor);
    if (bg && bg[3] > 0) {
      base = bg;
      break;
    }
  }
  const [r, g, b] = tint ? base.slice(0, 3).map((v, i) => Math.round(tint[i]! * tint[3] + v * (1 - tint[3]))) : base;
  return `rgb(${r}, ${g}, ${b})`;
}

/** The color behind a row, for a card that floats over the rows below it. */
export function rowBackground(row: Element): string {
  const tr = row instanceof HTMLTableSectionElement ? row.rows[0] : row instanceof HTMLTableRowElement ? row : null;
  const layers: { backgroundColor: string; boxShadow: string }[] = [];
  for (let el: Element | null = tr?.cells[0] ?? row; el; el = el.parentElement) {
    const { backgroundColor, boxShadow } = getComputedStyle(el);
    layers.push({ backgroundColor, boxShadow });
  }
  return pickBackground(layers);
}
