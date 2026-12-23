// A PDF from pictures, one on each page.
import { concatTransformationMatrix, drawObject, popGraphicsState, pushGraphicsState } from "pdf-lib";
import { newDocument } from "./copy";
import { write } from "./document";
import { inchesPerDot, notesInPicture } from "./exif";
import type { Tell, Written } from "./pages";
import { type PicturePage, picturePage } from "./place";
import { Trouble } from "./say";
import { embed, type Picture, pictureMatrix, type Repaint } from "./stamp";

export async function pagesFromPictures(pictures: readonly Picture[], look: PicturePage, repaint?: Repaint, tell: Tell = () => undefined): Promise<Written> {
  if (!pictures.length) throw new Trouble("Add at least one JPG or PNG image.");
  const doc = await newDocument();
  for (const [index, picture] of pictures.entries()) {
    const { ref, orientation, size } = await embed(doc, picture, repaint);
    const scale = inchesPerDot(notesInPicture(picture.bytes).dpi) * 72;
    const { page: paper, at } = picturePage({ width: size.width * scale, height: size.height * scale }, look);
    const page = doc.addPage([paper.width, paper.height]);
    const name = page.node.newXObject("Picture", ref);
    page.pushOperators(pushGraphicsState(), concatTransformationMatrix(...pictureMatrix(orientation, at)), drawObject(name), popGraphicsState());
    tell((index + 1) / pictures.length);
  }
  return { bytes: await write(doc), pages: doc.getPageCount(), notes: [] };
}
