import { describe, expect, it } from "vitest";
import { about } from "@/sample/about";
import { samplePages } from "@/sample/pieces";
import { wordCount } from "./reading";
import { textsOf, whole } from "./texts";

const plain = { paragraphs: true, hyphens: true, heads: false };

describe("the text of a document", () => {
  const pages = samplePages("book");
  it("has every word of the sample once", () => {
    expect(wordCount(whole(textsOf(pages, plain)))).toBe(about.book.words);
  });
  it("reads columns one after the other and joins divided words", () => {
    const text = textsOf(pages, plain)[1].join("\n\n");
    // The first column ends with "about it." before the second begins with "None of this".
    expect(text.indexOf("Every map has one correct")).toBeLessThan(text.indexOf("None of this is your fault"));
    expect(text).toContain("machine has never said a word about it.");
    expect(text).toContain("Paper remembers how it was");
  });
  it("keeps the lines as they stand when somebody wants them", () => {
    const text = textsOf(pages, { ...plain, paragraphs: false, hyphens: false })[1].join("\n");
    expect(text).toContain("Pa-\nper remembers how it was");
  });
  it("writes the numbers of the pages between them", () => {
    const text = whole([["One", "Two"], [], ["Three"]], (page) => `Page ${page + 1}`);
    expect(text).toBe("Page 1\n\nOne\n\nTwo\n\n\nPage 2\n\n\nPage 3\n\nThree\n");
    expect(whole([["One"], [], ["Two"]])).toBe("One\n\nTwo\n");
    expect(whole([[], []])).toBe("");
  });
});
