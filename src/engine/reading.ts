// The order in which a person reads a page. A PDF only knows pieces of text and where they stand; often they are
// stored line by line across all columns, or in the order somebody happened to edit them. This part looks at the white
// between them: gutters that run past several lines make columns, short cells in line make a table, and everything
// that crosses a gutter, such as a heading, divides the page into zones that are read one after the other.
import type { Size } from "./frame";

/** A piece of text on the page as shown. `y` is its baseline, measured from the top. */
export type Piece = { text: string; x: number; y: number; width: number; size: number; /** Clockwise, 0 for upright text. */ angle?: number };
/** From the upper left corner. */
export type Area = { left: number; top: number; right: number; bottom: number };
export type Line = Area & { text: string; size: number; pieces: Piece[]; /** Cells of a row in a table. */ cells?: string[] };
export type Block = Area & { kind: "text" | "table"; lines: Line[]; angle: number };

type Row = { y: number; size: number; pieces: Piece[] };

const middle = (numbers: number[]): number => [...numbers].sort((a, b) => a - b)[numbers.length >> 1] ?? 0;
const right = ({ x, width }: Piece) => x + width;
const top = ({ y, size }: { y: number; size: number }) => y - size * 0.8;
const bottom = ({ y, size }: { y: number; size: number }) => y + size * 0.22;

/** Pieces that stand on one line. A raised or lowered figure belongs to the line it touches. */
function rowsOf(pieces: readonly Piece[]): Row[] {
  const rows: Row[] = [];
  for (const piece of [...pieces].sort((a, b) => b.size - a.size || a.y - b.y)) {
    const small = (row: Row) => piece.size < row.size * 0.85;
    const row = rows.find((one) => Math.abs(one.y - piece.y) < Math.min(one.size, piece.size) * 0.3 || (small(one) && piece.y > one.y - one.size * 0.6 && piece.y < one.y + one.size * 0.35 && one.pieces.some((other) => Math.abs(piece.x - right(other)) < one.size * 0.6 || Math.abs(other.x - right(piece)) < one.size * 0.6)));
    if (row) row.pieces.push(piece);
    else rows.push({ y: piece.y, size: piece.size, pieces: [piece] });
  }
  for (const row of rows) row.pieces.sort((a, b) => a.x - b.x);
  return rows.sort((a, b) => a.y - b.y);
}

const rightToLeft = /[\u0590-\u08ff\ufb1d-\ufdff\ufe70-\ufeff]/gu;
const leftToRight = /[A-Za-z\u00c0-\u058f\u0900-\u1fff\u3040-\u9fff\uac00-\ud7af]/gu;
const count = (text: string, letters: RegExp) => text.match(letters)?.length ?? 0;
/** Scripts that put no space between words. */
const tight = /[\u3000-\u30ff\u3400-\u9fff\uf900-\ufaff\uff00-\uffef\u0e00-\u0eff]/u;

/** The words of a row, in the direction in which they are read. */
function wordsOf(pieces: readonly Piece[], size: number): string {
  const list = [...pieces].sort((a, b) => a.x - b.x);
  const all = list.map(({ text }) => text).join("");
  if (count(all, rightToLeft) > count(all, leftToRight)) {
    list.reverse();
    // Numbers and foreign names inside still run the other way.
    for (let start = 0; start < list.length; start += 1) {
      let end = start;
      while (end < list.length && !count(list[end].text, rightToLeft) && /[\p{L}\p{N}]/u.test(list[end].text)) end += 1;
      if (end - start > 1) list.splice(start, end - start, ...list.slice(start, end).reverse());
      start = Math.max(start, end - 1);
    }
  }
  let text = "";
  let last: Piece | undefined;
  for (const piece of list) {
    if (last) {
      const gap = Math.max(piece.x - right(last), last.x - right(piece));
      const close = tight.test(text.at(-1) ?? "") && tight.test(piece.text[0] ?? "");
      if (gap > size * (close ? 0.6 : 0.16) && !/\s$/.test(text) && !/^\s/.test(piece.text)) text += " ";
    }
    text += piece.text;
    last = piece;
  }
  return text.replace(/[ \t\u00a0]+/g, " ").trim();
}

