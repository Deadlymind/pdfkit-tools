// Printing on pages: numbers, words and pictures.
import { concatTransformationMatrix, drawObject, type PDFDocument, type PDFFont, type PDFPage, type PDFRawStream, type PDFRef, popGraphicsState, pushGraphicsState, setGraphicsState, StandardFonts } from "pdf-lib";
import { spaceFor } from "./colours";
import { bare, notesInPicture, turnMatrix } from "./exif";
import { after, type Matrix, type Size, toFile } from "./frame";
import { frameOf } from "./page-frame";
import { key, nameAt } from "./low";
import { embedPng } from "./png";
import { brokenBy, type Tell, type Written } from "./pages";
import { type Corner, type Face, heights, type Layout, numberAt, type PictureStamp, pictureStamps, stampSize, textStamps } from "./place";
import { write } from "./document";
import { Trouble } from "./say";
import { widthOf } from "./widths";

const fonts: Record<Face, StandardFonts> = {
  helvetica: StandardFonts.Helvetica,
  "helvetica-bold": StandardFonts.HelveticaBold,
  times: StandardFonts.TimesRomanBold,
  courier: StandardFonts.CourierBold,
};
const quiet: Tell = () => undefined;

export function colourOf(hex: string): [number, number, number] {
  const short = /^#?([\da-f])([\da-f])([\da-f])$/i.exec(hex);
  const long = /^#?([\da-f]{2})([\da-f]{2})([\da-f]{2})$/i.exec(short ? `#${short[1]}${short[1]}${short[2]}${short[2]}${short[3]}${short[3]}` : hex);
  return long ? [1, 2, 3].map((part) => Number.parseInt(long[part], 16) / 255) as [number, number, number] : [0, 0, 0];
}

/** A picture of words that the built-in typefaces cannot write. Its size is measured in heights of the type. */
export type Drawn = { png: Uint8Array; width: number; height: number };
/** Something that can be put on pages again and again: it is `size` large at a size of type of 1. */
type Mark = { ref: PDFRef; size: Size };

/** A drawing that other drawings can use, with its own list of what it needs. */
function form(doc: PDFDocument, box: [number, number, number, number], drawing: string, resources: Record<string, PDFRef>, kind: "Font" | "XObject"): PDFRef {
  const { context } = doc;
  return context.register(context.flateStream(drawing, { Type: "XObject", Subtype: "Form", FormType: 1, BBox: box, Resources: context.obj({ [kind]: context.obj(resources) }) }));
}
const short = (value: number) => String(Math.round(value * 1e5) / 1e5);

function textMark(doc: PDFDocument, font: PDFFont, face: Face, text: string, colour: string): Mark {
  const width = widthOf(text, face);
  const height = heights[face];
  const [red, green, blue] = colourOf(colour).map(short);
  // Drawn a hundred times larger: readers round small numbers.
  const drawing = `${red} ${green} ${blue} rg\nBT /F 100 Tf ${font.encodeText(text).toString()} Tj ET`;
  return { ref: form(doc, [-20, -40, width * 100 + 20, 120], drawing, { F: font.ref }, "Font"), size: { width, height } };
}
async function drawnMark(doc: PDFDocument, { png, width, height }: Drawn): Promise<Mark> {
  const { ref } = await embedPng(doc, png);
  return { ref: form(doc, [0, 0, width * 100, height * 100], `q ${short(width * 100)} 0 0 ${short(height * 100)} 0 0 cm /I Do Q`, { I: ref }, "XObject"), size: { width, height } };
}

/** Lets things show through. One entry for each opacity is enough for the whole document. */
function glass(doc: PDFDocument, opacity: number): PDFRef | undefined {
  return opacity >= 1 ? undefined : doc.context.register(doc.context.obj({ Type: "ExtGState", ca: opacity, CA: opacity }));
}

/** Puts a thing on a page once for each matrix. The matrices are in points of the page as shown. */
function print(page: PDFPage, thing: PDFRef, at: readonly Matrix[], look?: PDFRef): void {
  const frame = frameOf(page);
  page.node.normalize();
  const name = page.node.newXObject("Mark", thing);
  const state = look ? [setGraphicsState(page.node.newExtGState("Look", look))] : [];
  const file = toFile(frame);
  page.pushOperators(
    pushGraphicsState(),
    ...state,
    ...at.flatMap((matrix) => [pushGraphicsState(), concatTransformationMatrix(...after(matrix, file)), drawObject(name), popGraphicsState()]),
    popGraphicsState(),
  );
  page.node.delete(key("Thumb"));
}

/** Turned counter-clockwise by `angle` around its middle, which lies at `x`, `y`. `scale` is applied first. */
export function around({ x, y }: { x: number; y: number }, size: Size, angle: number, scale: number): Matrix {
  const turn = (angle * Math.PI) / 180;
  const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
  const [a, b, c, d] = [cos * scale, sin * scale, -sin * scale, cos * scale];
  const [w, h] = [size.width / 2, size.height / 2];
  return [a, b, c, d, x - w * cos + h * sin, y - w * sin - h * cos];
}

function targets(doc: PDFDocument, pages: readonly number[]): number[] {
  const count = doc.getPageCount();
  if (!pages.length) throw new Trouble("Select at least one page.");
  if (pages.some((page) => !Number.isInteger(page) || page < 0 || page >= count)) throw new Trouble("The page selection does not match this document. Reload the file and try again.");
  return [...new Set(pages)].sort((a, b) => a - b);
}
const written = async (doc: PDFDocument): Promise<Written> => ({ bytes: await write(doc), pages: doc.getPageCount(), notes: brokenBy(doc) });

