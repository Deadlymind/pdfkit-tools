import { describe, expect, it } from "vitest";
import { formatPageSelection, parsePageOrder, parsePageSelection, portions, rangeLabel, rangesOf } from "./ranges";
import { troubleOf } from "./say";

const wrong = (text: string, count = 8) => {
  try {
    return parsePageOrder(text, count);
  } catch (error) {
    return troubleOf(error).text;
  }
};

describe("pages as somebody types them", () => {
  it("are counted from 0, and ranges include both ends", () => {
    expect(parsePageSelection("1-3, 5", 8)).toEqual([0, 1, 2, 4]);
    expect(parsePageSelection(" 2 ;4–5 , 7 ", 8)).toEqual([1, 3, 4, 6]);
  });
  it("may leave one end open, or name the last page", () => {
    expect(parsePageSelection("6-", 8)).toEqual([5, 6, 7]);
    expect(parsePageSelection("-2, last", 8)).toEqual([0, 1, 7]);
    expect(parsePageSelection("7-END", 8)).toEqual([6, 7]);
  });
  it("come once and from the front to the back, or just as they were typed", () => {
    expect(parsePageSelection("3, 1, 2-3", 8)).toEqual([0, 1, 2]);
    expect(parsePageOrder("3, 1, 2-3", 8)).toEqual([2, 0, 1, 2]);
  });
  it("may be written with the digits of other scripts", () => {
    expect(parsePageSelection("٢-٤, ७", 8)).toEqual([1, 2, 3, 6]);
  });
  it("say what is wrong with them", () => {
    expect(wrong("")).toBe("Enter at least one page or page range, e.g. 1-3, 5.");
    expect(wrong("two")).toBe("“{value}” is not a valid page number.");
    expect(wrong("1-3-5")).toBe("“{value}” is not a valid page number.");
    expect(wrong("-")).toBe("“{value}” is not a valid page range.");
    expect(wrong("0")).toBe("Page numbers start at 1.");
    expect(wrong("9")).toBe("“{value}” is out of range — this document has {pages}.");
    expect(wrong("5-2")).toBe("“{value}” is reversed. Write the lower page number first.");
  });
});

describe("pages written down", () => {
  it("join those that are next to each other", () => {
    expect(formatPageSelection([4, 0, 1, 2, 7, 6])).toBe("1-3, 5, 7-8");
    expect(rangesOf([]).map(rangeLabel)).toEqual([]);
  });
  it("can be taken in portions", () => {
    expect(portions(7, 3).map(rangeLabel)).toEqual(["1-3", "4-6", "7"]);
    expect(portions(2, 0).map(rangeLabel)).toEqual(["1", "2"]);
  });
});