function areaOf(parts: readonly Area[]): Area {
  return { left: Math.min(...parts.map((one) => one.left)), top: Math.min(...parts.map((one) => one.top)), right: Math.max(...parts.map((one) => one.right)), bottom: Math.max(...parts.map((one) => one.bottom)) };
}
const areaOfPiece = (piece: Piece): Area => ({ left: piece.x, top: top(piece), right: right(piece), bottom: bottom(piece) });

function lineOf(row: Row, cells?: Piece[][]): Line {
  const parts = cells?.map((cell) => wordsOf(cell, row.size));
  return { ...areaOf(row.pieces.map(areaOfPiece)), text: parts ? parts.join("\t").trimEnd() : wordsOf(row.pieces, row.size), size: row.size, pieces: row.pieces, ...(parts ? { cells: parts } : {}) };
}

type Gutter = { from: number; to: number };

/** Strips of white that several lines in a row leave open, with text on both sides. */
function guttersOf(rows: readonly Row[]): { gutter: Gutter; crossed: boolean[] }[] {
  if (rows.length < 2) return [];
  const size = middle(rows.map((row) => row.size));
  const edges = [...new Set(rows.flatMap((row) => row.pieces.flatMap((piece) => [piece.x, right(piece)])))].sort((a, b) => a - b);
  const wide = Math.max(6, size * 0.95);
  const found: { gutter: Gutter; crossed: boolean[]; worth: number }[] = [];
  const crosses = (row: Row, from: number, to: number) => row.pieces.some((piece) => piece.x < to - 0.5 && right(piece) > from + 0.5);
  for (let left = 0; left < edges.length; left += 1) {
    for (let next = left + 1; next < edges.length; next += 1) {
      const [from, to] = [edges[left], edges[next]];
      if (to - from < wide) continue;
      const crossed = rows.map((row) => crosses(row, from, to));
      // The longest run of lines that leave it open and have text on both sides at least twice.
      let best = 0;
      let [open, onLeft, onRight] = [0, 0, 0];
      rows.forEach((row, index) => {
        if (crossed[index]) {
          [open, onLeft, onRight] = [0, 0, 0];
          return;
        }
        open += 1;
        if (row.pieces.some((piece) => right(piece) <= from + 0.5)) onLeft += 1;
        if (row.pieces.some((piece) => piece.x >= to - 0.5)) onRight += 1;
        if (onLeft >= 2 && onRight >= 2) best = Math.max(best, open);
      });
      if (best) found.push({ gutter: { from, to }, crossed, worth: best * Math.min(to - from, size * 4) });
      break;
    }
  }
  return found.sort((a, b) => b.worth - a.worth);
}

/**
 * Lines that leave the gutter open without belonging to a column: the short end of a wide paragraph, a short title right
 * above one, and what stands alone at the head or the foot of the page.
 */
function wideOnes(rows: readonly Row[], crossed: readonly boolean[], { from, to }: Gutter, whole: boolean): boolean[] {
  const onLeft = (piece: Piece) => right(piece) <= from + 0.5;
  const onRight = (piece: Piece) => piece.x >= to - 0.5;
  const wide = [...crossed];
  /** How far it is to the next line of the same column. */
  const reach = (at: number, step: 1 | -1, side: (piece: Piece) => boolean) => {
    for (let index = at + step; rows[index] && !crossed[index]; index += step) if (rows[index].pieces.some(side)) return Math.abs(rows[index].y - rows[at].y);
    return Number.POSITIVE_INFINITY;
  };
  rows.forEach((row, at) => {
    if (crossed[at]) return;
    const side = row.pieces.every(onLeft) ? onLeft : row.pieces.every(onRight) ? onRight : undefined;
    if (!side) return;
    const [before, after] = [rows[at - 1], rows[at + 1]];
    const flush = (other: Row) => Math.abs(other.pieces[0].x - row.pieces[0].x) < row.size * 0.6 || Math.abs(Math.max(...other.pieces.map(right)) - Math.max(...row.pieces.map(right))) < row.size * 0.6;
    if (before && crossed[at - 1] && flush(before) && Math.abs(before.size - row.size) < row.size * 0.12 && row.y - before.y < reach(at, 1, side) * 0.8) wide[at] = true;
    if (after && crossed[at + 1] && flush(after) && after.y - row.y < reach(at, -1, side) * 0.8) wide[at] = true;
  });
  const lonely = (at: number, next: number) => rows[next] && Math.abs(rows[next].y - rows[at].y) > Math.max(rows[at].size, rows[next].size) * 2.6;
  if (whole && lonely(0, 1)) wide[0] = true;
  if (whole && lonely(rows.length - 1, rows.length - 2)) wide[rows.length - 1] = true;
  return wide;
}

