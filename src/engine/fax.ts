// Black-and-white pictures the way fax machines send them (ITU-T T.4 and T.6, "CCITTFaxDecode" in a PDF). Office
// scanners still write them. A row is told by the places where its colour changes, mostly as seen from the row above.
import type { Window } from "./frame";

/** For every row the places where the colour changes. A row begins white, so black begins at the first one. */
export type Rows = number[][];
export type FaxLook = {
  columns: number;
  rows: number;
  /** Below 0: every row is seen from the one above it. 0: none is. Above 0: every row says so itself. */
  k: number;
  /** Every row begins with a new byte. */
  aligned: boolean;
};

const whiteRuns = "00110101 000111 0111 1000 1011 1100 1110 1111 10011 10100 00111 01000 001000 000011 110100 110101 101010 101011 0100111 0001100 0001000 0010111 0000011 0000100 0101000 0101011 0010011 0100100 0011000 00000010 00000011 00011010 00011011 00010010 00010011 00010100 00010101 00010110 00010111 00101000 00101001 00101010 00101011 00101100 00101101 00000100 00000101 00001010 00001011 01010010 01010011 01010100 01010101 00100100 00100101 01011000 01011001 01011010 01011011 01001010 01001011 00110010 00110011 00110100";
const blackRuns = "0000110111 010 11 10 011 0011 0010 00011 000101 000100 0000100 0000101 0000111 00000100 00000111 000011000 0000010111 0000011000 0000001000 00001100111 00001101000 00001101100 00000110111 00000101000 00000010111 00000011000 000011001010 000011001011 000011001100 000011001101 000001101000 000001101001 000001101010 000001101011 000011010010 000011010011 000011010100 000011010101 000011010110 000011010111 000001101100 000001101101 000011011010 000011011011 000001010100 000001010101 000001010110 000001010111 000001100100 000001100101 000001010010 000001010011 000000100100 000000110111 000000111000 000000100111 000000101000 000001011000 000001011001 000000101011 000000101100 000001011010 000001100110 000001100111";
// Steps of 64, up to 1728 for each colour, and from there on the same for both.
const whiteSteps = "11011 10010 010111 0110111 00110110 00110111 01100100 01100101 01101000 01100111 011001100 011001101 011010010 011010011 011010100 011010101 011010110 011010111 011011000 011011001 011011010 011011011 010011000 010011001 010011010 011000 010011011";
const blackSteps = "0000001111 000011001000 000011001001 000001011011 000000110011 000000110100 000000110101 0000001101100 0000001101101 0000001001010 0000001001011 0000001001100 0000001001101 0000001110010 0000001110011 0000001110100 0000001110101 0000001110110 0000001110111 0000001010010 0000001010011 0000001010100 0000001010101 0000001011010 0000001011011 0000001100100 0000001100101";
const longSteps = "00000001000 00000001100 00000001101 000000010010 000000010011 000000010100 000000010101 000000010110 000000010111 000000011100 000000011101 000000011110 000000011111";
const longest = 2560;

/** A code with a one before it, so that its zeros at the front count. */
const marked = (code: string) => Number.parseInt(`1${code}`, 2);
type Codes = { runs: ReadonlyMap<number, number>; codes: ReadonlyMap<number, string> };
function codesOf(runs: string, steps: string): Codes {
  const all = [...runs.split(" ").map((code, run) => [run, code] as const), ...`${steps} ${longSteps}`.split(" ").map((code, index) => [64 * (index + 1), code] as const)];
  return { codes: new Map(all), runs: new Map(all.map(([run, code]) => [marked(code), run])) };
}
export const white = codesOf(whiteRuns, whiteSteps);
export const black = codesOf(blackRuns, blackSteps);

// How the next change is told: some places beside the one above it, by its distance, or not in this place.
const [past, across] = [10, 11];
const ways: [number, string][] = [[0, "1"], [1, "011"], [2, "000011"], [3, "0000011"], [-1, "010"], [-2, "000010"], [-3, "0000010"], [past, "0001"], [across, "001"]];
const wayOf = new Map(ways.map(([way, code]) => [marked(code), way]));
const codeOf = new Map(ways);
const endOfRow = "000000000001";

class Damaged extends Error {}

