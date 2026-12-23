// How pages are put into parts and into order.
import type { PageRange } from "@/engine/ranges";

/** Every part begins with a bookmark. What comes before the first one is a part of its own. */
export function chapterParts(pages: readonly number[], count: number): PageRange[] {
  const starts = [...new Set([0, ...pages])].filter((page) => page < count).sort((a, b) => a - b);
  return starts.map((start, index) => ({ start, end: (starts[index + 1] ?? count) - 1 }));
}
/** The parts after a cut behind a page was made, or taken back. Pages that belonged to no part come along again. */
export function cutBehind(parts: readonly PageRange[], page: number, count: number): PageRange[] {
  const cuts = new Set(parts.flatMap(({ start, end }) => [start - 1, end]).filter((at) => at >= 0 && at < count - 1));
  if (!cuts.delete(page)) cuts.add(page);
  const ends = [...cuts].sort((a, b) => a - b);
  return [...ends, count - 1].map((end, index) => ({ start: index ? ends[index - 1] + 1 : 0, end }));
}

/** Fronts first and backs behind them, sorted into 1, 2, 3 again. */
export function interleaved(order: readonly number[], backwards: boolean): number[] {
  const half = Math.ceil(order.length / 2);
  const fronts = order.slice(0, half);
  const backs = order.slice(half);
  if (backwards) backs.reverse();
  return fronts.flatMap((front, index) => (index < backs.length ? [front, backs[index]] : [front]));
}

/** Whether these stand next to each other, without anything between them. */
export function isTogether(keys: readonly string[], some: readonly string[]): boolean {
  const from = keys.indexOf(some[0]);
  return some.every((key, index) => keys[from + index] === key);
}
