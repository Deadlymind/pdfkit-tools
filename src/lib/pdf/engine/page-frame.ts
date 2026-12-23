// The frame of a page as it is written in a file. frame.ts holds the arithmetic, which needs no library.
import type { PDFPage } from "pdf-lib";
import { type Box, type Frame, frameFrom, turnOf, visibleBox } from "./frame";
import { numberAt, numbersOf } from "./low";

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
