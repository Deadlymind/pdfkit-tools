// The frame of the crop tool: how much is cut off at each side, in points of the page as it is shown.
import type { Box, Size } from "@/engine/frame";
import type { Shares } from "@/engine/ink";

export type Inset = { left: number; top: number; right: number; bottom: number };
export const sides = ["left", "top", "right", "bottom"] as const;
export type SideName = (typeof sides)[number];
export const none: Inset = { left: 0, top: 0, right: 0, bottom: 0 };

/** "sides" has one frame for the right-hand pages, which are the odd ones, and one for the left-hand pages. */
export type Same = "all" | "sides" | "each";
/** The smallest page that is left over. */
const least = 24;

/** Never more than the page has. */
export function kept({ left, top, right, bottom }: Inset, { width, height }: Size): Inset {
  const pair = (one: number, two: number, whole: number): [number, number] => {
    const [a, b] = [Math.max(0, one), Math.max(0, two)];
    const most = Math.max(0, whole - least);
    return a + b <= most ? [a, b] : [(a / (a + b)) * most, (b / (a + b)) * most];
  };
  const [l, r] = pair(left, right, width);
  const [t, b] = pair(top, bottom, height);
  return { left: l, top: t, right: r, bottom: b };
}

/** White around the ink, less the white that should stay. */
export const insetOf = (ink: Shares, { width, height }: Size, white: number): Inset => {
  const less = (value: number) => Math.max(0, value - white);
  return { left: less(ink.left * width), top: less(ink.top * height), right: less((1 - ink.right) * width), bottom: less((1 - ink.bottom) * height) };
};

const least4 = (all: readonly Inset[]): Inset => (all.length ? { left: Math.min(...all.map((one) => one.left)), top: Math.min(...all.map((one) => one.top)), right: Math.min(...all.map((one) => one.right)), bottom: Math.min(...all.map((one) => one.bottom)) } : none);

/** The frames that leave all ink inside. Empty pages follow the others. */
export function framesFor(inks: readonly (Shares | null)[], pages: readonly Size[], same: Same, white: number): Inset[] {
  const own = pages.map((page, index) => (inks[index] ? insetOf(inks[index], page, white) : null));
  const among = (keep: (index: number) => boolean) => least4(own.filter((one, index): one is Inset => one !== null && keep(index)));
  if (same === "all") {
    const one = among(() => true);
    return pages.map(() => one);
  }
  if (same === "sides") {
    const both = [among((index) => index % 2 === 0), among((index) => index % 2 === 1)];
    return pages.map((_, index) => both[index % 2]);
  }
  return own.map((one) => one ?? none);
}

/** What the engine cuts to: points from the lower left corner. Null for a page that stays as it is. */
export function boxOf(inset: Inset, page: Size): Box | null {
  const { left, top, right, bottom } = kept(inset, page);
  if (Math.max(left, top, right, bottom) < 0.05) return null;
  return { x: left, y: bottom, width: page.width - left - right, height: page.height - top - bottom };
}

/** Moves an edge, two edges at a corner, or the whole frame when no edge is named. */
export function pulled(inset: Inset, edges: readonly SideName[], x: number, y: number, page: Size): Inset {
  if (!edges.length) {
    const dx = Math.max(-inset.left, Math.min(inset.right, x));
    const dy = Math.max(-inset.top, Math.min(inset.bottom, y));
    return { left: inset.left + dx, right: inset.right - dx, top: inset.top + dy, bottom: inset.bottom - dy };
  }
  const next = { ...inset };
  for (const edge of edges) {
    if (edge === "left") next.left = Math.max(0, Math.min(page.width - inset.right - least, inset.left + x));
    if (edge === "right") next.right = Math.max(0, Math.min(page.width - inset.left - least, inset.right - x));
    if (edge === "top") next.top = Math.max(0, Math.min(page.height - inset.bottom - least, inset.top + y));
    if (edge === "bottom") next.bottom = Math.max(0, Math.min(page.height - inset.top - least, inset.bottom - y));
  }
  return next;
}