const bullet = /^([•‣◦▪●○*·–—-]|\(?\p{L}[.)]|\(?\d{1,3}[.)]|[ivxlc]{1,5}[.)])$/iu;

/** Rows whose cells stand under each other. Text columns have long lines that fill their column. */
function isTable(rows: readonly Row[], cells: readonly Piece[][][]): boolean {
  const filled = cells.filter((row) => row.filter((cell) => cell.length).length > 1).length;
  if (rows.length < 2 || filled < rows.length * 0.6) return false;
  const columns = cells[0].length;
  let short = 0;
  for (let column = 0; column < columns; column += 1) {
    const own = cells.map((row) => row[column]).filter((cell) => cell.length);
    const letters = own.map((cell) => cell.reduce((sum, { text }) => sum + text.length, 0));
    const ends = own.map((cell) => right(cell[cell.length - 1]) - cell[0].x);
    const widest = Math.max(...ends);
    const fill = ends.reduce((sum, one) => sum + one / widest, 0) / ends.length;
    const mean = letters.reduce((sum, one) => sum + one, 0) / letters.length;
    if (mean < 14 || (mean < 32 && fill < 0.62)) short += 1;
  }
  return short >= columns * 0.6;
}

function zones(rows: readonly Row[], depth: number): Block[] {
  if (!rows.length) return [];
  const text = (): Block[] => {
    const lines = rows.map((row) => lineOf(row)).filter((line) => line.text);
    return lines.length ? [{ kind: "text", lines, angle: 0, ...areaOf(lines) }] : [];
  };
  const found = depth < 12 ? guttersOf(rows) : [];
  if (!found.length) return text();
  const { gutter } = found[0];
  const crossed = wideOnes(rows, found[0].crossed, gutter, depth === 0);

  // Lines with a dot or a number in front are a list, not two columns.
  const lefts = rows.flatMap((row) => {
    const own = row.pieces.filter((piece) => right(piece) <= gutter.from + 0.5);
    return own.length ? [own.map(({ text: words }) => words).join("").trim()] : [];
  });
  if (lefts.length && lefts.every((words) => bullet.test(words))) return text();

  const blocks: Block[] = [];
  for (let start = 0; start < rows.length; ) {
    let end = start;
    while (end < rows.length && crossed[end] === crossed[start]) end += 1;
    const zone = rows.slice(start, end);
    start = end;
    if (crossed[start - 1]) {
      blocks.push(...zones(zone, depth + 1));
      continue;
    }
    // All gutters of this zone, for the columns of a table.
    const open = guttersOf(zone).filter((one) => !one.crossed.includes(true)).map((one) => one.gutter).sort((a, b) => a.from - b.from);
    const cuts = open.length ? open : [gutter];
    const cells = zone.map((row) => [...cuts.map((cut) => cut.from), Number.POSITIVE_INFINITY].map((edge, index) => row.pieces.filter((piece) => right(piece) <= edge + 0.5 && (index === 0 || piece.x >= cuts[index - 1].to - 0.5))));
    if (isTable(zone, cells)) {
      const lines = zone.map((row, index) => lineOf(row, cells[index]));
      blocks.push({ kind: "table", lines, angle: 0, ...areaOf(lines) });
      continue;
    }
    if (zone.length < 2) {
      blocks.push(...zones(zone, 12));
      continue;
    }
    const sides = [zone.map((row) => ({ ...row, pieces: row.pieces.filter((piece) => right(piece) <= gutter.from + 0.5) })), zone.map((row) => ({ ...row, pieces: row.pieces.filter((piece) => piece.x >= gutter.to - 0.5) }))];
    const letters = zone.flatMap((row) => row.pieces.map((piece) => piece.text)).join("");
    if (count(letters, rightToLeft) > count(letters, leftToRight)) sides.reverse();
    for (const side of sides) {
      const own = side.filter((row) => row.pieces.length).map((row) => ({ ...row, size: Math.max(...row.pieces.map((piece) => piece.size)) }));
      blocks.push(...zones(own, depth + 1));
    }
  }
  return blocks;
}

