// Cuts pages to a frame. A PDF page can say which part of it is shown, and most programs that "crop" stop there:
// the rest is out of sight and still in the file. Here it is taken out, unless somebody wants it to come back.
import { PDFArray, PDFDict, type PDFDocument, PDFName } from "pdf-lib";
import { bind } from "./copy";
import { Cutter, nothingKnown } from "./cut";
import { write } from "./document";
import { short } from "./drawing";
import { type Box, boxInFile } from "./frame";
import { frameOf, sheetOf } from "./page-frame";
import { drawingOf, itemsOf, key, listAt, numbersOf } from "./low";
import { brokenBy, everyPage, type Tell, type Written } from "./pages";
import { Trouble } from "./say";
import { embed, type Picture } from "./stamp";

export type CropJob = {
  /** One for each page as it is shown, in points from its lower left corner. Null leaves the page as it is. */
  frames: readonly (Box | null)[];
  /** Keep what is outside in the file, only out of sight. */
  hide?: boolean;
  /** Pictures of what is inside the frame, for pages that could not be cut in any other way. */
  painted?: Readonly<Record<number, Picture>>;
};
export type Cropped = Written & {
  /** Pages of which something outside the frame could not be taken out. Paint them, and try again. */
  unsure: number[];
};

const smallest = 9;
const round = (value: number) => Math.round(value * 100) / 100;

export async function crop(doc: PDFDocument, { frames, hide = false, painted = {} }: CropJob, tell: Tell = () => undefined): Promise<Cropped> {
  const { context } = doc;
  const pages = doc.getPages();
  if (!frames.some(Boolean)) throw new Trouble("Draw a frame first, or let the white margins be found.");
  const unsure: number[] = [];
  const known = nothingKnown();
  for (const [index, page] of pages.entries()) {
    const shown = frames[index];
    if (!shown) continue;
    if (shown.width < smallest || shown.height < smallest) throw new Trouble("The frame on page {page} is too small.", { page: index + 1 });
    const { node } = page;
    const inFile = boxInFile(frameOf(page), shown);
    const box = { x: round(inFile.x), y: round(inFile.y), width: round(inFile.width), height: round(inFile.height) };
    const corners = context.obj([box.x, box.y, round(box.x + box.width), round(box.y + box.height)]);
    for (const name of ["TrimBox", "BleedBox", "ArtBox", "Thumb"]) node.delete(key(name));
    node.set(key("CropBox"), corners);
    if (hide) continue;

    const sheet = sheetOf(page);
    node.set(key("MediaBox"), corners);
    const whole = box.x <= sheet.x + 0.01 && box.y <= sheet.y + 0.01 && box.x + box.width >= sheet.x + sheet.width - 0.01 && box.y + box.height >= sheet.y + sheet.height - 0.01;
    // Things may also lie beside the sheet, so a page is looked at even when the frame is as large as it.
    const contents = drawingOf(node.Contents());
    const resources = node.Resources();
    const picture = painted[index];
    if (picture) {
      const { ref } = await embed(doc, picture);
      node.set(key("Resources"), context.obj({ XObject: { Page: ref } }));
      node.set(key("Contents"), context.register(context.flateStream(`q ${[box.width, 0, 0, box.height, box.x, box.y].map(short).join(" ")} cm /Page Do Q`)));
    } else if (contents) {
      const cutter = new Cutter(context, box, known);
      const cut = await cutter.cut(contents, resources);
      if (cutter.unsure.size && !whole) unsure.push(index);
      node.set(key("Contents"), context.register(context.flateStream(cut.bytes)));
      node.set(key("Resources"), cut.resources);
    } else unsure.push(index);

    // Links, comments and fields that lie outside.
    const marks = itemsOf(listAt(node, "Annots"));
    if (marks.length) {
      const list = PDFArray.withContext(context);
      const own = listAt(node, "Annots");
      marks.forEach((mark, at) => {
        const [a, b, c, d] = mark instanceof PDFDict ? numbersOf(listAt(mark, "Rect")) : [];
        const outside = Number.isFinite(a + b + c + d) && (Math.max(a, c) <= box.x || Math.min(a, c) >= box.x + box.width || Math.max(b, d) <= box.y || Math.min(b, d) >= box.y + box.height);
        const one = own?.get(at);
        if (!outside && one) list.push(one);
      });
      node.set(key("Annots"), list);
    }
    for (const name of ["PieceInfo", "Metadata", "StructParents", "B"]) node.delete(PDFName.of(name));
    tell((index + 1) / pages.length);
  }
  if (hide) return { bytes: await write(doc), pages: pages.length, notes: brokenBy(doc), unsure };
  // Written anew, so that nothing that belongs to a removed part comes along: fields, old versions, notes for screen readers.
  const { doc: made, notes } = await bind([{ doc, pages: everyPage(doc) }], { info: true, attachments: true, strict: true });
  return { bytes: await write(made), pages: pages.length, notes, unsure };
}
