// Draws pages onto sheets. A page is not a drawing: it has a turn, a visible part, form fields and comments that
// lie on top of it. All of that is put into one drawing first, as large and as upright as the page is shown.
import { PDFArray, PDFDict, type PDFDocument, type PDFObject, PDFRawStream, type PDFRef, PDFStream } from "pdf-lib";
import { type Copier, copierFor, newDocument } from "./copy";
import { write } from "./document";
import { type Frame, type Matrix, moved, type Size, toShown } from "./frame";
import { frameOf } from "./page-frame";
import { type GridLook, impose, isTurned, type SheetLook } from "./impose";
import { dictAt, drawingOf, itemsOf, key, listAt, nameAt, numberAt, numbersOf, streamAt } from "./low";
import { notesOf } from "./copy";
import type { Tell, Written } from "./pages";

const short = (value: number) => String(Math.round(value * 1e5) / 1e5);
const cm = (matrix: readonly number[]) => `${matrix.map(short).join(" ")} cm`;

const hidden = 2;
const onPaperOnly = 32;

/** The look of a mark on the page, and where it goes. Section 12.5.5 of the PDF standard. */
function lookOf(annot: PDFDict): { look: PDFStream; matrix: Matrix } | undefined {
  const flags = numberAt(annot, "F") ?? 0;
  if (flags & (hidden | onPaperOnly) || ["Popup", "Link"].includes(nameAt(annot, "Subtype") ?? "")) return undefined;
  const looks = dictAt(annot, "AP");
  const states = dictAt(looks, "N");
  const look = streamAt(looks, "N") ?? streamAt(states, nameAt(annot, "AS") ?? "Off");
  const [a, b, c, d] = numbersOf(listAt(annot, "Rect"));
  const box = numbersOf(listAt(look?.dict, "BBox"));
  if (!look || ![a, b, c, d, ...box].every(Number.isFinite) || box.length < 4) return undefined;
  const own = numbersOf(listAt(look.dict, "Matrix"));
  const matrix = (own.length === 6 && own.every(Number.isFinite) ? own : [1, 0, 0, 1, 0, 0]) as unknown as Matrix;
  const corners = [[box[0], box[1]], [box[2], box[1]], [box[2], box[3]], [box[0], box[3]]].map(([x, y]) => moved(matrix, x, y));
  const [left, right] = [Math.min(...corners.map(({ x }) => x)), Math.max(...corners.map(({ x }) => x))];
  const [low, high] = [Math.min(...corners.map(({ y }) => y)), Math.max(...corners.map(({ y }) => y))];
  if (right - left < 1e-6 || high - low < 1e-6) return undefined;
  const across = Math.abs(c - a) / (right - left);
  const up = Math.abs(d - b) / (high - low);
  return { look, matrix: [across, 0, 0, up, Math.min(a, c) - left * across, Math.min(b, d) - low * up] };
}

