export interface AnchorRect {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

export interface Size {
  width: number;
  height: number;
}

/** Puts the card right of the anchor, else left of it, else against the viewport's right edge. */
export function placeCard(anchor: AnchorRect, card: Size, viewport: Size, gap = 12, margin = 8) {
  let left = anchor.right + gap;
  if (left + card.width > viewport.width - margin) {
    const leftSide = anchor.left - gap - card.width;
    left = leftSide >= margin ? leftSide : viewport.width - margin - card.width;
  }
  left = Math.max(margin, left);
  const top = Math.max(margin, Math.min(anchor.top, viewport.height - margin - card.height));
  return { left, top };
}
