// What PDF.js finds on a page, as pieces of text on the page as people see it.
import { after, type Matrix } from "./frame";
import type { Piece } from "./reading";

export type Found = { str: string; dir: string; transform: number[]; width: number; height: number; fontName: string };
export type Look = { width: number; height: number; transform: number[]; scale: number };

/** `view` is the viewport of the page at the size it has on paper. */
export function piecesOf(items: readonly (Found | object)[], view: Look): Piece[] {
  return items.flatMap((item) => {
    if (!("str" in item) || !item.str.trim()) return [];
    const [a, b, c, d, x, y] = after(item.transform as unknown as Matrix, view.transform as unknown as Matrix);
    const angle = (Math.round((Math.atan2(b, a) * 180) / Math.PI) + 360) % 360;
    // The height of the letters stands across the direction of the line.
    const size = Math.hypot(c, d) || Math.hypot(a, b);
    return [{ text: item.str, x, y, width: item.width * view.scale, size, angle }];
  });
}
