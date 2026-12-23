import { describe, expect, it } from "vitest";
import { black, cutRows, fax, type Rows, unfax, white } from "./fax";

/** Rows as they look, white as a point. */
const drawn = (rows: Rows | undefined, columns: number) =>
  rows?.map((row) => [...row, columns].reduce(({ line, at }, place, index) => ({ line: line + (index % 2 ? "#" : ".").repeat(place - at), at: place }), { line: "", at: 0 }).line);
const rowsOf = (lines: readonly string[]): Rows => lines.map((line) => [...line].flatMap((one, x) => (one !== (line[x - 1] ?? ".") ? [x] : [])));
const picture = [
  "........................................",
  "..######....####....##....##............",
  "..##..##...##..##...##....##............",
  "..##.......##..##....##..##.............",
  "..####.....######.....####..............",
  "..##.......##..##....##..##.............",
  "..##.......##..##...##....##............",
  "..##.......##..##...##....##............",
  "........................................",
  "########################################",
  "#......................................#",
  "########################################",
  ".#.#.#.#.#.#.#.#.#.#.#.#.#.#.#.#.#.#.#.#",
  "#.#.#.#.#.#.#.#.#.#.#.#.#.#.#.#.#.#.#.#.",
];
const look = { columns: 40, rows: picture.length, k: -1, aligned: false };
const none = { left: 0, right: 0, top: 0, bottom: 0 };

/** The older ways, as scanners write them: rows by themselves, or every second one seen from the row above. */
function older(k: number, { ends = false, aligned = false } = {}): Uint8Array {
  let bits = "";
  const run = (length: number, codes: ReadonlyMap<number, string>) => (length > 63 ? codes.get(length - (length % 64)) : "") + (codes.get(length % 64) ?? "");
  for (const [index, row] of rowsOf(picture).entries()) {
    if (aligned) bits = bits.padEnd(Math.ceil(bits.length / 8) * 8, "0");
    const alone = k === 0 || index % 2 === 0;
    if (ends) bits += "000000000001";
    if (k > 0) bits += alone ? "1" : "0";
    if (alone) bits += [...row, 40].map((place, at) => run(place - (row[at - 1] ?? 0), at % 2 ? black.codes : white.codes)).join("");
    else {
      // The second row of two, without the row before it and the sign for the end.
      const both = [...fax(rowsOf([picture[index - 1], picture[index]]), 40)].map((byte) => byte.toString(2).padStart(8, "0")).join("");
      const first = [...fax(rowsOf([picture[index - 1]]), 40)].map((byte) => byte.toString(2).padStart(8, "0")).join("");
      const end = "000000000001".repeat(2);
      bits += both.slice(first.lastIndexOf(end), both.lastIndexOf(end));
    }
  }
  return Uint8Array.from(bits.match(/.{1,8}/g) ?? [], (byte) => Number.parseInt(byte.padEnd(8, "0"), 2));
}

describe("a fax", () => {
  it("is read as another program wrote it", () => {
    // Written by libtiff.
    const bytes = new Uint8Array(Buffer.from("97236cde6fcef408bffc7db4b0e362b0a77a045ffe937ffe2222326a0d9285f1b28728728728728728728728728728728728728728728728728728709524924924924924924924924924924a002002", "hex"));
    expect(drawn(unfax(bytes, look), 40)).toEqual(picture);
    expect(fax(rowsOf(picture), 40)).toEqual(bytes);
  });
  it("comes back as it was, with runs of every length", () => {
    for (const { codes } of [white, black]) for (const code of codes.values()) expect([...codes.values()].filter((one) => one.startsWith(code))).toHaveLength(1);
    for (let length = 1; length < 5300; length += length < 140 ? 1 : 61) {
      const columns = 2 * length + 40;
      const rows = [[length, length + 1, 2 * length + 1], [1, length + 1], [], [0]];
      expect(unfax(fax(rows, columns), { ...look, columns, rows: 4 })).toEqual(rows);
    }
  });
  it("is also read in the older ways", () => {
    for (const [k, how] of [[0, {}], [0, { ends: true }], [0, { aligned: true }], [4, { ends: true }], [4, {}]] as const)
      expect(drawn(unfax(older(k, how), { ...look, k, aligned: "aligned" in how }), 40)).toEqual(picture);
  });
  it("is cut like any other picture", () => {
    const window = { left: 3, top: 2, width: 30, height: 9 };
    const cut = cutRows(rowsOf(picture), { ...window, spare: none });
    expect(drawn(unfax(fax(cut, 30), { ...look, columns: 30, rows: 9 }), 30)).toEqual(picture.slice(2, 11).map((line) => line.slice(3, 33)));
    // What nobody asked for repeats what stands beside it.
    const lines = drawn(cutRows(rowsOf(picture), { ...window, spare: { left: 9, right: 12, top: 1, bottom: 3 } }), 30);
    expect(lines).toEqual([3, 3, 4, 5, 6, 7, 7, 7, 7].map((row) => picture[row][12].repeat(9) + picture[row].slice(12, 21) + picture[row][20].repeat(12)));
  });
  it("is refused when it is cut off or damaged", () => {
    const bytes = fax(rowsOf(picture), 40);
    expect(unfax(bytes.slice(0, 40), look)).toBeUndefined();
    expect(unfax(new Uint8Array(200), look)).toBeUndefined();
    expect(unfax(bytes, { ...look, columns: 39 })).toBeUndefined();
    expect(unfax(bytes, { ...look, rows: 15 })).toBeUndefined();
  });
});
