import {
  degrees,
  PDFArray,
  PDFDict,
  PDFDocument,
  type PDFFont,
  type PDFImage,
  PDFName,
  PDFNull,
  PDFRef,
  rgb,
  StandardFonts,
} from "pdf-lib";

import { type ImageKind, type OutputFile, pdfBlob, UserFacingError, yieldToBrowser } from "@/lib/files";
import { orientationToRotation, readJpegOrientation } from "@/lib/pdf/exif";
import { getPageFrame, hexToRgb01, placeAt, placeCentered } from "@/lib/pdf/placement";
import { type PageRange, rangeLabel } from "@/lib/pdf/ranges";

export type ProgressFn = (fraction: number, label?: string) => void;

const PRODUCER = "PDFKit Tools (pdf-lib)";
const noop: ProgressFn = () => undefined;

/* -------------------------------------------------------------------------- */
/* Loading & saving                                                           */
/* -------------------------------------------------------------------------- */

export async function loadPdf(bytes: Uint8Array, fileName?: string): Promise<PDFDocument> {
  const label = fileName ? `“${fileName}”` : "This file";
  try {
    // updateMetadata: false keeps the original producer/dates untouched.
    return await PDFDocument.load(bytes, { updateMetadata: false });
  } catch (error) {
    const name = (error as { name?: string } | null)?.name ?? "";
    const message = (error as { message?: string } | null)?.message ?? "";
    if (name === "EncryptedPDFError" || /encrypted/i.test(message)) {
      throw new UserFacingError(
        `${label} is encrypted or password-protected. Encrypted PDFs cannot be edited here — remove the protection with the software that created it and try again.`,
      );
    }
    throw new UserFacingError(`${label} is not a valid PDF or it is damaged and cannot be read.`);
  }
}

function createDocument(): Promise<PDFDocument> {
  return PDFDocument.create().then((doc) => {
    doc.setProducer(PRODUCER);
    doc.setCreator("PDFKit Tools");
    return doc;
  });
}

async function save(doc: PDFDocument): Promise<Uint8Array> {
  try {
    return await doc.save({ useObjectStreams: true });
  } catch {
    throw new UserFacingError("The PDF could not be saved. The document structure may be damaged.");
  }
}

/** Carries descriptive document properties over to a derived document. */
function copyDocumentInfo(source: PDFDocument, out: PDFDocument) {
  const read = (fn: () => string | undefined) => {
    try {
      return fn();
    } catch {
      return undefined;
    }
  };
  const title = read(() => source.getTitle());
  const author = read(() => source.getAuthor());
  const subject = read(() => source.getSubject());
  const keywords = read(() => source.getKeywords());
  if (title) out.setTitle(title);
  if (author) out.setAuthor(author);
  if (subject) out.setSubject(subject);
  if (keywords) out.setKeywords([keywords]);
}

/**
 * Takes the links that jump to a page outside `indices` off the pages that are kept, and returns a function
 * that puts them back. The page copier follows such a link and copies its target page, text and all, into
 * the new file as a hidden object: a page that was deleted could still be recovered from the result.
 */
function dropLinksToOtherPages(source: PDFDocument, indices: number[]): () => void {
  const pages = source.getPages();
  const kept = new Set<PDFRef>(indices.map((i) => pages[i].ref));
  const removed: [PDFArray, number, ReturnType<PDFArray["get"]>][] = [];
  for (const i of new Set(indices)) {
    const annots = pages[i].node.Annots();
    if (!annots) continue;
    for (let a = annots.size() - 1; a >= 0; a--) {
      const annot = annots.lookupMaybe(a, PDFDict);
      if (!annot) continue;
      const dest = annot.lookup(PDFName.of("Dest")) ?? annot.lookupMaybe(PDFName.of("A"), PDFDict)?.lookup(PDFName.of("D"));
      const target = dest instanceof PDFArray ? dest.get(0) : undefined;
      if (target instanceof PDFRef && !kept.has(target)) {
        removed.push([annots, a, annots.get(a)]);
        annots.remove(a);
      }
    }
  }
  return () => {
    for (let k = removed.length - 1; k >= 0; k--) removed[k][0].insert(removed[k][1], removed[k][2]);
  };
}

