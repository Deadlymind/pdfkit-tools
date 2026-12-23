import { describe, expect, it } from "vitest";
import { PDFDocument, wordsIn } from "../../e2e/papers";
import { chaptersOf } from "@/engine/chapters";
import { piecesOf } from "@/engine/pieces";
import { directionOf, readPage, textOfBlock, wordCount } from "@/engine/reading";
import { readInfo } from "@/engine/info";
import { about, cards } from "./about";
import { book, letter } from "./book";
import { makeSample } from "./make";
import { samplePieces } from "./pieces";

const written = (pages: typeof book) => pages.map((things) => things.flatMap((thing) => (thing[0] === "t" ? [thing[5]] : [])).join(" "));

describe("the sample documents", () => {
  it.each([["book", book], ["letter", letter]] as const)("say in the file what they say on the desk", async (which, pages) => {
    const bytes = await makeSample(which);
    expect(await wordsIn(bytes)).toEqual(written(pages));
  });
  it.each(["book", "letter"] as const)("are what the desk says about them: %s", async (which) => {
    const bytes = await makeSample(which);
    const doc = await PDFDocument.load(bytes, { updateMetadata: false });
    const { title, author, size, pages, chapters } = about[which];
    expect(bytes).toHaveLength(size);
    expect(doc.getPageCount()).toBe(pages);
    expect(readInfo(doc)).toMatchObject({ title, author });
    expect(chaptersOf(doc)).toEqual(chapters);
  });
  it.each(["book", "letter"] as const)("have the card that the desk shows: %s", async (which) => {
    expect(readInfo(await PDFDocument.load(await makeSample(which), { updateMetadata: false }))).toEqual(cards[which]);
  });
  it.each(["book", "letter"] as const)("have as many words, and pages on their side, as the desk says: %s", async (which) => {
    const { getDocument } = await import("pdfjs-dist/legacy/build/pdf.mjs");
    const doc = await getDocument({ data: await makeSample(which), verbosity: 0 }).promise;
    let words = 0;
    const sideways = [];
    const textOf = (pieces: Parameters<typeof readPage>[0], size: { width: number; height: number }) => readPage(pieces, size).map((block) => textOfBlock(block, { paragraphs: true, hyphens: true })).join("\n\n");
    for (let index = 0; index < doc.numPages; index += 1) {
      const page = await doc.getPage(index + 1);
      const { width, height, transform } = page.getViewport({ scale: 1 });
      const pieces = piecesOf((await page.getTextContent()).items, { width, height, transform, scale: 1 });
      const angle = directionOf(pieces);
      if (angle) sideways.push({ page: index, turn: 360 - angle });
      // The desk reads its own drawing, a visitor's file is read by PDF.js: both have to find the same text.
      expect(textOf(samplePieces(which, index), { width, height })).toBe(textOf(pieces, { width, height }));
      words += wordCount(textOf(pieces, { width, height }));
    }
    expect({ words, sideways }).toEqual({ words: about[which].words, sideways: about[which].sideways });
  });
});
