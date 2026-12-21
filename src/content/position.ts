export interface AnchorRect {
  left: number;
  right: number;
  top: number;
  bottom: number;
  /** Right edge of the page's content area around the row (MyPlan's white column). */
  outerRight?: number;
}

export interface Size {
  width: number;
  height: number;
}

export interface CardSize {
  preferredWidth: number;
  minWidth: number;
  /** Height of the card when rendered at this width. */
  heightFor: (width: number) => number;
}

/**
 * Puts the card in the margin right of the page's content area, shrinking it
 * down to minWidth to fit. If the margin is too narrow, it goes below the row
 * (else above), right-aligned with the row, so the hovered row stays visible.
 */
export function placeCard(row: AnchorRect, card: CardSize, viewport: Size, gap = 8, margin = 8) {
  const clamp = (v: number, max: number) => Math.max(margin, Math.min(v, max - margin));

  const sideLeft = (row.outerRight ?? row.right) + gap;
  const sideSpace = viewport.width - margin - sideLeft;
  if (sideSpace >= card.minWidth) {
    const width = Math.min(card.preferredWidth, sideSpace);
    const height = card.heightFor(width);
    return { left: sideLeft, top: clamp(row.top, viewport.height - height), width };
  }

  const width = Math.min(card.preferredWidth, viewport.width - 2 * margin);
  const height = card.heightFor(width);
  const left = clamp(Math.min(row.right, viewport.width - margin) - width, viewport.width - width);
  if (row.bottom + gap + height <= viewport.height - margin) return { left, top: row.bottom + gap, width };
  if (row.top - gap - height >= margin) return { left, top: row.top - gap - height, width };
  return { left, top: clamp(row.bottom + gap, viewport.height - height), width };
}