async function copyToNewDocument(source: PDFDocument, indices: number[]): Promise<Uint8Array> {
  const out = await createDocument();
  copyDocumentInfo(source, out);
  let restoreLinks: () => void = () => {};
  try {
    restoreLinks = dropLinksToOtherPages(source, indices);
  } catch {
    // An unusual annotation list: copy the pages as they are.
  }
  // Hide every page that is not kept while the copy runs. Whatever still points at one (a form field, an
  // article thread, a page or chained action) then copies an empty object, not the page and its text.
  const sourcePages = source.getPages();
  const keptRefs = new Set(indices.map((i) => sourcePages[i].ref));
  const hidden = sourcePages.filter((page) => !keptRefs.has(page.ref));
  for (const page of hidden) source.context.assign(page.ref, PDFNull);
  const restore = () => {
    for (const page of hidden) source.context.assign(page.ref, page.node);
    restoreLinks();
  };
  const pages = await out.copyPages(source, indices).finally(restore);
  for (const page of pages) out.addPage(page);
  return save(out);
}

function assertPages(indices: number[], pageCount: number) {
  if (indices.length === 0) throw new UserFacingError("Select at least one page.");
  for (const i of indices) {
    if (!Number.isInteger(i) || i < 0 || i >= pageCount) {
      throw new UserFacingError("The page selection does not match this document. Reload the file and try again.");
    }
  }
}

/* -------------------------------------------------------------------------- */
/* Organize                                                                   */
/* -------------------------------------------------------------------------- */

export interface PdfSource {
  name: string;
  bytes: Uint8Array;
}

export async function mergePdfs(sources: PdfSource[], onProgress: ProgressFn = noop): Promise<Uint8Array> {
  if (sources.length < 2) throw new UserFacingError("Add at least two PDF files to merge.");
  const out = await createDocument();
  for (let i = 0; i < sources.length; i++) {
    const { name, bytes } = sources[i];
    onProgress(i / sources.length, `Adding ${name}`);
    await yieldToBrowser();
    const src = await loadPdf(bytes, name);
    const pages = await out.copyPages(src, src.getPageIndices());
    for (const page of pages) out.addPage(page);
  }
  onProgress(0.95, "Saving merged PDF");
  await yieldToBrowser();
  return save(out);
}

export async function splitPdf(
  bytes: Uint8Array,
  ranges: PageRange[],
  baseName: string,
  onProgress: ProgressFn = noop,
): Promise<OutputFile[]> {
  if (ranges.length === 0) throw new UserFacingError("Enter at least one page range.");
  const src = await loadPdf(bytes);
  const outputs: OutputFile[] = [];
  const pad = String(ranges.length).length;
  for (let i = 0; i < ranges.length; i++) {
    const range = ranges[i];
    onProgress(i / ranges.length, `Creating part ${i + 1} of ${ranges.length}`);
    await yieldToBrowser();
    const indices: number[] = [];
    for (let p = range.start; p <= range.end; p++) indices.push(p);
    assertPages(indices, src.getPageCount());
    const out = await copyToNewDocument(src, indices);
    const label = range.start === range.end ? `page-${rangeLabel(range)}` : `pages-${rangeLabel(range)}`;
    outputs.push({
      name: `${baseName}_${String(i + 1).padStart(pad, "0")}_${label}.pdf`,
      blob: pdfBlob(out),
    });
  }
  onProgress(1);
  return outputs;
}

export async function extractPages(
  bytes: Uint8Array,
  indices: number[],
  onProgress: ProgressFn = noop,
): Promise<Uint8Array> {
  onProgress(0.1, "Reading PDF");
  const src = await loadPdf(bytes);
  assertPages(indices, src.getPageCount());
  onProgress(0.5, "Copying pages");
  await yieldToBrowser();
  return copyToNewDocument(src, indices);
}

