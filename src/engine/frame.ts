// Pages as people see them. A PDF page can be turned (/Rotate), cut (/CropBox) and scaled (/UserUnit), and
// its own coordinates know nothing of that. Everything that is put on a page is worked out in the page as it
// is shown, in points from its lower left corner, and one matrix takes it to the coordinates of the file.
import type { PDFPage } from "pdf-lib";
import { numberAt, numbersOf } from "./low";

/** A size in points, as shown. */
export type Size = { width: number; height: number };
export type Box = { x: number; y: number; width: number; height: number };
export type Turn = 0 | 90 | 180 | 270;
export type Frame = Size & {
  /** The visible part of the page in the coordinates of the file. */
  box: Box;
  /** Clockwise. */
  turn: Turn;
  /** Points per unit of the file. */
  unit: number;
};
/** a b c d e f, as in the operator cm. */
export type Matrix = readonly [number, number, number, number, number, number];

export const turnOf = (degrees: number): Turn => ((((Math.round(degrees / 90) * 90) % 360) + 360) % 360) as Turn;

/** First `one`, then `two`. */
export const after = (one: Matrix, two: Matrix): Matrix => [
  one[0] * two[0] + one[1] * two[2],
  one[0] * two[1] + one[1] * two[3],
  one[2] * two[0] + one[3] * two[2],
  one[2] * two[1] + one[3] * two[3],
  one[4] * two[0] + one[5] * two[2] + two[4],
  one[4] * two[1] + one[5] * two[3] + two[5],
];
export const inverse = ([a, b, c, d, e, f]: Matrix): Matrix => {
  const size = a * d - b * c;
  return [d / size, -b / size, -c / size, a / size, (c * f - d * e) / size, (b * e - a * f) / size];
};
export const moved = ([a, b, c, d, e, f]: Matrix, x: number, y: number): { x: number; y: number } => ({ x: a * x + c * y + e, y: b * x + d * y + f });

const letter = [0, 0, 612, 792];
/** A box may be written from any two opposite corners. */
const straight = (corners: number[]): number[] | undefined => {
  if (corners.length < 4 || corners.slice(0, 4).some((one) => !Number.isFinite(one))) return undefined;
  const [a, b, c, d] = corners;
  return [Math.min(a, c), Math.min(b, d), Math.max(a, c), Math.max(b, d)];
};
const overlap = (a: number[], b: number[]): number[] => [Math.max(a[0], b[0]), Math.max(a[1], b[1]), Math.min(a[2], b[2]), Math.min(a[3], b[3])];
const empty = (box: number[]) => box[2] - box[0] < 0.01 || box[3] - box[1] < 0.01;

/** The visible part of a page: its crop box, as far as it lies on the page at all. */
export function visibleBox(media: number[] | undefined, crop: number[] | undefined): Box {
  const page = straight(media ?? []) ?? letter;
  const whole = empty(page) ? letter : page;
  const cut = straight(crop ?? []);
  const shown = cut ? overlap(whole, cut) : whole;
  const [x, y, right, top] = empty(shown) ? whole : shown;
  return { x, y, width: right - x, height: top - y };
}

export function frameFrom(box: Box, turn: Turn, unit = 1): Frame {
  const [width, height] = turn % 180 ? [box.height, box.width] : [box.width, box.height];
  return { box, turn, unit, width: width * unit, height: height * unit };
}

const boxNamed = (page: PDFPage, name: "MediaBox" | "CropBox"): number[] | undefined => {
  try {
    return numbersOf(name === "MediaBox" ? page.node.MediaBox() : page.node.CropBox());
  } catch {
    // Missing, or no list of numbers.
    return undefined;
  }
};
/** The whole sheet of a page in the coordinates of the file, also what its crop box hides. */
export const sheetOf = (page: PDFPage): Box => visibleBox(boxNamed(page, "MediaBox"), undefined);

export function frameOf(page: PDFPage): Frame {
  let turn = 0;
  try {
    turn = page.node.Rotate()?.asNumber() ?? 0;
  } catch {
    // Something that is no number: the page is not turned.
  }
  const unit = numberAt(page.node, "UserUnit") ?? 1;
  return frameFrom(visibleBox(boxNamed(page, "MediaBox"), boxNamed(page, "CropBox")), turnOf(turn), unit > 0 ? unit : 1);
}

/** From the page as shown to the coordinates of the file. */
export function toFile({ box, turn, unit }: Frame): Matrix {
  const { x, y, width, height } = box;
  const s = 1 / unit;
  if (turn === 90) return [0, s, -s, 0, x + width, y];
  if (turn === 180) return [-s, 0, 0, -s, x + width, y + height];
  if (turn === 270) return [0, -s, s, 0, x, y + height];
  return [s, 0, 0, s, x, y];
}
/** From the coordinates of the file to the page as shown. */
export const toShown = (frame: Frame): Matrix => inverse(toFile(frame));

/** A box on the page as shown, in the coordinates of the file. */
export function boxInFile(frame: Frame, shown: Box): Box {
  const matrix = toFile(frame);
  const a = moved(matrix, shown.x, shown.y);
  const b = moved(matrix, shown.x + shown.width, shown.y + shown.height);
  return { x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), width: Math.abs(a.x - b.x), height: Math.abs(a.y - b.y) };
}
