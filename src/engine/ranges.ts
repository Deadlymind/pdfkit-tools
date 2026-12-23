// Page numbers as people write them: "1-3, 5, 8-".
import { plural } from "@/i18n";
import { Trouble } from "./say";

/** From one page to another, both included, counted from 0. */
export type PageRange = { start: number; end: number };

/** Reads "1-3, 5, 8-". "8-" runs to the last page, "-3" starts at the first, "last" and "end" are the last one. */
export function parsePageRanges(input: string, count: number): PageRange[] {
  const parts = input.split(/[,;]+/).map((part) => part.trim()).filter(Boolean);
  if (!parts.length) throw new Trouble("Enter at least one page or page range, e.g. 1-3, 5.");
  const read = (text: string, missing: number): number => {
    const value = text.trim().toLowerCase();
    if (value === "") return missing;
    if (value === "last" || value === "end") return count;
    // Digits of any script, as somebody would type them in Arabic or Hindi.
    const digits = value.replace(/\p{Nd}/gu, (digit) => String(digitOf(digit)));
    if (!/^\d+$/.test(digits)) throw new Trouble("“{value}” is not a valid page number.", { value: text.trim() });
    return Number.parseInt(digits, 10);
  };
  return parts.map((part) => {
    const match = part.match(/^([^-–—]*)[-–—]([^-–—]*)$/);
    // A dash on its own is a slip, not "every page".
    if (match && !match[1].trim() && !match[2].trim()) throw new Trouble("“{value}” is not a valid page range.", { value: part });
    const from = read(match ? match[1] : part, 1);
    const to = match ? read(match[2], count) : from;
    if (from < 1 || to < 1) throw new Trouble("Page numbers start at 1.");
    if (from > count || to > count) throw new Trouble("“{value}” is out of range — this document has {pages}.", { value: part, pages: plural(count, "{count} page", "{count} pages") });
    if (from > to) throw new Trouble("“{value}” is reversed. Write the lower page number first.", { value: part });
    return { start: from - 1, end: to - 1 };
  });
}

/** Every script has its ten digits in a row, and Unicode says which place each one has. */
function digitOf(digit: string): number {
  const code = digit.codePointAt(0) ?? 48;
  let zero = code;
  while (zero > code - 9 && /\p{Nd}/u.test(String.fromCodePoint(zero - 1))) zero -= 1;
  return Math.min(9, code - zero);
}

/** The same as a list of pages, just as it was typed: "3, 1" begins with page 3, and a page that is named twice is there twice. */
export const parsePageOrder = (input: string, count: number): number[] => parsePageRanges(input, count).flatMap(({ start, end }) => Array.from({ length: end - start + 1 }, (_, index) => start + index));
/** Each page once, from the front to the back. */
export const parsePageSelection = (input: string, count: number): number[] => [...new Set(parsePageOrder(input, count))].sort((a, b) => a - b);

/** Pages counted from 0 as "1-3, 5". */
export function formatPageSelection(pages: Iterable<number>): string {
  return rangesOf(pages).map(rangeLabel).join(", ");
}

/** Pages next to each other as ranges. */
export function rangesOf(pages: Iterable<number>): PageRange[] {
  const ranges: PageRange[] = [];
  for (const page of [...new Set(pages)].sort((a, b) => a - b)) {
    const last = ranges.at(-1);
    if (last && last.end === page - 1) last.end = page;
    else ranges.push({ start: page, end: page });
  }
  return ranges;
}

export const rangeLabel = ({ start, end }: PageRange): string => (start === end ? `${start + 1}` : `${start + 1}-${end + 1}`);

/** All pages in portions of `size`. */
export function portions(count: number, size: number): PageRange[] {
  const step = Math.max(1, Math.floor(size));
  return Array.from({ length: Math.ceil(count / step) }, (_, index) => ({ start: index * step, end: Math.min(count, (index + 1) * step) - 1 }));
}