export async function deletePages(
  bytes: Uint8Array,
  indicesToDelete: number[],
  onProgress: ProgressFn = noop,
): Promise<Uint8Array> {
  onProgress(0.1, "Reading PDF");
  const src = await loadPdf(bytes);
  const count = src.getPageCount();
  assertPages(indicesToDelete, count);
  const remove = new Set(indicesToDelete);
  if (remove.size >= count) {
    throw new UserFacingError("You can't delete every page — at least one page must remain.");
  }
  onProgress(0.4, "Removing pages");
  await yieldToBrowser();
  // Copying the kept pages into a fresh document (rather than removing pages
  // in place) drops the deleted pages' content, so the file actually shrinks.
  const keep = src.getPageIndices().filter((i) => !remove.has(i));
  return copyToNewDocument(src, keep);
}

export async function reorderPages(
  bytes: Uint8Array,
  order: number[],
  onProgress: ProgressFn = noop,
): Promise<Uint8Array> {
  onProgress(0.1, "Reading PDF");
  const src = await loadPdf(bytes);
  assertPages(order, src.getPageCount());
  onProgress(0.5, "Reordering pages");
  await yieldToBrowser();
  return copyToNewDocument(src, order);
}

/** `rotations[i]` is the extra clockwise rotation for page i (multiple of 90). */
export async function rotatePages(
  bytes: Uint8Array,
  rotations: number[],
  onProgress: ProgressFn = noop,
): Promise<Uint8Array> {
  onProgress(0.1, "Reading PDF");
  const doc = await loadPdf(bytes);
  const pages = doc.getPages();
  pages.forEach((page, i) => {
    const delta = rotations[i] ?? 0;
    if (delta % 360 === 0) return;
    const current = page.getRotation().angle;
    const next = ((((current + delta) % 360) + 360) % 360);
    page.setRotation(degrees(next));
  });
  onProgress(0.6, "Saving PDF");
  await yieldToBrowser();
  return save(doc);
}

/* -------------------------------------------------------------------------- */
/* Images → PDF                                                               */
/* -------------------------------------------------------------------------- */

export type PageSizeOption = "fit" | "a4" | "letter" | "legal";
export type OrientationOption = "auto" | "portrait" | "landscape";
export type MarginOption = "none" | "small" | "large";

export interface ImagesToPdfOptions {
  pageSize: PageSizeOption;
  orientation: OrientationOption;
  margin: MarginOption;
}

export interface ImageSource {
  name: string;
  bytes: Uint8Array;
  kind: ImageKind;
}

const PAGE_SIZES: Record<Exclude<PageSizeOption, "fit">, [number, number]> = {
  a4: [595.28, 841.89],
  letter: [612, 792],
  legal: [612, 1008],
};
const MARGINS: Record<MarginOption, number> = { none: 0, small: 18, large: 42 };
/** PDF pages are limited to 200 × 200 inches. */
const MAX_PAGE_POINTS = 14_400;

async function embedImage(doc: PDFDocument, image: ImageSource): Promise<PDFImage> {
  try {
    return image.kind === "jpeg" ? await doc.embedJpg(image.bytes) : await doc.embedPng(image.bytes);
  } catch {
    // Some unusual encodings (e.g. CMYK progressive JPEG, exotic PNG variants)
    // are not supported natively by pdf-lib; re-encode them via a canvas.
    const png = await reencodeAsPng(image.bytes, image.kind);
    try {
      return await doc.embedPng(png);
    } catch {
      throw new UserFacingError(`“${image.name}” could not be read as an image.`);
    }
  }
}

async function reencodeAsPng(bytes: Uint8Array, kind: ImageKind): Promise<Uint8Array> {
  if (typeof createImageBitmap !== "function") {
    throw new UserFacingError("This image format is not supported by your browser.");
  }
  const blob = new Blob([bytes.slice().buffer as ArrayBuffer], {
    type: kind === "jpeg" ? "image/jpeg" : "image/png",
  });
  let bitmap: ImageBitmap;
  try {
    // "none" keeps the raw pixel orientation; EXIF rotation is applied in the PDF.
    bitmap = await createImageBitmap(blob, { imageOrientation: "none" });
  } catch {
    throw new UserFacingError("An image could not be decoded. It may be damaged.");
  }
  const canvas = document.createElement("canvas");
  canvas.width = bitmap.width;
  canvas.height = bitmap.height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new UserFacingError("Your browser could not prepare the image.");
  ctx.drawImage(bitmap, 0, 0);
  bitmap.close();
  const out = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
  canvas.width = canvas.height = 0;
  if (!out) throw new UserFacingError("Your browser could not convert the image.");
  return new Uint8Array(await out.arrayBuffer());
}

