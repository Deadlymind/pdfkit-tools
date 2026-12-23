// The text on the sample documents as pieces on a page, the same that PDF.js finds in their files.
import { type Piece, readPage } from "@/engine/reading";
import type { PageText } from "@/engine/texts";
import type { Sample } from "./about";
import { book, letter, paper } from "./book";

export const samplePieces = (which: Sample, page: number): Piece[] =>
  ((which === "book" ? book : letter)[page] ?? []).flatMap((thing) => (thing[0] === "t" ? [{ text: thing[5], x: thing[1], y: thing[2], width: thing[6], size: thing[3], angle: (thing[8] + 360) % 360 }] : []));
export const samplePages = (which: Sample): PageText[] => (which === "book" ? book : letter).map((_, page) => ({ size: paper, blocks: readPage(samplePieces(which, page), paper) }));
