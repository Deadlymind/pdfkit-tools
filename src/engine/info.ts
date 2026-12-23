// What a PDF says about itself: title, author, dates, and entries that programs leave behind.
import { PDFDict, type PDFDocument, PDFHexString, PDFName, PDFNumber, PDFRef, PDFString } from "pdf-lib";
import { write } from "./document";
import { key, textOf } from "./low";
import { brokenBy, type Written } from "./pages";

export const words = ["title", "author", "subject", "keywords", "creator", "producer"] as const;
export type Word = (typeof words)[number];
export type Info = Record<Word, string> & {
  /** Milliseconds, or null when there is no date. */
  created: number | null;
  modified: number | null;
  /** Entries that are not part of the standard, such as the name of a company. */
  others: { name: string; value: string }[];
  /** A second copy of all this, written in XMP. */
  packet: boolean;
};
const nameOf: Record<Word, string> = { title: "Title", author: "Author", subject: "Subject", keywords: "Keywords", creator: "Creator", producer: "Producer" };

export function readInfo(doc: PDFDocument): Info {
  const dict = doc.context.lookup(doc.context.trailerInfo.Info);
  const info = dict instanceof PDFDict ? dict : undefined;
  const date = (name: string): number | null => {
    const value = info?.lookup(key(name));
    if (!(value instanceof PDFString || value instanceof PDFHexString)) return null;
    try {
      const time = value.decodeDate().getTime();
      return Number.isFinite(time) ? time : null;
    } catch {
      return null;
    }
  };
  const standard = new Set([...Object.values(nameOf), "CreationDate", "ModDate"]);
  const others: Info["others"] = [];
  for (const [name, value] of info?.entries() ?? []) {
    if (standard.has(name.decodeText())) continue;
    const one = value instanceof PDFRef ? doc.context.lookup(value) : value;
    const shown = textOf(one) ?? (one instanceof PDFName ? one.decodeText() : one instanceof PDFNumber ? String(one.asNumber()) : undefined);
    others.push({ name: name.decodeText(), value: shown ?? "…" });
  }
  const word = (one: Word) => textOf(info?.lookup(key(nameOf[one]))) ?? "";
  return {
    title: word("title"),
    author: word("author"),
    subject: word("subject"),
    keywords: word("keywords"),
    creator: word("creator"),
    producer: word("producer"),
    created: date("CreationDate"),
    modified: date("ModDate"),
    others,
    packet: doc.catalog.has(key("Metadata")),
  };
}

/**
 * Writes these entries and no others. The old list is thrown away as a whole, and with it whatever only that list
 * led to: an entry that is merely unhooked can still be read in the file.
 */
export async function writeInfo(doc: PDFDocument, info: Omit<Info, "packet">): Promise<Written> {
  const { context } = doc;
  const old = context.lookup(context.trailerInfo.Info);
  const next = PDFDict.withContext(context);
  for (const one of words) {
    const value = info[one].trim();
    if (value) next.set(key(nameOf[one]), PDFHexString.fromText(value));
  }
  const date = (time: number | null) => (time === null ? undefined : PDFString.fromDate(new Date(time)));
  const [created, modified] = [date(info.created), date(info.modified)];
  if (created) next.set(key("CreationDate"), created);
  if (modified) next.set(key("ModDate"), modified);
  if (old instanceof PDFDict) {
    for (const { name } of info.others) {
      const value = old.lookup(key(name));
      if (value) next.set(key(name), value);
    }
  }
  context.trailerInfo.Info = next.keys().length ? context.register(next) : undefined;
  // Readers often believe the XMP copy first, and it would still say what stood there before.
  doc.catalog.delete(key("Metadata"));
  return { bytes: await write(doc), pages: doc.getPageCount(), notes: brokenBy(doc) };
}