/** Turns the page until its text is upright, and says how to get back. */
function upright(piece: Piece, angle: number, page: Size): Piece {
  if (angle === 90) return { ...piece, x: piece.y, y: page.width - piece.x };
  if (angle === 180) return { ...piece, x: page.width - piece.x, y: page.height - piece.y };
  if (angle === 270) return { ...piece, x: page.height - piece.y, y: piece.x };
  return piece;
}
function turnedBack({ left, top: high, right: end, bottom: low }: Area, angle: number, page: Size): Area {
  if (angle === 90) return { left: page.width - low, top: left, right: page.width - high, bottom: end };
  if (angle === 180) return { left: page.width - end, top: page.height - low, right: page.width - left, bottom: page.height - high };
  if (angle === 270) return { left: high, top: page.height - end, right: low, bottom: page.height - left };
  return { left, top: high, right: end, bottom: low };
}
const quarter = (angle: number) => ((Math.round(angle / 90) * 90) % 360 + 360) % 360;

/** Which way most of the text of a page runs: 0 when it is upright, 90 when it runs down. */
export function directionOf(pieces: readonly Piece[]): number {
  const letters = new Map<number, number>();
  for (const { angle = 0, text } of pieces) letters.set(quarter(angle), (letters.get(quarter(angle)) ?? 0) + text.trim().length);
  return [...letters].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 0;
}

/** The blocks of a page in reading order. Text that runs in another direction comes last. */
export function readPage(pieces: readonly Piece[], page: Size): Block[] {
  const words = pieces.filter(({ text, size }) => text.trim() && size > 0.5);
  const main = directionOf(words);
  const angles = [...new Set(words.map(({ angle = 0 }) => quarter(angle)))].sort((a, b) => Number(b === main) - Number(a === main));
  return angles.flatMap((angle) => {
    const own = words.filter((piece) => quarter(piece.angle ?? 0) === angle).map((piece) => upright(piece, angle, page));
    return zones(rowsOf(own), 0).map((block) => ({
      ...block,
      angle,
      ...turnedBack(block, angle, page),
      lines: block.lines.map((line) => ({ ...line, ...turnedBack(line, angle, page) })),
    }));
  });
}

/** As stored in the file, one line for each line. */
export function storedText(pieces: readonly Piece[]): string {
  const lines: string[] = [];
  let row: Piece[] = [];
  const close = () => {
    if (row.length) lines.push(wordsOf(row, row[0].size));
    row = [];
  };
  for (const piece of pieces) {
    if (!piece.text.trim()) continue;
    if (row.length && Math.abs(row[0].y - piece.y) > row[0].size * 0.3) close();
    row.push(piece);
  }
  close();
  return lines.join("\n");
}

export type TextLook = {
  /** Lines of a paragraph become one line. */
  paragraphs: boolean;
  /** Words that were divided at the end of a line are put together again. */
  hyphens: boolean;
};

