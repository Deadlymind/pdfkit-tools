// Choosing pages: one by one, everything between two, or as text.
import { formatPageSelection, parsePageOrder, parsePageSelection } from "@/engine/ranges";
import { type Say, troubleOf } from "@/engine/say";

/** `from` is the page that was pressed before, for a click with Shift. */
export function pressed(picked: readonly number[], page: number, from: number | null, range: boolean): number[] {
  const set = new Set(picked);
  if (range && from !== null && from !== page) {
    for (let one = Math.min(from, page); one <= Math.max(from, page); one += 1) set.add(one);
  } else if (set.has(page)) set.delete(page);
  else set.add(page);
  return [...set].sort((a, b) => a - b);
}
export const everything = (count: number): number[] => Array.from({ length: count }, (_, page) => page);
export const others = (picked: readonly number[], count: number): number[] => everything(count).filter((page) => !picked.includes(page));
/** Page 1 is odd, although it is counted from 0 here. */
export const odd = (count: number): number[] => everything(count).filter((page) => page % 2 === 0);
export const even = (count: number): number[] => everything(count).filter((page) => page % 2 === 1);

/** Which pages a tool works on: all, or those that are written down. */
export type Scope = { all: boolean; text: string };
export const everyPage: Scope = { all: true, text: "" };
/** Written down again after pages were clicked. */
export const scopeOf = (pages: readonly number[], count: number): Scope => (pages.length === count ? everyPage : { all: false, text: formatPageSelection(pages) });
/** With `ordered` they come in the order in which they were typed. */
export function pagesOf({ all, text }: Scope, count: number, ordered = false): { pages: number[]; trouble?: Say } {
  if (all) return { pages: everything(count) };
  try {
    return { pages: (ordered ? parsePageOrder : parsePageSelection)(text, count) };
  } catch (error) {
    return { pages: [], trouble: troubleOf(error) };
  }
}
