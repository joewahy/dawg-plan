import { describe, expect, it } from "vitest";
import { placeCard } from "../src/content/position";

const card = { width: 300, height: 150 };
const viewport = { width: 1400, height: 800 };

describe("placeCard", () => {
  it("places the card right of the anchor, aligned to its top", () => {
    expect(placeCard({ left: 500, right: 620, top: 300, bottom: 340 }, card, viewport)).toEqual({ left: 632, top: 300 });
  });

  it("flips to the left when there is no room on the right", () => {
    expect(placeCard({ left: 1000, right: 1200, top: 300, bottom: 340 }, card, viewport)).toEqual({ left: 688, top: 300 });
  });

  it("pins to the right edge when neither side fits", () => {
    expect(placeCard({ left: 100, right: 1300, top: 300, bottom: 340 }, card, viewport)).toEqual({ left: 1092, top: 300 });
  });

  it("shifts up to stay inside the viewport near the bottom", () => {
    expect(placeCard({ left: 500, right: 620, top: 750, bottom: 790 }, card, viewport).top).toBe(642);
  });

  it("never goes above the top margin", () => {
    expect(placeCard({ left: 500, right: 620, top: -40, bottom: 10 }, card, viewport).top).toBe(8);
  });
});