const ends = /[.!?:;…。！？]["”’»)]*$/u;
const item = /^([•‣◦▪●○*]|[–—-]\s|\(?\d{1,3}[.)]\s|\(?\p{L}[.)]\s)/u;

function joined(first: string, second: string, hyphens: boolean): string {
  if (first.endsWith("\u00ad")) return first.slice(0, -1) + second;
  if (hyphens && /\p{L}[-‐]$/u.test(first) && /^\p{Ll}/u.test(second)) return first.slice(0, -1) + second;
  if (/\p{L}[-‐]$/u.test(first)) return first + second;
  if (tight.test(first.at(-1) ?? "") && tight.test(second[0] ?? "")) return first + second;
  return `${first} ${second}`;
}

/** The text of a block. Where the lines of a paragraph end is a matter of the paper, not of the text. */
export function textOfBlock({ kind, lines, angle }: Block, { paragraphs, hyphens }: TextLook): string {
  if (kind === "table" || !paragraphs) return lines.map(({ text }) => text).join("\n");
  const start = (line: Line) => (angle === 0 ? line.left : angle === 90 ? line.top : angle === 180 ? -line.right : -line.bottom);
  const end = (line: Line) => (angle === 0 ? line.right : angle === 90 ? line.bottom : angle === 180 ? -line.left : -line.top);
  const depth = (line: Line) => (angle === 0 ? line.bottom : angle === 90 ? -line.left : angle === 180 ? -line.top : line.right);
  const [from, to] = [Math.min(...lines.map(start)), Math.max(...lines.map(end))];
  // The distance between two lines of one paragraph, not that of a gap: one of the smaller ones.
  const steps = lines.slice(1).map((line, index) => depth(line) - depth(lines[index])).sort((a, b) => a - b);
  const pitch = steps[Math.floor((steps.length - 1) / 3)] ?? 0;
  const parts: string[] = [];
  lines.forEach((line, index) => {
    const before = lines[index - 1];
    const fresh =
      !before ||
      depth(line) - depth(before) > Math.max(pitch * 1.3, line.size * 1.05) ||
      Math.abs(line.size - before.size) > before.size * 0.12 ||
      item.test(line.text) ||
      // The line before ended early, although this one's first word would have had room.
      (end(before) < to - (to - from) * 0.16 && ends.test(before.text)) ||
      (start(line) - from > line.size * 0.8 && start(before) - from < line.size * 0.4 && lines.filter((one) => start(one) - from > line.size * 0.8).length < lines.length / 2);
    if (fresh) parts.push(line.text);
    else parts.push(joined(parts.pop() ?? "", line.text, hyphens));
  });
  return parts.join("\n\n");
}

/**
 * Lines at the top and at the foot that come back on page after page: titles, chapter names, page numbers. Figures may
 * differ. Returns the lines to leave out.
 */
export function furniture(pages: readonly { blocks: Block[]; size: Size }[]): Set<Line> {
  const seen = new Map<string, Line[][]>();
  pages.forEach(({ blocks, size }) => {
    const here = new Map<string, Line[]>();
    for (const block of blocks) {
      if (block.angle) continue;
      for (const line of block.lines) {
        const place = line.bottom < size.height * 0.1 ? "top" : line.top > size.height * 0.9 ? "foot" : undefined;
        if (!place) continue;
        const name = `${place} ${line.text.replace(/\p{N}+/gu, "#").replace(/\b[ivxlc]+\b/gi, "#")}`;
        here.set(name, [...(here.get(name) ?? []), line]);
      }
    }
    for (const [name, lines] of here) seen.set(name, [...(seen.get(name) ?? []), lines]);
  });
  const found = new Set<Line>();
  // Left and right pages often carry different lines.
  for (const lines of seen.values()) if (lines.length >= 3 && lines.length >= pages.length * 0.35) for (const line of lines.flat()) found.add(line);
  return found;
}

/** How many words a text has, also in scripts that write them without spaces. */
export function wordCount(text: string): number {
  if (typeof Intl.Segmenter !== "function") return text.match(/[\p{L}\p{N}][\p{L}\p{N}\p{M}'’-]*/gu)?.length ?? 0;
  let words = 0;
  for (const { isWordLike } of new Intl.Segmenter(undefined, { granularity: "word" }).segment(text)) if (isWordLike) words += 1;
  return words;
}
