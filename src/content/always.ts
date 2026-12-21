import { extensionAlive } from "../shared/messages";
import { isCourseRow, loadCard, needsSignIn, type Card } from "./card";
import { contextFor } from "./myplan";
import { createPanel, type Panel } from "./panel";

/** Rows considered for Always mode. Sections on course pages stay on hover. */
const CANDIDATES = "main tr, main li, main [role='row']";
/** Open cards a little before their row scrolls into view. */
const PRELOAD_MARGIN = "600px 0px";

/** Course rows of the search results on the page. */
export function courseRows(doc: Document = document): Element[] {
  const rows: Element[] = [];
  for (const el of doc.querySelectorAll(CANDIDATES)) {
    if (el.closest("thead, .cdpSectionsTable")) continue;
    const ctx = contextFor(el);
    if (ctx?.row === el && isCourseRow(ctx)) rows.push(el);
  }
  return rows;
}

export interface AlwaysMode {
  /** True for rows that have an Always card, so hover leaves them alone. */
  has(row: Element): boolean;
  stop(): void;
}

/**
 * Shows a card under every course row. Cards (and their requests) are created
 * lazily as rows approach the viewport; rows MyPlan adds later are picked up
 * by a MutationObserver. Closing a card with × keeps it closed for that row.
 */
export function startAlways(): AlwaysMode {
  const open = new Map<Element, { panel: Panel; card: Card }>();
  const seen = new WeakSet<Element>();
  const dismissed = new WeakSet<Element>();

  function openCard(row: Element) {
    if (open.has(row) || dismissed.has(row) || !row.isConnected) return;
    // Orphaned by an extension reload: the reloaded tab gets the new script.
    if (!extensionAlive()) return stop();
    const ctx = contextFor(row);
    if (!ctx || ctx.row !== row) return;
    let card: Card;
    const panel = createPanel(
      () => {
        dismissed.add(row);
        card.cancel();
        open.delete(row);
      },
      { onSignIn: () => void signInFrom(card) },
    );
    card = loadCard(ctx, (state) => panel.render(state));
    panel.render(card.state, row);
    open.set(row, { panel, card });
  }

  // Signing in from one card fixes every card that was waiting on DawgPath.
  async function signInFrom(card: Card) {
    if (!(await card.signIn())) return;
    for (const other of open.values()) if (other.card !== card && needsSignIn(other.card.state)) other.card.refreshGpa();
  }

  const intersection =
    typeof IntersectionObserver === "undefined"
      ? null
      : new IntersectionObserver(
          (entries) => {
            for (const entry of entries) {
              if (!entry.isIntersecting) continue;
              intersection?.unobserve(entry.target);
              openCard(entry.target);
            }
          },
          { rootMargin: PRELOAD_MARGIN },
        );

  function scan() {
    for (const [row, { panel, card }] of open) {
      if (row.isConnected) continue;
      card.cancel();
      panel.destroy();
      open.delete(row);
    }
    for (const row of courseRows()) {
      if (seen.has(row)) continue;
      seen.add(row);
      if (intersection) intersection.observe(row);
      else openCard(row);
    }
  }

  let scanTimer: ReturnType<typeof setTimeout> | undefined;
  const mutations = new MutationObserver(() => {
    clearTimeout(scanTimer);
    scanTimer = setTimeout(scan, 200);
  });
  mutations.observe(document.body, { childList: true, subtree: true });
  scan();

  function stop() {
    mutations.disconnect();
    intersection?.disconnect();
    clearTimeout(scanTimer);
    for (const { panel, card } of open.values()) {
      card.cancel();
      panel.destroy();
    }
    open.clear();
  }

  return { has: (row) => open.has(row), stop };
}
