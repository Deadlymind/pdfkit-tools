import { describe, expect, it } from "vitest";
import { movedTo, placeAmong } from "@/desk/sort";
import { factOf, type Facts } from "@/desk/facts";
import { pagesOf, pressed, scopeOf } from "../pick";
import { numberIn } from "../number";
import { labelOf } from "./labels";
import { chapterParts, cutBehind, interleaved, isTogether } from "./orders";

const range = (start: number, end = start) => ({ start, end });

describe("cutting a file into parts", () => {
  it("begins a part at every bookmark, and one for what stands before the first", () => {
    expect(chapterParts([2, 5, 5], 8)).toEqual([range(0, 1), range(2, 4), range(5, 7)]);
    expect(chapterParts([0, 3], 4)).toEqual([range(0, 2), range(3)]);
    // A bookmark that leads behind the last page belongs to no part.
    expect(chapterParts([1, 9], 4)).toEqual([range(0), range(1, 3)]);
  });
  it("cuts behind a page, and joins again where there was a cut", () => {
    const once = cutBehind([range(0, 4)], 1, 5);
    expect(once).toEqual([range(0, 1), range(2, 4)]);
    expect(cutBehind(once, 3, 5)).toEqual([range(0, 1), range(2, 3), range(4)]);
    expect(cutBehind(once, 1, 5)).toEqual([range(0, 4)]);
  });
  it("brings pages that were left out along", () => {
    expect(cutBehind([range(1), range(3, 4)], 1, 6)).toEqual([range(0), range(1, 2), range(3, 4), range(5)]);
  });
});

describe("putting pages in order", () => {
  it("sorts a stack that was scanned in two goes", () => {
    // Three sheets: the fronts 1, 3, 5 and then, with the stack turned over, the backs 6, 4, 2.
    const scanned = [1, 3, 5, 6, 4, 2];
    expect(interleaved([0, 1, 2, 3, 4, 5], true).map((place) => scanned[place])).toEqual([1, 2, 3, 4, 5, 6]);
    expect(interleaved([0, 1, 2, 3, 4, 5], false).map((place) => [1, 3, 5, 2, 4, 6][place])).toEqual([1, 2, 3, 4, 5, 6]);
    // The last back was empty and was not scanned.
    expect(interleaved([0, 1, 2, 3, 4], true).map((place) => [1, 3, 5, 4, 2][place])).toEqual([1, 2, 3, 4, 5]);
  });
  it("moves things to their place among those that stay", () => {
    const list = ["a", "b", "c", "d", "e"];
    const own = (one: string) => one;
    expect(movedTo(list, own, ["b"], 3)).toEqual(["a", "c", "d", "b", "e"]);
    expect(movedTo(list, own, ["e", "b"], 0)).toEqual(["b", "e", "a", "c", "d"]);
    expect(movedTo(list, own, ["a"], 9)).toEqual(["b", "c", "d", "e", "a"]);
    expect(placeAmong(list, ["c"])).toBe(2);
    // Of b, d and e, which stay, only b stands before c.
    expect(placeAmong(list, ["c", "a"])).toBe(1);
    expect([isTogether(list, ["b", "c"]), isTogether(list, ["b", "d"])]).toEqual([true, false]);
  });
});

describe("choosing pages", () => {
  it("adds, takes away, and fills up to the page before", () => {
    expect(pressed([1], 3, null, false)).toEqual([1, 3]);
    expect(pressed([1, 3], 3, 1, false)).toEqual([1]);
    expect(pressed([1], 5, 2, true)).toEqual([1, 2, 3, 4, 5]);
    expect(pressed([4], 0, 4, true)).toEqual([0, 1, 2, 3, 4]);
  });
  it("writes a choice down and reads it again", () => {
    expect(scopeOf([0, 1, 2], 3)).toEqual({ all: true, text: "" });
    const some = scopeOf([0, 2, 3, 4], 9);
    expect(some).toEqual({ all: false, text: "1, 3-5" });
    expect(pagesOf(some, 9).pages).toEqual([0, 2, 3, 4]);
    expect(pagesOf({ all: false, text: "7-" }, 9).pages).toEqual([6, 7, 8]);
    expect(pagesOf({ all: false, text: "12" }, 9).pages).toEqual([]);
    expect(pagesOf({ all: false, text: "12" }, 9).trouble).toBeDefined();
  });
});

describe("numbers", () => {
  it("are read with a comma, a dot, a minus and in any digits", () => {
    expect([numberIn("12,5"), numberIn("12.5"), numberIn("−8"), numberIn("٤٢"), numberIn("१२"), numberIn("90 %")]).toEqual([12.5, 12.5, -8, 42, 12, 90]);
    expect(Number.isNaN(numberIn(""))).toBe(true);
  });
  it("stand on a page in five ways", () => {
    expect((["n", "page-n", "n-of-total", "page-n-of-total", "dash-n"] as const).map((format) => labelOf(format, 3, 8))).toEqual(["3", "Page 3", "3 / 8", "Page 3 of 8", "– 3 –"]);
  });
});

describe("what is said about a file", () => {
  const paper = (count: number, more = {}) => ({ id: "a", name: "a.pdf", size: 1, pages: Array.from({ length: count }, () => ({ width: 595, height: 842 })), ...more }) as Parameters<typeof factOf>[1];
  const facts: Facts = { whole: true, sideways: [{ page: 2, turn: 180 }], words: 1, text: true, author: "" };
  it("is only said when it is known", () => {
    expect(factOf("rotate-pdf", paper(5), undefined)).toBeUndefined();
    expect(factOf("rotate-pdf", paper(5), facts)).toBe("Page 3 stands upside down");
    expect(factOf("rotate-pdf", paper(5), { ...facts, sideways: [{ page: 2, turn: 90 }] })).toBe("Page 3 lies on its side");
    expect(factOf("rotate-pdf", paper(300), { ...facts, whole: false })).toBe("Some pages do not stand upright");
    expect(factOf("pdf-to-text", paper(5), facts)).toBe("1 word to take out");
    expect(factOf("pdf-to-text", paper(5), { ...facts, words: null })).toBeUndefined();
    expect(factOf("edit-metadata", paper(5), facts)).toBeUndefined();
  });
  it("counts the sheets of a booklet: 5 pages take 2, and 9 take 3", () => {
    expect([3, 4, 5, 8, 9].map((count) => factOf("booklet-pdf", paper(count), undefined))).toEqual([1, 1, 2, 2, 3].map((count) => `Folds from ${count} ${count > 1 ? "sheets" : "sheet"} of paper`));
  });
  it("measures the narrowest margin: a tenth of an A4 page is 21 mm", () => {
    expect(factOf("crop-pdf", paper(1), { ...facts, ink: { left: 0.1, top: 0.2, right: 0.8, bottom: 0.8 } })).toBe("At least 21 mm of white all around");
    // 17.8 mm at the top, and more at the other sides.
    expect(factOf("crop-pdf", paper(1), { ...facts, ink: { left: 0.1, top: 0.06, right: 0.8, bottom: 0.8 } })).toBe("At least 17 mm of white all around");
    expect(factOf("crop-pdf", paper(1), { ...facts, ink: { left: 0.02, top: 0.2, right: 0.8, bottom: 0.8 } })).toBeUndefined();
  });
  it("offers nothing that a locked file does not allow", () => {
    expect(factOf("booklet-pdf", paper(5, { locked: "change" }), facts)).toBeUndefined();
    expect(factOf("pdf-to-image", paper(5, { locked: "change" }), facts)).toBe("1240 × 1754 pixels a page at 150 DPI");
  });
});