export async function imagesToPdf(
  images: ImageSource[],
  options: ImagesToPdfOptions,
  onProgress: ProgressFn = noop,
): Promise<Uint8Array> {
  if (images.length === 0) throw new UserFacingError("Add at least one JPG or PNG image.");
  const doc = await createDocument();
  const margin = MARGINS[options.margin];

  for (let i = 0; i < images.length; i++) {
    const source = images[i];
    onProgress(i / images.length, `Adding ${source.name}`);
    await yieldToBrowser();

    const image = await embedImage(doc, source);
    const rotation = source.kind === "jpeg" ? orientationToRotation(readJpegOrientation(source.bytes)) : 0;
    const swap = rotation === 90 || rotation === 270;
    // Pixel dimensions as displayed, converted at 96 DPI (1px = 0.75pt).
    const displayW = (swap ? image.height : image.width) * 0.75;
    const displayH = (swap ? image.width : image.height) * 0.75;

    let pageW: number;
    let pageH: number;
    if (options.pageSize === "fit") {
      const shrink = Math.min(1, (MAX_PAGE_POINTS - margin * 2) / Math.max(displayW, displayH));
      pageW = displayW * shrink + margin * 2;
      pageH = displayH * shrink + margin * 2;
    } else {
      const [w, h] = PAGE_SIZES[options.pageSize];
      const landscape =
        options.orientation === "landscape" ||
        (options.orientation === "auto" && displayW > displayH);
      pageW = landscape ? h : w;
      pageH = landscape ? w : h;
    }

    const boxW = Math.max(1, pageW - margin * 2);
    const boxH = Math.max(1, pageH - margin * 2);
    const scale = Math.min(boxW / displayW, boxH / displayH);
    const drawW = displayW * scale; // displayed width
    const drawH = displayH * scale; // displayed height
    const bx = (pageW - drawW) / 2;
    const by = (pageH - drawH) / 2;

    const page = doc.addPage([pageW, pageH]);
    // pdf-lib rotates around the draw origin (x, y), so the origin is moved to
    // the corner that ends up bottom-left after rotation. For 90°/270° the raw
    // image width spans the displayed height.
    if (rotation === 90) {
      page.drawImage(image, { x: bx, y: by + drawH, width: drawH, height: drawW, rotate: degrees(-90) });
    } else if (rotation === 180) {
      page.drawImage(image, { x: bx + drawW, y: by + drawH, width: drawW, height: drawH, rotate: degrees(180) });
    } else if (rotation === 270) {
      page.drawImage(image, { x: bx + drawW, y: by, width: drawH, height: drawW, rotate: degrees(90) });
    } else {
      page.drawImage(image, { x: bx, y: by, width: drawW, height: drawH });
    }
  }

  onProgress(0.95, "Saving PDF");
  await yieldToBrowser();
  return save(doc);
}

/* -------------------------------------------------------------------------- */
/* Page numbers                                                               */
/* -------------------------------------------------------------------------- */

export type NumberPosition =
  | "top-left"
  | "top-center"
  | "top-right"
  | "bottom-left"
  | "bottom-center"
  | "bottom-right";

export type NumberFormat = "n" | "page-n" | "page-n-of-total" | "n-of-total" | "dash-n";

export interface PageNumberOptions {
  position: NumberPosition;
  format: NumberFormat;
  startAt: number;
  fontSize: number;
  margin: number;
  color: string;
  /** Zero-based pages to number. */
  pages: number[];
}

export function formatPageNumber(format: NumberFormat, n: number, total: number): string {
  switch (format) {
    case "page-n":
      return `Page ${n}`;
    case "page-n-of-total":
      return `Page ${n} of ${total}`;
    case "n-of-total":
      return `${n} / ${total}`;
    case "dash-n":
      return `- ${n} -`;
    default:
      return `${n}`;
  }
}