export type NumberJob = {
  /** Pages counted from 0, and what is printed on each. */
  labels: readonly { page: number; text: string }[];
  /** Pictures of the labels that the typefaces cannot write. */
  drawn?: Record<string, Drawn>;
  corner: Corner;
  /** Left and right change places on every second page of the document. */
  mirror?: boolean;
  size: number;
  margin: number;
  colour: string;
  face: Face;
};

export async function number(doc: PDFDocument, job: NumberJob, tell = quiet): Promise<Written> {
  targets(doc, job.labels.map(({ page }) => page));
  const pages = doc.getPages();
  const font = await doc.embedFont(fonts[job.face]);
  const marks = new Map<string, Mark>();
  for (const [index, { page, text }] of job.labels.entries()) {
    const drawn = job.drawn?.[text];
    const mark = marks.get(text) ?? (drawn ? await drawnMark(doc, drawn) : textMark(doc, font, job.face, text, job.colour));
    marks.set(text, mark);
    const size = { width: mark.size.width * job.size, height: mark.size.height * job.size };
    const { x, y } = numberAt(frameOf(pages[page]), size, page, job);
    print(pages[page], mark.ref, [[job.size / 100, 0, 0, job.size / 100, x, y]]);
    if (index % 20 === 0) tell(index / job.labels.length);
  }
  return written(doc);
}

export type TextJob = {
  text: string;
  drawn?: Drawn;
  face: Face;
  /** For a page as wide as A4. Other pages get the same share of their width. */
  size: number;
  colour: string;
  opacity: number;
  /** Counter-clockwise, as shown. */
  angle: number;
  layout: Layout;
  pages: readonly number[];
};
export async function stampText(doc: PDFDocument, job: TextJob, tell = quiet): Promise<Written> {
  const text = job.text.replace(/\s+/g, " ").trim();
  if (!text) throw new Trouble("Enter the watermark text.");
  const chosen = targets(doc, job.pages);
  const pages = doc.getPages();
  const font = job.drawn ? undefined : await doc.embedFont(fonts[job.face]);
  const mark = job.drawn ? await drawnMark(doc, job.drawn) : textMark(doc, font as PDFFont, job.face, text, job.colour);
  const look = glass(doc, job.opacity);
  chosen.forEach((index, done) => {
    const frame = frameOf(pages[index]);
    const size = stampSize(frame, mark.size, job);
    const words = { width: mark.size.width * size, height: mark.size.height * size };
    print(pages[index], mark.ref, textStamps(frame, words, job.layout).map((spot) => around(spot, words, job.angle, size / 100)), look);
    if (done % 20 === 0) tell(done / chosen.length);
  });
  return written(doc);
}

export type PictureKind = "jpeg" | "png";
export type Picture = { name: string; bytes: Uint8Array; kind: PictureKind };
/** Paints a picture again that a PDF cannot hold as it is. Only a browser can do that. */
export type Repaint = (picture: Picture) => Promise<Uint8Array>;

/** A picture as it is meant to be seen: photos carry a note on how the camera was held. */
export type Upright = { ref: PDFRef; orientation: number; size: Size };
export async function embed(doc: PDFDocument, picture: Picture, repaint?: Repaint): Promise<Upright> {
  const { orientation } = notesInPicture(picture.bytes);
  const seen = ({ ref, width, height }: { ref: PDFRef } & Size, turned: number): Upright => ({ ref, orientation: turned, size: turned > 4 ? { width: height, height: width } : { width, height } });
  try {
    if (picture.kind === "png") return seen(await embedPng(doc, picture.bytes), 1);
    const { photo, profile } = bare(picture.bytes);
    const image = await doc.embedJpg(photo);
    await image.embed();
    const dict = (doc.context.lookup(image.ref) as PDFRawStream).dict;
    const parts = { DeviceGray: 1, DeviceRGB: 3 }[nameAt(dict, "ColorSpace") ?? ""] as 1 | 3 | undefined;
    if (parts) dict.set(key("ColorSpace"), spaceFor(doc, parts, profile));
    return seen(image, orientation);
  } catch {
    // What the browser paints is upright already.
    const again = await repaint?.(picture).catch(() => undefined);
    if (!again) throw new Trouble("“{name}” could not be read as an image.", { name: picture.name });
    return seen(await embedPng(doc, again), 1);
  }
}
/** Draws a picture upright into a box. */
export const pictureMatrix = (orientation: number, { x, y, width, height }: { x: number; y: number } & Size): Matrix => after(turnMatrix(orientation), [width, 0, 0, height, x, y]);

export type PictureJob = PictureStamp & { opacity: number; angle: number; pages: readonly number[] };
export async function stampPicture(doc: PDFDocument, picture: Picture, job: PictureJob, repaint?: Repaint, tell = quiet): Promise<Written> {
  const chosen = targets(doc, job.pages);
  const pages = doc.getPages();
  const { ref, orientation, size } = await embed(doc, picture, repaint);
  const shape = size.height / size.width;
  const upright = pictureMatrix(orientation, { x: 0, y: 0, width: 100, height: 100 * shape }).map(short).join(" ");
  const mark = form(doc, [0, 0, 100, 100 * shape], `q ${upright} cm /I Do Q`, { I: ref }, "XObject");
  const look = glass(doc, job.opacity);
  chosen.forEach((index, done) => {
    const { size: box, at } = pictureStamps(frameOf(pages[index]), shape, job);
    print(pages[index], mark, at.map((spot) => around(spot, box, job.angle, box.width / 100)), look);
    if (done % 20 === 0) tell(done / chosen.length);
  });
  return written(doc);
}
