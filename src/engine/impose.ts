// Several pages on one side of a sheet: next to each other to save paper, or in the order that makes a
// booklet once the sheets are folded. This part only says what goes where, so the preview can use it too.
import { papers, type PaperName } from "./place";
import type { Box, Size } from "./frame";

export type Slot = {
  /** Counted from 0. Null stays empty. */
  page: number | null;
  /** The place for the page. The page is fitted into it. */
  box: Box;
  /** The page itself, upright. */
  at: Box | null;
};
export type Side = { sheet: number; back: boolean; size: Size; slots: Slot[] };

export type BookletLook = {
  kind: "booklet";
  /** "double" is a sheet as large as two pages side by side. */
  paper: PaperName | "double";
  /** Where the fold is when the booklet lies closed. Books in Arabic and Hebrew are bound at the right. */
  binding: "left" | "right";
  /** Sheets that are folded together. 0 puts all into one fold. */
  fold: number;
  /** White around each page, in points. */
  margin: number;
  /** How the printer turns the sheet for its second side. */
  flip: "short" | "long";
};
export type GridLook = {
  kind: "grid";
  paper: PaperName;
  /** Pages on one side. */
  count: 2 | 4 | 6 | 8 | 9 | 16;
  order: "rows" | "columns";
  /** From right to left. */
  reversed: boolean;
  margin: number;
  /** A thin line around each page. */
  lines: boolean;
};
export type SheetLook = BookletLook | GridLook;

const wide = ({ width, height }: Size): Size => ({ width: Math.max(width, height), height: Math.min(width, height) });

/** The largest upright copy of a page inside a box, in its middle. */
export function fitted(page: Size, box: Box): Box {
  const scale = Math.min(box.width / page.width, box.height / page.height);
  const [width, height] = [page.width * scale, page.height * scale];
  return { x: box.x + (box.width - width) / 2, y: box.y + (box.height - height) / 2, width, height };
}
const inside = ({ x, y, width, height }: Box, margin: number): Box => {
  const kept = Math.min(margin, width / 4, height / 4);
  return { x: x + kept, y: y + kept, width: width - kept * 2, height: height - kept * 2 };
};

/** The size most pages have. The others are fitted into the same places. */
export function usual(pages: readonly Size[]): Size {
  const count = new Map<string, { size: Size; times: number }>();
  for (const { width, height } of pages) {
    const name = `${Math.round(width)} ${Math.round(height)}`;
    const entry = count.get(name) ?? { size: { width, height }, times: 0 };
    entry.times += 1;
    count.set(name, entry);
  }
  return [...count.values()].sort((a, b) => b.times - a.times)[0]?.size ?? papers.a4;
}

/** The order of a folded sheet: left and right of the front, left and right of the back. Counted from 0. */
export function foldedOrder(pages: number): [front: [number, number], back: [number, number]][] {
  return Array.from({ length: pages / 4 }, (_, sheet) => [
    [pages - 1 - sheet * 2, sheet * 2],
    [sheet * 2 + 1, pages - 2 - sheet * 2],
  ]);
}

function booklet(pages: readonly Size[], { paper, binding, fold, margin }: BookletLook): Side[] {
  const page = usual(pages);
  const size = paper === "double" ? { width: page.width * 2, height: page.height } : wide(papers[paper]);
  const half = size.width / 2;
  const halves: Box[] = [0, half].map((x) => ({ x, y: 0, width: half, height: size.height }));
  const together = fold > 0 ? fold * 4 : Math.ceil(pages.length / 4) * 4;
  const sides: Side[] = [];
  for (let start = 0; start < pages.length; start += together) {
    // The last fold only gets as many sheets as it needs.
    const count = Math.min(together, Math.ceil((pages.length - start) / 4) * 4);
    for (const pair of foldedOrder(count)) {
      pair.forEach((two, back) => {
        const [left, right] = binding === "right" ? [two[1], two[0]] : two;
        const slots = [left, right].map((offset, index): Slot => {
          const number = start + offset;
          const here = pages[number] ? number : null;
          const box = inside(halves[index], margin);
          return { page: here, box, at: here === null ? null : fitted(pages[here], box) };
        });
        sides.push({ sheet: sides.length >> 1, back: back === 1, size, slots });
      });
    }
  }
  return sides;
}

/** The arrangement of rows and columns, and the way round of the sheet, that leaves the pages largest. */
export function bestGrid(page: Size, paper: Size, count: number, margin: number): { across: number; down: number; size: Size } {
  let best = { across: 1, down: count, size: paper, scale: 0 };
  for (const size of [paper, { width: paper.height, height: paper.width }]) {
    for (let across = 1; across <= count; across += 1) {
      if (count % across) continue;
      const down = count / across;
      const cell = inside({ x: 0, y: 0, width: size.width / across, height: size.height / down }, margin / 2);
      const scale = Math.min(cell.width / page.width, cell.height / page.height);
      if (scale > best.scale + 1e-6) best = { across, down, size, scale };
    }
  }
  return best;
}

function grid(pages: readonly Size[], { paper, count, order, reversed, margin }: GridLook): Side[] {
  const { across, down, size } = bestGrid(usual(pages), papers[paper], count, margin);
  // Half of the margin around each page and half around all of them: the white is the same everywhere.
  const field = inside({ x: 0, y: 0, ...size }, margin / 2);
  const [width, height] = [field.width / across, field.height / down];
  return Array.from({ length: Math.ceil(pages.length / count) }, (_, side) => ({
    sheet: side >> 1,
    back: side % 2 === 1,
    size,
    slots: Array.from({ length: count }, (_, index): Slot => {
      const row = order === "rows" ? Math.floor(index / across) : index % down;
      const place = order === "rows" ? index % across : Math.floor(index / down);
      const column = reversed ? across - 1 - place : place;
      const box = inside({ x: field.x + column * width, y: field.y + field.height - (row + 1) * height, width, height }, margin / 2);
      const number = side * count + index;
      return pages[number] ? { page: number, box, at: fitted(pages[number], box) } : { page: null, box, at: null };
    }),
  }));
}

export const impose = (pages: readonly Size[], look: SheetLook): Side[] => (look.kind === "booklet" ? booklet(pages, look) : grid(pages, look));

/** The backs lie upside down when the printer turns the sheets over their long side. */
export const isTurned = (side: Side, look: SheetLook): boolean => look.kind === "booklet" && look.flip === "long" && side.back;