/** One page as a drawing in another document. Its lower left corner is 0, 0, and it is as large as `size`. */
export function pageAsDrawing(from: PDFDocument, index: number, to: PDFDocument, copier: Copier): { ref: PDFRef; size: Size } {
  const page = from.getPage(index);
  const { node } = page;
  const { context } = to;
  const frame: Frame = frameOf(page);
  const { x, y, width, height } = frame.box;
  const box = context.obj([x, y, x + width, y + height]);
  const parts = PDFDict.withContext(context);

  const draw = (contents: PDFObject | undefined): PDFRef[] => {
    const single = contents instanceof PDFArray && contents.size() === 1 ? contents.lookup(0) : contents;
    const dress = (stream: PDFRawStream): PDFRef => {
      const { dict } = stream;
      dict.set(key("Type"), key("XObject"));
      dict.set(key("Subtype"), key("Form"));
      dict.set(key("BBox"), box);
      const resources = node.Resources();
      dict.set(key("Resources"), resources ? copier.copy(resources) : PDFDict.withContext(context));
      const group = dictAt(node, "Group");
      if (group) dict.set(key("Group"), copier.copy(group));
      return context.register(stream);
    };
    // One piece can stay packed as it is.
    if (single instanceof PDFRawStream) return [dress(copier.copy(single) as PDFRawStream)];
    const whole = drawingOf(contents);
    if (whole) return whole.length ? [dress(context.flateStream(whole))] : [];
    return itemsOf(contents instanceof PDFArray ? contents : undefined).flatMap((part) => (part instanceof PDFRawStream ? [dress(copier.copy(part) as PDFRawStream)] : []));
  };

  const lines = draw(node.Contents()).map((ref, part) => {
    parts.set(key(`P${part}`), ref);
    return `/P${part} Do`;
  });
  itemsOf(listAt(node, "Annots")).forEach((annot, number) => {
    const found = annot instanceof PDFDict ? lookOf(annot) : undefined;
    if (!found) return;
    const ref = from.context.getObjectRef(found.look);
    const look = copier.copy(ref ?? found.look);
    if (look instanceof PDFStream) {
      look.dict.set(key("Subtype"), key("Form"));
      parts.set(key(`A${number}`), context.register(look));
    } else parts.set(key(`A${number}`), look);
    lines.push(`q ${cm(found.matrix)} /A${number} Do Q`);
  });
  const resources = PDFDict.withContext(context);
  resources.set(key("XObject"), parts);
  const drawing = context.flateStream(lines.join("\n"), { Type: "XObject", Subtype: "Form", FormType: 1, BBox: box, Matrix: context.obj([...toShown(frame)]), Resources: resources });
  return { ref: context.register(drawing), size: { width: frame.width, height: frame.height } };
}

export async function sheets(doc: PDFDocument, look: SheetLook, tell: Tell = () => undefined): Promise<Written> {
  const sizes = doc.getPages().map((page): Size => frameOf(page));
  const sides = impose(sizes, look);
  const out = await newDocument();
  const copier = copierFor(doc, out);
  const drawn = new Map<number, { ref: PDFRef; size: Size }>();
  for (const [index, side] of sides.entries()) {
    const page = out.addPage([side.size.width, side.size.height]);
    const lines: string[] = isTurned(side, look) ? [cm([-1, 0, 0, -1, side.size.width, side.size.height])] : [];
    for (const { page: number, at } of side.slots) {
      if (number === null || !at) continue;
      const one = drawn.get(number) ?? pageAsDrawing(doc, number, out, copier);
      drawn.set(number, one);
      const name = page.node.newXObject("Page", one.ref);
      lines.push(`q ${cm([at.width / one.size.width, 0, 0, at.height / one.size.height, at.x, at.y])} ${name.toString()} Do Q`);
      if ((look as GridLook).lines) lines.push(`q 0.4 w 0.55 G ${[at.x, at.y, at.width, at.height].map(short).join(" ")} re S Q`);
    }
    copier.finish();
    page.node.set(key("Contents"), out.context.register(out.context.flateStream(lines.join("\n"))));
    if (index % 8 === 0) tell(index / sides.length);
  }
  // Layers that are switched off have to stay off.
  const layers = dictAt(doc.catalog, "OCProperties");
  if (layers) {
    out.catalog.set(key("OCProperties"), out.context.register(copier.copy(layers)));
    copier.finish();
  }
  if (look.kind === "booklet") {
    // Printing dialogs that know this entry choose the right way to turn the sheets by themselves.
    out.catalog.set(key("ViewerPreferences"), out.context.obj({ Duplex: look.flip === "long" ? "DuplexFlipLongEdge" : "DuplexFlipShortEdge", PrintScaling: "None" }));
  }
  return { bytes: await write(out), pages: sides.length, notes: notesOf(doc).filter((note) => note === "signature" || note === "attachments") };
}
