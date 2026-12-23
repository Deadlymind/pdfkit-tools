// Turns the drawings of the sample documents into real PDF files.
import { degrees, PDFDocument, type PDFFont, PDFHexString, PDFName, PDFNull, PDFNumber, type PDFRef, StandardFonts } from "pdf-lib";
import { colourOf } from "@/engine/stamp";
import { about, type Sample } from "./about";
import { book, letter, paper, type Thing, type Type } from "./book";
import { tones } from "./tones";

const kinds: Record<Type, StandardFonts> = { H: StandardFonts.HelveticaBold, h: StandardFonts.Helvetica, T: StandardFonts.TimesRomanBold, t: StandardFonts.TimesRoman, i: StandardFonts.TimesRomanItalic };
const colour = (tone: number) => {
  const [red, green, blue] = colourOf(tones[tone] ?? "#000000");
  return { type: "RGB", red, green, blue } as Parameters<ReturnType<PDFDocument["addPage"]>["drawText"]>[1] extends { color?: infer C } | undefined ? NonNullable<C> : never;
};

async function draw(pages: readonly Thing[][]): Promise<PDFDocument> {
  const doc = await PDFDocument.create();
  const fonts: Partial<Record<Type, PDFFont>> = {};
  for (const things of pages) {
    const page = doc.addPage([paper.width, paper.height]);
    for (const thing of things) {
      if (thing[0] === "t") {
        const [, x, y, size, type, text, , tone, angle] = thing;
        const font = (fonts[type] ??= await doc.embedFont(kinds[type]));
        page.drawText(text, { x, y: paper.height - y, size, font, color: colour(tone), rotate: degrees(-angle) });
      } else {
        const [, path, fill, line, width, dash] = thing;
        page.drawSvgPath(path, { x: 0, y: paper.height, ...(fill >= 0 ? { color: colour(fill) } : {}), ...(line >= 0 ? { borderColor: colour(line), borderWidth: width, borderDashArray: dash } : {}) });
      }
    }
  }
  return doc;
}

export async function makeSample(which: Sample): Promise<Uint8Array> {
  const doc = await draw(which === "book" ? book : letter);
  const { context } = doc;
  const day = new Date("2026-09-01T10:30:00Z");
  doc.setCreationDate(day);
  doc.setModificationDate(day);
  doc.setProducer("PDFKit");
  doc.setTitle(about[which].title);
  doc.setAuthor(about[which].author);
  if (which === "letter") return doc.save();
  const { subject, keywords, creator, company, chapters } = about.book;
  doc.setSubject(subject);
  doc.setKeywords(keywords);
  doc.setCreator(creator);
  const info = context.lookup(context.trailerInfo.Info);
  if (info && "set" in info) (info as import("pdf-lib").PDFDict).set(PDFName.of("Company"), PDFHexString.fromText(company));
  // Bookmarks, so that merging and splitting have something to carry over.
  const root = context.nextRef();
  const refs = chapters.map(() => context.nextRef());
  chapters.forEach(({ title, page }, index) => {
    const entry: Record<string, unknown> = { Title: PDFHexString.fromText(title), Parent: root, Dest: [doc.getPage(page).ref, PDFName.of("XYZ"), PDFNull, PDFNumber.of(paper.height), PDFNull] };
    if (refs[index - 1]) entry.Prev = refs[index - 1];
    if (refs[index + 1]) entry.Next = refs[index + 1];
    context.assign(refs[index], context.obj(entry as Record<string, PDFRef>));
  });
  context.assign(root, context.obj({ Type: "Outlines", First: refs[0], Last: refs[refs.length - 1], Count: refs.length }));
  doc.catalog.set(PDFName.of("Outlines"), root);
  return doc.save();
}