export async function addPageNumbers(
  bytes: Uint8Array,
  options: PageNumberOptions,
  onProgress: ProgressFn = noop,
): Promise<Uint8Array> {
  const doc = await loadPdf(bytes);
  const pages = doc.getPages();
  assertPages(options.pages, pages.length);
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const { r, g, b } = hexToRgb01(options.color);
  const color = rgb(r, g, b);
  const targets = [...new Set(options.pages)].sort((a, b) => a - b);
  const total = options.startAt + targets.length - 1;
  const size = options.fontSize;
  const capHeight = font.heightAtSize(size, { descender: false });

  for (let i = 0; i < targets.length; i++) {
    if (i % 25 === 0) {
      onProgress(i / targets.length, `Numbering page ${i + 1} of ${targets.length}`);
      await yieldToBrowser();
    }
    const page = pages[targets[i]];
    const frame = getPageFrame(page);
    const text = formatPageNumber(options.format, options.startAt + i, total);
    const width = font.widthOfTextAtSize(text, size);
    const m = Math.min(options.margin, frame.visualWidth / 4, frame.visualHeight / 4);
    const [vertical, horizontal] = options.position.split("-") as [string, string];

    const vx =
      horizontal === "left"
        ? m
        : horizontal === "right"
          ? frame.visualWidth - m - width
          : (frame.visualWidth - width) / 2;
    const vy = vertical === "top" ? frame.visualHeight - m - capHeight : m;
    const p = placeAt(frame, vx, vy);
    page.drawText(text, { x: p.x, y: p.y, rotate: degrees(p.rotate), size, font, color });
  }

  onProgress(0.95, "Saving PDF");
  await yieldToBrowser();
  return save(doc);
}

/* -------------------------------------------------------------------------- */
/* Watermarks                                                                 */
/* -------------------------------------------------------------------------- */

export type WatermarkFont = "helvetica" | "helvetica-bold" | "times" | "courier";
export type WatermarkLayout = "center" | "tiled";

const FONT_MAP: Record<WatermarkFont, StandardFonts> = {
  helvetica: StandardFonts.Helvetica,
  "helvetica-bold": StandardFonts.HelveticaBold,
  times: StandardFonts.TimesRomanBold,
  courier: StandardFonts.CourierBold,
};

export interface TextWatermarkOptions {
  text: string;
  font: WatermarkFont;
  fontSize: number;
  color: string;
  /** 0–1 */
  opacity: number;
  /** Degrees, counter-clockwise as displayed. */
  angle: number;
  layout: WatermarkLayout;
  pages: number[];
}

function assertEncodable(font: PDFFont, text: string) {
  try {
    font.encodeText(text);
    font.widthOfTextAtSize(text, 12);
  } catch {
    throw new UserFacingError(
      "The watermark text contains characters that the standard PDF fonts cannot display. Use Latin letters, numbers and common punctuation.",
    );
  }
}

/** Centres of a grid of tiles covering the page, staggered on alternate rows. */
function tileCentres(pageW: number, pageH: number, tileW: number, tileH: number): [number, number][] {
  let stepX = Math.max(tileW, 40);
  let stepY = Math.max(tileH, 40);
  // At most 400 tiles a page. A large page with a small mark needs more: space them out a little instead of
  // stopping part of the way up and leaving the top of the page bare.
  const estimate = (pageW / stepX + 1.5) * (pageH / stepY + 1);
  if (estimate > 400) {
    const k = Math.sqrt(estimate / 400);
    stepX *= k;
    stepY *= k;
  }
  // The estimate is not exact after scaling: widen until the whole grid fits under the cap.
  while ((Math.ceil(pageW / stepX) + 1) * (Math.floor(pageH / stepY) + 1) > 400) {
    stepX *= 1.02;
    stepY *= 1.02;
  }
  const centres: [number, number][] = [];
  let row = 0;
  for (let y = stepY / 2; y < pageH + stepY / 2 && centres.length < 400; y += stepY, row++) {
    const offset = row % 2 === 0 ? 0 : stepX / 2;
    for (let x = stepX / 2 - offset; x < pageW + stepX / 2 && centres.length < 400; x += stepX) {
      centres.push([x, y]);
    }
  }
  return centres;
}

