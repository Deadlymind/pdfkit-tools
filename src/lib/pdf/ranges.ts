import { t } from "@/i18n";
import { message, pageCountLabel, UserFacingError } from "@/lib/files";

/** An inclusive, zero-based page range. */
export interface PageRange {
  start: number;
  end: number;
}

/**
 * Parses user input like "1-3, 5, 8-" into zero-based inclusive ranges.
 * Supports open ranges ("8-" → to the end, "-3" → from the start) and "last" / "end".
 */
export function parsePageRanges(input: string, pageCount: number): PageRange[] {
  const text = input.trim();
  if (!text) throw new UserFacingError("Enter at least one page or page range, e.g. 1-3, 5.");

  const parts = text.split(/[,;]+/).map((p) => p.trim()).filter(Boolean);
  const ranges: PageRange[] = [];

  const toNumber = (raw: string, fallback: number): number => {
    const value = raw.trim().toLowerCase();
    if (value === "") return fallback;
    if (value === "last" || value === "end") return pageCount;
    if (!/^\d+$/.test(value)) {
      throw new UserFacingError(message("“{value}” is not a valid page number.", { value: raw.trim() }));
    }
    return Number.parseInt(value, 10);
  };

  for (const part of parts) {
    const match = part.match(/^([^-–—]*)[-–—]([^-–—]*)$/);
    let from: number;
    let to: number;
    if (match) {
      // A dash on its own is a slip, not "every page".
      if (!match[1].trim() && !match[2].trim()) throw new UserFacingError(message("“{value}” is not a valid page range.", { value: part.trim() }));
      from = toNumber(match[1], 1);
      to = toNumber(match[2], pageCount);
    } else {
      from = to = toNumber(part, NaN);
    }
    if (from < 1 || to < 1) throw new UserFacingError("Page numbers start at 1.");
    if (from > pageCount || to > pageCount) {
      throw new UserFacingError(
        { render: () => t("“{value}” is out of range — this document has {pages}.", {
          value: part, pages: pageCountLabel(pageCount),
        }) },
      );
    }
    if (from > to) {
      throw new UserFacingError(message("“{value}” is reversed. Write the lower page number first.", { value: part }));
    }
    ranges.push({ start: from - 1, end: to - 1 });
  }
  return ranges;
}

/** Parses a range string into a sorted, de-duplicated list of zero-based page indices. */
export function parsePageSelection(input: string, pageCount: number): number[] {
  const set = new Set<number>();
  for (const range of parsePageRanges(input, pageCount)) {
    for (let i = range.start; i <= range.end; i++) set.add(i);
  }
  return [...set].sort((a, b) => a - b);
}

/** Formats zero-based indices as a compact, human-readable range string ("1-3, 5"). */
export function formatPageSelection(indices: Iterable<number>): string {
  const sorted = [...new Set(indices)].sort((a, b) => a - b);
  const parts: string[] = [];
  let i = 0;
  while (i < sorted.length) {
    let j = i;
    while (j + 1 < sorted.length && sorted[j + 1] === sorted[j] + 1) j++;
    parts.push(i === j ? `${sorted[i] + 1}` : `${sorted[i] + 1}-${sorted[j] + 1}`);
    i = j + 1;
  }
  return parts.join(", ");
}

export function rangeLabel(range: PageRange): string {
  return range.start === range.end ? `${range.start + 1}` : `${range.start + 1}-${range.end + 1}`;
}