/** Undefined when the data end too early or make no sense. */
export function unfax(bytes: Uint8Array, { columns, rows, k, aligned }: FaxLook): Rows | undefined {
  const end = bytes.length * 8;
  let at = 0;
  const bit = (place: number) => (bytes[place >> 3] >> (7 - (place & 7))) & 1;
  const read = (codes: ReadonlyMap<number, number>): number => {
    let code = 1;
    for (let length = 1; length <= 13 && at < end; length += 1) {
      code = (code << 1) | bit(at);
      at += 1;
      const found = codes.get(code);
      if (found !== undefined) return found;
    }
    throw new Damaged();
  };
  const run = (dark: boolean): number => {
    let sum = 0;
    for (;;) {
      const part = read((dark ? black : white).runs);
      sum += part;
      if (sum > columns) throw new Damaged();
      if (part < 64) return sum;
    }
  };
  /** The sign for the end of a row, with any number of zeros before it. No other code has eleven of them. */
  const isEnd = (): boolean => {
    let place = at;
    while (place < end && !bit(place)) place += 1;
    if (place - at < 11 || place >= end) return false;
    at = place + 1;
    return true;
  };
  const readRow = (above: readonly number[] | undefined): number[] => {
    const row: number[] = [];
    // Two changes at the same place are none.
    const change = (place: number) => {
      if (row.at(-1) === place) row.pop();
      else if (place < columns) row.push(place);
    };
    let dark = false;
    if (!above) {
      for (let place = 0; place < columns; dark = !dark) {
        place += run(dark);
        if (place > columns) throw new Damaged();
        change(place);
      }
      return row;
    }
    let [place, next] = [-1, 0];
    while (place < columns) {
      while (next < above.length && above[next] <= place) next += 2;
      const way = read(wayOf);
      if (way === past) place = above[next + 1] ?? columns;
      else if (way === across) {
        const first = Math.max(place, 0) + run(dark);
        place = first + run(!dark);
        if (place > columns) throw new Damaged();
        change(first);
        change(place);
      } else {
        const to = (above[next] ?? columns) + way;
        if (to <= place || to > columns) throw new Damaged();
        place = to;
        change(place);
        dark = !dark;
        next = next > 0 ? next - 1 : 1;
      }
    }
    return row;
  };
  const rowAfter = (above: readonly number[]): number[] | undefined => {
    if (aligned) at = (at + 7) & ~7;
    if (k < 0) return isEnd() ? undefined : readRow(above);
    if (isEnd()) {
      // Two of these signs without a row between them close the picture.
      const row = at;
      if (k > 0) at += 1;
      if (isEnd()) return undefined;
      at = row;
    }
    if (k === 0) return readRow(undefined);
    at += 1;
    return readRow(bit(at - 1) ? undefined : above);
  };
  try {
    const all: Rows = [];
    while (all.length < rows) {
      const row = rowAfter(all.at(-1) ?? []);
      if (!row) return undefined;
      all.push(row);
    }
    return all;
  } catch (error) {
    if (error instanceof Damaged) return undefined;
    throw error;
  }
}

/** Every row seen from the one above it (T.6, K below 0), which is the shortest. */
export function fax(rows: Rows, columns: number): Uint8Array {
  let bytes = new Uint8Array(4096);
  let at = 0;
  const put = (code = "") => {
    if ((at + code.length) / 8 + 1 > bytes.length) {
      const more = new Uint8Array(bytes.length * 2);
      more.set(bytes);
      bytes = more;
    }
    for (let one = 0; one < code.length; one += 1, at += 1) if (code[one] === "1") bytes[at >> 3] |= 128 >> (at & 7);
  };
  const run = (length: number, { codes }: Codes) => {
    let left = length;
    for (; left >= longest + 64; left -= longest) put(codes.get(longest));
    if (left >= 64) put(codes.get(left - (left % 64)));
    put(codes.get(left % 64));
  };
  let above: readonly number[] = [];
  for (const row of rows) {
    let [place, own, next, dark] = [-1, 0, 0, false];
    while (place < columns) {
      while (next < above.length && above[next] <= place) next += 2;
      const [to, there] = [row[own] ?? columns, above[next] ?? columns];
      const behind = above[next + 1] ?? columns;
      if (behind < to) {
        put(codeOf.get(past));
        place = behind;
      } else if (Math.abs(to - there) <= 3) {
        put(codeOf.get(to - there));
        place = to;
        own += 1;
        dark = !dark;
        next = next > 0 ? next - 1 : 1;
      } else {
        const after = row[own + 1] ?? columns;
        put(codeOf.get(across));
        run(to - Math.max(place, 0), dark ? black : white);
        run(after - to, dark ? white : black);
        place = after;
        own += 2;
      }
    }
    above = row;
  }
  put(endOfRow);
  put(endOfRow);
  return bytes.slice(0, Math.ceil(at / 8));
}

/** What lies inside a window of the picture. Rows and columns that nobody asked for repeat the nearest one that stays. */
export function cutRows(rows: Rows, { left, top, width, height, spare }: Window): Rows {
  const [from, to] = [left + spare.left, left + width - spare.right];
  const kept = rows.slice(top + spare.top, top + height - spare.bottom).map((row) => {
    const next = row.findIndex((place) => place > from);
    const first = next < 0 ? row.length : next;
    const inside: number[] = first % 2 ? [0] : [];
    for (let one = first; one < row.length && row[one] < to; one += 1) inside.push(row[one] - left);
    return inside;
  });
  const repeat = (row: number[], times: number) => Array.from({ length: times }, () => row);
  return [...repeat(kept[0], spare.top), ...kept, ...repeat(kept[kept.length - 1], spare.bottom)];
}