export async function addTextWatermark(
  bytes: Uint8Array,
  options: TextWatermarkOptions,
  onProgress: ProgressFn = noop,
): Promise<Uint8Array> {
  const text = options.text.replace(/\s+/g, " ").trim();
  if (!text) throw new UserFacingError("Enter the watermark text.");
  const doc = await loadPdf(bytes);
  const pages = doc.getPages();
  assertPages(options.pages, pages.length);
  const font = await doc.embedFont(FONT_MAP[options.font]);
  assertEncodable(font, text);
  const { r, g, b } = hexToRgb01(options.color);
  const color = rgb(r, g, b);

  const targets = [...new Set(options.pages)];
  for (let i = 0; i < targets.length; i++) {
    if (i % 20 === 0) {
      onProgress(i / targets.length, `Watermarking page ${i + 1} of ${targets.length}`);
      await yieldToBrowser();
    }
    const page = pages[targets[i]];
    const frame = getPageFrame(page);
    // Scale relative to an A4-ish page so small and large pages look consistent.
    const size = options.fontSize * (Math.min(frame.visualWidth, frame.visualHeight) / 595);
    const width = font.widthOfTextAtSize(text, size);
    const height = font.heightAtSize(size, { descender: false });

    const centres: [number, number][] =
      options.layout === "tiled"
        ? tileCentres(frame.visualWidth, frame.visualHeight, width * 1.6, height * 5)
        : [[frame.visualWidth / 2, frame.visualHeight / 2]];

    for (const [cx, cy] of centres) {
      const p = placeCentered(frame, cx, cy, width, height, options.angle);
      page.drawText(text, {
        x: p.x,
        y: p.y,
        rotate: degrees(p.rotate),
        size,
        font,
        color,
        opacity: options.opacity,
      });
    }
  }

  onProgress(0.95, "Saving PDF");
  await yieldToBrowser();
  return save(doc);
}

export type ImagePosition =
  | "top-left"
  | "top-center"
  | "top-right"
  | "middle-left"
  | "center"
  | "middle-right"
  | "bottom-left"
  | "bottom-center"
  | "bottom-right"
  | "tiled";

export interface ImageWatermarkOptions {
  /** Image width as a fraction of the page width (0–1). */
  scale: number;
  opacity: number;
  angle: number;
  position: ImagePosition;
  margin: number;
  pages: number[];
}

export async function addImageWatermark(
  bytes: Uint8Array,
  image: ImageSource,
  options: ImageWatermarkOptions,
  onProgress: ProgressFn = noop,
): Promise<Uint8Array> {
  const doc = await loadPdf(bytes);
  const pages = doc.getPages();
  assertPages(options.pages, pages.length);
  onProgress(0.05, "Embedding image");
  const embedded = await embedImage(doc, image);
  const aspect = embedded.height / embedded.width;

  const targets = [...new Set(options.pages)];
  for (let i = 0; i < targets.length; i++) {
    if (i % 20 === 0) {
      onProgress(0.05 + (0.9 * i) / targets.length, `Watermarking page ${i + 1} of ${targets.length}`);
      await yieldToBrowser();
    }
    const page = pages[targets[i]];
    const frame = getPageFrame(page);
    const W = frame.visualWidth;
    const H = frame.visualHeight;
    let w = W * options.scale;
    let h = w * aspect;
    if (h > H) {
      h = H * 0.98;
      w = h / aspect;
    }

    let centres: [number, number][];
    if (options.position === "tiled") {
      centres = tileCentres(W, H, w * 1.5, h * 1.5);
    } else {
      const m = Math.min(options.margin, W / 4, H / 4);
      const [row, col] =
        options.position === "center"
          ? ["middle", "center"]
          : (options.position.split("-") as [string, string]);
      const cx = col === "left" ? m + w / 2 : col === "right" ? W - m - w / 2 : W / 2;
      const cy = row === "top" ? H - m - h / 2 : row === "bottom" ? m + h / 2 : H / 2;
      centres = [[cx, cy]];
    }

    for (const [cx, cy] of centres) {
      const p = placeCentered(frame, cx, cy, w, h, options.angle);
      page.drawImage(embedded, {
        x: p.x,
        y: p.y,
        width: w,
        height: h,
        rotate: degrees(p.rotate),
        opacity: options.opacity,
      });
    }
  }

  onProgress(0.96, "Saving PDF");
  await yieldToBrowser();
  return save(doc);
}

