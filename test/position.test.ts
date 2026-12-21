import { describe, expect, it } from "vitest";
import { placeCard } from "../src/content/position";

const card = { preferredWidth: 300, minWidth: 220, heightFor: () => 150 };
const viewport = { width: 1400, height: 800 };
const row = (top: number, right: number, outerRight?: number) => ({ left: 80, right, top, bottom: top + 50, outerRight });

describe("placeCard", () => {
  it("places the card right of the page content area, aligned to the row top", () => {
    expect(placeCard(row(300, 1000, 1020), card, viewport)).toEqual({ left: 1028, top: 300, width: 300 });
  });

  it("uses the row edge when there is no content area", () => {
    expect(placeCard(row(300, 1000), card, viewport)).toEqual({ left: 1008, top: 300, width: 300 });
  });

  it("shrinks the card to fit a narrow margin", () => {
    expect(placeCard(row(300, 1100, 1140), card, viewport)).toEqual({ left: 1148, top: 300, width: 244 });
  });

  it("measures height at the shrunk width", () => {
    const heightFor = (w: number) => (w < 300 ? 400 : 150);
    expect(placeCard(row(700, 1100, 1140), { ...card, heightFor }, viewport).top).toBe(392);
  });

  it("goes below the row, right-aligned, when the margin is narrower than minWidth", () => {
    expect(placeCard(row(300, 1250, 1300), card, viewport)).toEqual({ left: 950, top: 358, width: 300 });
  });

  it("goes above the row when there is no room below either", () => {
    expect(placeCard(row(700, 1250, 1300), card, viewport)).toEqual({ left: 950, top: 542, width: 300 });
  });

  it("keeps the card inside the viewport when the row is wider than it", () => {
    expect(placeCard(row(300, 1600), card, viewport).left).toBe(1092);
  });

  it("never goes above the top margin", () => {
    expect(placeCard(row(-40, 900), card, viewport).top).toBe(8);
  });
});
