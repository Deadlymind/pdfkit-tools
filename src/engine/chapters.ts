// The bookmarks of a PDF, as far as they lead to its own pages.
import { PDFArray, PDFDict, type PDFDocument, PDFName, type PDFObject, PDFRef } from "pdf-lib";
import { namedTargets } from "./copy";
import { dictAt, textAt, textOf } from "./low";

export type Chapter = { title: string; /** Counted from 0. */ page: number };

/** The bookmarks of the first level, in their order. */
export function chaptersOf(doc: PDFDocument, most = 500): Chapter[] {
  const places = new Map<PDFRef, number>();
  doc.getPages().forEach((page, index) => places.set(page.ref, index));
  const names = namedTargets(doc);
  const targetOf = (one: PDFObject | undefined): PDFArray | undefined => {
    const value = one instanceof PDFRef ? doc.context.lookup(one) : one;
    if (value instanceof PDFArray) return value;
    if (value instanceof PDFDict) return targetOf(value.get(PDFName.of("D")));
    const name = value instanceof PDFName ? value.decodeText() : textOf(value);
    return name === undefined ? undefined : names.get(name);
  };
  const found: Chapter[] = [];
  const seen = new Set<PDFDict>();
  for (let item = dictAt(dictAt(doc.catalog, "Outlines"), "First"); item && !seen.has(item) && found.length < most; item = dictAt(item, "Next")) {
    seen.add(item);
    const action = dictAt(item, "A");
    const first = targetOf(item.get(PDFName.of("Dest")) ?? action?.get(PDFName.of("D")))?.get(0);
    const page = first instanceof PDFRef ? places.get(first) : undefined;
    const title = textAt(item, "Title")?.replace(/\s+/g, " ").trim();
    if (page !== undefined && title) found.push({ title, page });
  }
  return found;
}
