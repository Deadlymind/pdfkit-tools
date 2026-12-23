import { describe, expect, it } from "vitest";
import { form, insides, layers, PDFDocument, placesIn, plain, turned, wordsIn } from "../../e2e/papers";
import { load } from "./document";
import { bestGrid, type BookletLook, foldedOrder, type GridLook, impose } from "./impose";
import { dictAt, listAt } from "./low";
import { papers } from "./place";
import { sheets } from "./sheets";

const open = (bytes: Uint8Array) => load(bytes, "file.pdf");
const book = (more: Partial<BookletLook> = {}): BookletLook => ({ kind: "booklet", paper: "a4", binding: "left", fold: 0, margin: 0, flip: "short", ...more });
const grid = (more: Partial<GridLook> = {}): GridLook => ({ kind: "grid", paper: "a4", count: 4, order: "rows", reversed: false, margin: 0, lines: false, ...more });
const a5 = { width: 420, height: 595 };
const pages = (count: number) => Array.from({ length: count }, () => a5);
const order = (sides: ReturnType<typeof impose>) => sides.map(({ slots }) => slots.map(({ page }) => (page === null ? "-" : page + 1)).join(" "));

/** Folds the printed sheets by hand: lays them on top of each other, closes them, and turns page after page. */
function leaf(sides: ReturnType<typeof impose>): (number | null)[] {
  const fronts = sides.filter(({ back }) => !back);
  const backs = sides.filter(({ back }) => back);
  const read: (number | null)[] = [];
  // The first half is on the right of each front and the left of its back, from the outer sheet to the inner one.
  fronts.forEach((side, index) => read.push(side.slots[1].page, backs[index].slots[0].page));
  for (let index = fronts.length - 1; index >= 0; index -= 1) read.push(backs[index].slots[1].page, fronts[index].slots[0].page);
  return read;
}

describe("booklets", () => {
  it("read from 1 to the last page once they are folded", () => {
    for (const count of [4, 8, 12, 32]) expect(leaf(impose(pages(count), book()))).toEqual(Array.from({ length: count }, (_, index) => index));
    expect(order(impose(pages(8), book()))).toEqual(["8 1", "2 7", "6 3", "4 5"]);
  });
  it("leave the missing pages of the last sheet empty", () => {
    expect(leaf(impose(pages(6), book()))).toEqual([0, 1, 2, 3, 4, 5, null, null]);
    expect(order(impose(pages(1), book()))).toEqual(["- 1", "- -"]);
  });
  it("change sides for books that open to the right", () => {
    expect(order(impose(pages(4), book({ binding: "right" })))).toEqual(["1 4", "3 2"]);
  });
  it("fold a thick book in portions", () => {
    const sides = impose(pages(20), book({ fold: 2 }));
    expect(order(sides)).toEqual(["8 1", "2 7", "6 3", "4 5", "16 9", "10 15", "14 11", "12 13", "20 17", "18 19"]);
    expect(sides.at(-1)?.sheet).toBe(4);
  });
  it("know the order of a single sheet", () => {
    expect(foldedOrder(4)).toEqual([[[3, 0], [1, 2]]]);
  });
  it("are written as sheets of two pages, in the right places", async () => {
    const { bytes, pages: count } = await sheets(await open(await plain(8)), book());
    expect(count).toBe(4);
    expect(await wordsIn(bytes)).toEqual(["Sheet 8 Sheet 1", "Sheet 2 Sheet 7", "Sheet 6 Sheet 3", "Sheet 4 Sheet 5"]);
    const [left, right] = await placesIn(bytes, 1);
    expect([Math.round(left.page.width), Math.round(left.page.height)]).toEqual([842, 595]);
    expect(left.x).toBeCloseTo(48, 0);
    expect(right.x).toBeCloseTo(842 / 2 + 48, 0);
  });
  it("turn the backs over for printers that flip on the long side", async () => {
    const { bytes } = await sheets(await open(await plain(4)), book({ flip: "long" }));
    expect((await placesIn(bytes, 1)).every(({ angle }) => angle === 0)).toBe(true);
    expect((await placesIn(bytes, 2)).every(({ angle }) => angle === 180)).toBe(true);
  });
});

describe("several pages on a side", () => {
  it("turn the paper so that the pages stay as large as possible", () => {
    expect(bestGrid(a5, papers.a4, 2, 0)).toMatchObject({ across: 2, down: 1, size: { width: papers.a4.height, height: papers.a4.width } });
    expect(bestGrid(a5, papers.a4, 4, 0)).toMatchObject({ across: 2, down: 2, size: papers.a4 });
    expect(bestGrid({ width: 960, height: 540 }, papers.a4, 6, 0)).toMatchObject({ across: 2, down: 3 });
  });
  it("go in rows, in columns, and from the right", () => {
    const places = (look: GridLook) => impose(pages(4), look)[0].slots.map(({ box }) => `${box.x > 100 ? "right" : "left"} ${box.y > 100 ? "top" : "bottom"}`);
    expect(places(grid())).toEqual(["left top", "right top", "left bottom", "right bottom"]);
    expect(places(grid({ order: "columns" }))).toEqual(["left top", "left bottom", "right top", "right bottom"]);
    expect(places(grid({ reversed: true }))).toEqual(["right top", "left top", "right bottom", "left bottom"]);
  });
  it("show turned and cut pages the way they look", async () => {
    const { bytes, pages: count } = await sheets(await open(await turned()), grid({ count: 6 }));
    expect(count).toBe(1);
    const found = await placesIn(bytes, 1);
    // Whatever angle the page was stored at, its text keeps the angle a reader shows.
    const before = await Promise.all([1, 2, 3, 4, 5].map(async (page) => (await placesIn(await turned(), page))[0]));
    expect(found.map(({ text, angle }) => [text, angle])).toEqual(before.map(({ text, angle }) => [text, angle]));
  });
  it("print what is filled into a form, and leave out what is hidden", async () => {
    const { bytes } = await sheets(await open(await form()), grid({ count: 4 }));
    const [text] = await wordsIn(bytes);
    expect(text).toContain("Olive Marrow");
    expect(text).toContain("SECRET-41000");
    expect(await insides(bytes)).not.toContain("SECRET-COMMENT");
  });
  it("keep layers switched off", async () => {
    const { bytes } = await sheets(await open(await layers()), grid());
    const doc = await PDFDocument.load(bytes);
    expect(listAt(dictAt(dictAt(doc.catalog, "OCProperties"), "D"), "OFF")?.size()).toBe(1);
  });
});
