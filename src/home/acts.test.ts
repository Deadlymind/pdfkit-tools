import { describe, expect, it } from "vitest";
import { slugs } from "@/tools/list";
import { actOf, shown, widthOf } from "./acts";

const a5 = { width: 420, height: 595 };
const wide = { width: 842, height: 595 };
const known = { sideways: [{ page: 4, turn: 90 }], chapters: [1, 2, 4, 5, 7] };
const nothing = { sideways: [], chapters: [] };

describe("what the pages on the home page do", () => {
  const files: [string, { width: number; height: number }[]][] = [
    ["the sample", Array.from({ length: 8 }, () => a5)],
    ["one page", [a5]],
    ["three pages", [a5, wide, a5]],
    ["five pages", [a5, a5, a5, a5, a5]],
    ["many pages", Array.from({ length: 300 }, () => wide)],
  ];
  it.each(files)("stays on the desk with %s, whatever the tool", (_, looks) => {
    for (const tool of [null, ...slugs]) {
      for (const facts of [known, nothing]) {
        const { poses, guest = [] } = actOf(tool, looks, facts);
        expect(poses, String(tool)).toHaveLength(Math.min(shown, looks.length));
        [...poses, ...guest].forEach(({ x, y, scale, turn }, page) => {
          const look = looks[page] ?? a5;
          const half = { x: (widthOf(look) * scale) / 2, y: (widthOf(look) * (look.height / look.width) * scale) / 2 };
          const [across, up] = Math.abs(turn) % 180 === 90 ? [half.y, half.x] : [half.x, half.y];
          expect(x - across, `${tool} ${page} left`).toBeGreaterThan(-1);
          expect(x + across, `${tool} ${page} right`).toBeLessThan(101);
          expect(y - up, `${tool} ${page} top`).toBeGreaterThan(-1);
          expect(y + up, `${tool} ${page} foot`).toBeLessThan(63);
        });
      }
    }
  });
  it("turns the page that lies on its side, and only that one", () => {
    const { poses } = actOf("rotate-pdf", files[0][1], known);
    expect(poses.map(({ turn }) => Math.abs(turn) > 45)).toEqual([false, false, false, false, true, false, false, false]);
  });
  it("makes a page that lay on its side as large as those that always stood", () => {
    const looks = [a5, { width: a5.height, height: a5.width }, a5];
    const { poses } = actOf("rotate-pdf", looks, { sideways: [{ page: 1, turn: 90 }], chapters: [] });
    // Turned by a quarter, its height is what was its width.
    expect(widthOf(looks[1]) * poses[1].scale).toBeCloseTo((widthOf(a5) * a5.height) / a5.width, 5);
    // Upside down is as large as upright.
    expect(actOf("rotate-pdf", looks, { sideways: [{ page: 1, turn: 180 }], chapters: [] }).poses[1].scale).toBe(1);
  });
  it("lays the pages of a booklet in the order of the printer: 8 and 1, 2 and 7, 6 and 3, 4 and 5", () => {
    const { poses, lines } = actOf("booklet-pdf", files[0][1], known);
    const pairs = lines?.map(({ x, from, to }) => poses.flatMap((pose, page) => (Math.abs(pose.x - x) < 12 && Math.abs(pose.y - (from + to) / 2) < 1 ? [page + 1] : [])).sort((a, b) => poses[a - 1].x - poses[b - 1].x));
    expect(pairs).toEqual([[8, 1], [2, 7], [6, 3], [4, 5]]);
  });
});