/* -------------------------------------------------------------------------- */
/* Metadata                                                                   */
/* -------------------------------------------------------------------------- */

export interface PdfMetadata {
  title: string;
  author: string;
  subject: string;
  keywords: string;
  creator: string;
  producer: string;
  creationDate: Date | null;
  modificationDate: Date | null;
}

export async function readMetadata(bytes: Uint8Array): Promise<PdfMetadata & { pageCount: number; hasXmp: boolean }> {
  const doc = await loadPdf(bytes);
  const safe = <T,>(fn: () => T | undefined): T | undefined => {
    try {
      return fn();
    } catch {
      return undefined;
    }
  };
  return {
    title: safe(() => doc.getTitle()) ?? "",
    author: safe(() => doc.getAuthor()) ?? "",
    subject: safe(() => doc.getSubject()) ?? "",
    keywords: safe(() => doc.getKeywords()) ?? "",
    creator: safe(() => doc.getCreator()) ?? "",
    producer: safe(() => doc.getProducer()) ?? "",
    creationDate: safe(() => doc.getCreationDate()) ?? null,
    modificationDate: safe(() => doc.getModificationDate()) ?? null,
    pageCount: doc.getPageCount(),
    hasXmp: doc.catalog.has(PDFName.of("Metadata")),
  };
}

export async function writeMetadata(
  bytes: Uint8Array,
  meta: PdfMetadata,
  onProgress: ProgressFn = noop,
): Promise<Uint8Array> {
  onProgress(0.1, "Reading PDF");
  const doc = await loadPdf(bytes);
  const info = doc.context.lookupMaybe(doc.context.trailerInfo.Info, PDFDict);
  // Every field below is written again or removed, so the old value itself must go too: taking only the key
  // away leaves the old text readable in the file.
  const forget = (dict: PDFDict | undefined, key: string) => {
    const old = dict?.get(PDFName.of(key));
    if (old instanceof PDFRef) doc.context.delete(old);
  };
  for (const key of ["Title", "Author", "Subject", "Keywords", "Creator", "Producer", "CreationDate", "ModDate"]) {
    forget(info, key);
  }

  const setOrDelete = (key: string, value: string, setter: (v: string) => void) => {
    const trimmed = value.trim();
    if (trimmed) setter(trimmed);
    else info?.delete(PDFName.of(key));
  };

  setOrDelete("Title", meta.title, (v) => doc.setTitle(v));
  setOrDelete("Author", meta.author, (v) => doc.setAuthor(v));
  setOrDelete("Subject", meta.subject, (v) => doc.setSubject(v));
  // pdf-lib joins keyword arrays with spaces; pass one string to keep the
  // user's own separators (usually commas) intact.
  setOrDelete("Keywords", meta.keywords, (v) => doc.setKeywords([v]));
  setOrDelete("Creator", meta.creator, (v) => doc.setCreator(v));
  setOrDelete("Producer", meta.producer, (v) => doc.setProducer(v));

  if (meta.creationDate) doc.setCreationDate(meta.creationDate);
  else info?.delete(PDFName.of("CreationDate"));
  if (meta.modificationDate) doc.setModificationDate(meta.modificationDate);
  else info?.delete(PDFName.of("ModDate"));

  // Readers often prefer the XMP packet over the info dictionary; drop it so
  // the edited values are what people actually see.
  forget(doc.catalog, "Metadata");
  doc.catalog.delete(PDFName.of("Metadata"));

  onProgress(0.6, "Saving PDF");
  await yieldToBrowser();
  return save(doc);
}

/* -------------------------------------------------------------------------- */
/* Misc                                                                       */
/* -------------------------------------------------------------------------- */

export function chunkRanges(pageCount: number, size: number): PageRange[] {
  const n = Math.max(1, Math.floor(size));
  const ranges: PageRange[] = [];
  for (let start = 0; start < pageCount; start += n) {
    ranges.push({ start, end: Math.min(start + n - 1, pageCount - 1) });
  }
  return ranges;
}
