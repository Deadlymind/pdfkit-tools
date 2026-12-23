// Whole pages: put together, taken apart, left out, sorted and turned.
import { degrees, type PDFDocument } from "pdf-lib";
import { bind, type Note, notesOf, type Part } from "./copy";
import { write } from "./document";
import { turnOf } from "./frame";
import { frameOf } from "./page-frame";
import { key } from "./low";
import type { PageRange } from "./ranges";
import { Trouble } from "./say";

export type Written = { bytes: Uint8Array; pages: number; notes: Note[] };
/** Tells how far the work is, from 0 to 1. */
export type Tell = (done: number) => void;
const quiet: Tell = () => undefined;

function check(pages: readonly number[], count: number): void {
  if (!pages.length) throw new Trouble("Select at least one page.");
  if (pages.some((page) => !Number.isInteger(page) || page < 0 || page >= count)) throw new Trouble("The page selection does not match this document. Reload the file and try again.");
}
export const everyPage = (doc: PDFDocument): number[] => Array.from({ length: doc.getPageCount() }, (_, index) => index);

async function finished({ doc, notes }: { doc: PDFDocument; notes: Note[] }): Promise<Written> {
  return { bytes: await write(doc), pages: doc.getPageCount(), notes };
}

export type MergeOptions = {
  /** Every file gets a bookmark with its name. */
  marks?: boolean;
  /** Every file begins on a new sheet when it is printed on both sides. */
  odd?: boolean;
};
export async function merge(parts: readonly (Omit<Part, "title"> & { title: string })[], { marks = true, odd = false }: MergeOptions = {}, tell = quiet): Promise<Written> {
  if (parts.length < 2) throw new Trouble("Add at least two PDF files to merge.");
  for (const { doc, pages } of parts) check(pages, doc.getPageCount());
  const made = await bind(
    parts.map(({ title, ...part }) => (marks ? { ...part, title } : part)),
    { odd, attachments: true },
  );
  tell(0.8);
  return finished(made);
}

/** One new file with these pages in this order: for taking pages out, leaving some out, and sorting them. */
export async function pick(doc: PDFDocument, pages: readonly number[]): Promise<Written> {
  const count = doc.getPageCount();
  check(pages, count);
  const whole = new Set(pages).size === count;
  return finished(await bind([{ doc, pages }], { info: true, attachments: whole }));
}

export async function split(doc: PDFDocument, parts: readonly PageRange[], tell = quiet): Promise<Written[]> {
  if (!parts.length) throw new Trouble("Enter at least one page range.");
  const files: Written[] = [];
  for (const { start, end } of parts) {
    files.push(await pick(doc, Array.from({ length: end - start + 1 }, (_, index) => start + index)));
    tell(files.length / parts.length);
  }
  return files;
}

/** Turns pages clockwise. `turns` has one entry for each page, in degrees. */
export async function rotate(doc: PDFDocument, turns: readonly number[]): Promise<Written> {
  doc.getPages().forEach((page, index) => {
    const turn = turnOf(turns[index] ?? 0);
    if (!turn) return;
    page.setRotation(degrees(turnOf(frameOf(page).turn + turn)));
    page.node.delete(key("Thumb"));
  });
  return finished({ doc, notes: brokenBy(doc) });
}

/** What a change to the pages themselves takes away: a signature vouches for the file as it was. */
export const brokenBy = (doc: PDFDocument): Note[] => notesOf(doc).filter((note) => note === "signature");
