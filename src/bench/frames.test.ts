import { describe, expect, it } from "vitest";
import { boxOf, framesFor, type Inset, insetOf, kept, none, pulled } from "./frames";

const a4 = { width: 600, height: 800 };
const rounded = (inset: Inset) => Object.fromEntries(Object.entries(inset).map(([side, value]) => [side, Math.round(value * 100) / 100]));

describe("frames for cropping", () => {
  it("turns ink into what can be cut off, and leaves some white", () => {
    // Ink from 60 to 540 across and from 80 to 600 down.
    const ink = { left: 0.1, top: 0.1, right: 0.9, bottom: 0.75 };
    expect(rounded(insetOf(ink, a4, 0))).toEqual({ left: 60, top: 80, right: 60, bottom: 200 });
    expect(rounded(insetOf(ink, a4, 10))).toEqual({ left: 50, top: 70, right: 50, bottom: 190 });
    expect(rounded(insetOf({ left: 0, top: 0, right: 1, bottom: 1 }, a4, 10))).toEqual({ ...none });
  });
  it("finds one frame for all pages that cuts into none of them", () => {
    const inks = [
      { left: 0.1, top: 0.2, right: 0.8, bottom: 0.9 },
      { left: 0.3, top: 0.05, right: 0.95, bottom: 0.7 },
      null,
    ];
    const pages = [a4, a4, a4];
    expect(framesFor(inks, pages, "all", 0).map(rounded)).toEqual([1, 2, 3].map(() => ({ left: 60, top: 40, right: 30, bottom: 80 })));
    expect(framesFor(inks, pages, "sides", 0).map(rounded)).toEqual([
      { left: 60, top: 160, right: 120, bottom: 80 },
      { left: 180, top: 40, right: 30, bottom: 240 },
      { left: 60, top: 160, right: 120, bottom: 80 },
    ]);
    // An empty page has nothing to go by and stays as it is.
    expect(framesFor(inks, pages, "each", 0).map(rounded)[2]).toEqual({ ...none });
  });
  it("counts from the lower left corner for the engine, and leaves whole pages alone", () => {
    expect(boxOf({ left: 60, top: 80, right: 40, bottom: 200 }, a4)).toEqual({ x: 60, y: 200, width: 500, height: 520 });
    expect(boxOf(none, a4)).toBeNull();
  });
  it("always leaves something of a small page", () => {
    const { left, right, top, bottom } = kept({ left: 400, top: 10, right: 400, bottom: 10 }, { width: 200, height: 100 });
    expect(200 - left - right).toBeCloseTo(24, 6);
    expect([top, bottom]).toEqual([10, 10]);
  });
  it("moves edges, corners and the whole frame, but not out of the page", () => {
    const start = { left: 50, top: 60, right: 70, bottom: 80 };
    expect(pulled(start, ["left"], 25, 99, a4)).toEqual({ ...start, left: 75 });
    expect(pulled(start, ["right", "bottom"], -10, 20, a4)).toEqual({ ...start, right: 80, bottom: 60 });
    expect(pulled(start, ["left"], -500, 0, a4)).toEqual({ ...start, left: 0 });
    expect(pulled(start, ["left"], 5000, 0, a4).left).toBe(600 - 70 - 24);
    // The size stays the same when all of it moves, also at the edge of the page.
    expect(pulled(start, [], 500, -500, a4)).toEqual({ left: 120, top: 0, right: 0, bottom: 140 });
  });
});
