// Made-up PDFs with everything that makes a PDF difficult: turned and cut pages, forms, links, bookmarks,
// layers, passwords and damage. Used by the unit tests and by the tests in the browser.
import { createHash } from "node:crypto";
import { degrees, PDFArray, PDFDict, PDFDocument, PDFHexString, PDFName, PDFNumber, type PDFPage, PDFRef, rgb, StandardFonts } from "pdf-lib";

export const a5: [number, number] = [420, 595];

/** Pages that say which one they are. */
export async function plain(count: number, word = "Sheet", size = a5): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  for (let number = 1; number <= count; number += 1) doc.addPage(size).drawText(`${word} ${number}`, { x: 48, y: size[1] - 95, size: 24, font });
  doc.setTitle(`${word} book`);
  doc.setAuthor("Olive Marrow");
  return doc.save();
}

/** Four pages turned by 0, 90, 180 and 270 degrees, and a fifth that shows only a part of itself. */
export async function turned(): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  [0, 90, 180, 270].forEach((angle) => {
    const page = doc.addPage(a5);
    page.drawText(`Turned ${angle}`, { x: 48, y: 500, size: 24, font });
    page.setRotation(degrees(angle));
  });
  const cut = doc.addPage([600, 800]);
  cut.drawText("Inside the frame", { x: 150, y: 400, size: 18, font });
  cut.setCropBox(100, 200, 300, 400);
  return doc.save();
}

const target = (doc: PDFDocument, page: PDFPage) => doc.context.obj([page.ref, "XYZ", null, null, null]);

/**
 * Three pages with a form. "name" stands on pages 1 and 2, "person.city" on page 1, "person.salary" on page 2, "agree" on
 * page 3. Page 1 links to pages 2 and 3 (one of them by name), and there are bookmarks for all of them. A comment on page 1
 * answers one on page 2, and opening page 1 is meant to jump to page 2.
 */
export async function form(owner = "Olive Marrow"): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const pages = [1, 2, 3].map((number) => {
    const page = doc.addPage(a5);
    page.drawText(`Form page ${number}`, { x: 48, y: 520, size: 20, font });
    return page;
  });
  const fields = doc.getForm();
  const name = fields.createTextField("name");
  name.setText(owner);
  name.addToPage(pages[0], { x: 48, y: 440, width: 200, height: 24, font });
  name.addToPage(pages[1], { x: 48, y: 440, width: 200, height: 24, font });
  const city = fields.createTextField("person.city");
  city.setText("Port Lintel");
  city.addToPage(pages[0], { x: 48, y: 400, width: 200, height: 24, font });
  const salary = fields.createTextField("person.salary");
  salary.setText("SECRET-41000");
  salary.addToPage(pages[1], { x: 48, y: 400, width: 200, height: 24, font });
  const agree = fields.createCheckBox("agree");
  agree.addToPage(pages[2], { x: 48, y: 440, width: 18, height: 18 });
  agree.check();
  fields.updateFieldAppearances(font);

  const { context } = doc;
  const link = (page: PDFPage, y: number, entries: Record<string, unknown>) => {
    page.node.addAnnot(context.register(context.obj({ Type: "Annot", Subtype: "Link", Rect: [48, y, 200, y + 14], Border: [0, 0, 0], ...entries } as never)));
  };
  link(pages[0], 300, { Dest: target(doc, pages[1]) });
  link(pages[0], 280, { A: context.obj({ S: "GoTo", D: PDFHexString.fromText("last page") }) });
  link(pages[0], 260, { A: context.obj({ S: "URI", URI: PDFHexString.fromText("https://example.com/") }) });
  const said = context.register(context.obj({ Type: "Annot", Subtype: "Text", Rect: [300, 300, 320, 320], Contents: PDFHexString.fromText("SECRET-COMMENT") }));
  pages[1].node.addAnnot(said);
  pages[0].node.addAnnot(context.register(context.obj({ Type: "Annot", Subtype: "Text", Rect: [300, 300, 320, 320], Contents: PDFHexString.fromText("An answer"), IRT: said })));
  pages[0].node.set(PDFName.of("AA"), context.obj({ O: { S: "GoTo", D: target(doc, pages[1]) } }));
  const names = context.obj({ Dests: context.obj({ Names: [PDFHexString.fromText("last page"), target(doc, pages[2])] }) });
  doc.catalog.set(PDFName.of("Names"), names);

  const root = context.nextRef();
  const marks = pages.map(() => context.nextRef());
  pages.forEach((page, index) => {
    const item = context.obj({ Parent: root, Dest: target(doc, page) }) as PDFDict;
    item.set(PDFName.of("Title"), PDFHexString.fromText(`Chapter ${index + 1}`));
    if (index) item.set(PDFName.of("Prev"), marks[index - 1]);
    if (index < 2) item.set(PDFName.of("Next"), marks[index + 1]);
    context.assign(marks[index], item);
  });
  context.assign(root, context.obj({ Type: "Outlines", First: marks[0], Last: marks[2], Count: 3 }));
  doc.catalog.set(PDFName.of("Outlines"), root);
  doc.setTitle("A form");
  return doc.save();
}

/** Two pages that take their size, their turn and their typeface from the list they are in. */
export async function inherited(): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const { context } = doc;
  const font = await doc.embedFont(StandardFonts.Helvetica);
  await doc.flush();
  for (const number of [1, 2]) {
    const { node } = doc.addPage(a5);
    for (const name of ["MediaBox", "Resources", "Rotate"]) node.delete(PDFName.of(name));
    node.set(PDFName.of("Contents"), context.register(context.stream(`BT /F 20 Tf 48 500 Td (Heir ${number}) Tj ET`)));
  }
  const tree = doc.catalog.Pages();
  tree.set(PDFName.of("MediaBox"), context.obj([0, 0, 500, 700]));
  tree.set(PDFName.of("Rotate"), context.obj(90));
  tree.set(PDFName.of("Resources"), context.obj({ Font: { F: font.ref } }));
  return doc.save();
}

/**
 * Three pages with one list of typefaces, pictures and drawings for all of them, as many programs write it. Page 1 has
 * a picture of 2 dots, page 2 one of 4 and a secret, page 3 one of 6 in a drawing that has no list of its own.
 */
export async function oneList(where: "pages" | "tree"): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const { context } = doc;
  const font = await doc.embedFont(StandardFonts.Helvetica);
  await doc.flush();
  const picture = (dots: number) => context.register(context.stream(new Uint8Array(dots).fill(90), { Type: "XObject", Subtype: "Image", Width: 2, Height: dots / 2, BitsPerComponent: 8, ColorSpace: "DeviceGray" }));
  const drawing = (text: string) => context.register(context.stream(text, { Type: "XObject", Subtype: "Form", BBox: [0, 0, 100, 100] }));
  const list = context.register(context.obj({ Font: { F: font.ref }, XObject: { P1: picture(2), P2: picture(4), "Photo 3": picture(6), Secret: drawing("BT /F 12 Tf 10 10 Td (TOPSECRET) Tj ET"), Frame: drawing("q 100 0 0 100 0 0 cm /Photo#203 Do Q") } }));
  for (const [index, more] of ["/P1 Do", "/P2 Do /Secret Do", "/Frame Do"].entries()) {
    const { node } = doc.addPage(a5);
    node.delete(PDFName.of("Resources"));
    if (where === "pages") node.set(PDFName.of("Resources"), list);
    node.set(PDFName.of("Contents"), context.register(context.stream(`BT /F 20 Tf 48 500 Td (Page ${index + 1}) Tj ET q ${more} Q`)));
  }
  if (where === "tree") doc.catalog.Pages().set(PDFName.of("Resources"), list);
  return doc.save();
}

/** One page with two layers. The second is switched off. */
export async function layers(): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const { context } = doc;
  const page = doc.addPage(a5);
  const font = await doc.embedFont(StandardFonts.Helvetica);
  await doc.flush();
  const [open, closed] = ["Shown", "Hidden"].map((name) => context.register(context.obj({ Type: "OCG", Name: PDFHexString.fromText(name) })));
  page.node.set(PDFName.of("Resources"), context.obj({ Font: { F: font.ref }, Properties: { A: open, B: closed } }));
  page.node.set(PDFName.of("Contents"), context.register(context.stream("/OC /A BDC BT /F 20 Tf 48 500 Td (Layer one) Tj ET EMC /OC /B BDC BT /F 20 Tf 48 400 Td (Layer two) Tj ET EMC")));
  doc.catalog.set(PDFName.of("OCProperties"), context.obj({ OCGs: [open, closed], D: { ON: [open], OFF: [closed] } }));
  return doc.save();
}

const small = "/9j/2wBDAAQDAwMDAgQDAwMEBAQFBgoGBgUFBgwICQcKDgwPDg4MDQ0PERYTDxAVEQ0NExoTFRcYGRkZDxIbHRsYHRYYGRj/2wBDAQQEBAYFBgsGBgsYEA0QGBgYGBgYGBgYGBgYGBgYGBgYGBgYGBgYGBgYGBgYGBgYGBgYGBgYGBgYGBgYGBgYGBj/wAARCAAQACADAREAAhEBAxEB/8QAFwABAQEBAAAAAAAAAAAAAAAAAAgGB//EABQQAQAAAAAAAAAAAAAAAAAAAAD/xAAXAQEBAQEAAAAAAAAAAAAAAAAACAcJ/8QAFBEBAAAAAAAAAAAAAAAAAAAAAP/aAAwDAQACEQMRAD8Aw7D04gKyYytYBEqklAAOauhiFwH/2Q==";
/**
 * A photo of 32 × 16 dots with a note on how the camera was held. As stored it is green at the top left,
 * yellow at the top right, red at the bottom left and blue at the bottom right.
 */
export function photo(orientation = 1): Buffer {
  const plainPhoto = Buffer.from(small, "base64");
  const note = Buffer.from("ffe1002245786966000049492a0008000000010012010300010000000000000000000000", "hex");
  note.writeUInt16LE(orientation, 28);
  return Buffer.concat([plainPhoto.subarray(0, 2), note, plainPhoto.subarray(2)]);
}

/** A photo of 16 × 16 dots as phones store it: 230, 60, 40 in their wide range of colours, with the profile that says so. For a PDF these numbers mean 251, 31, 16. */
export const wide = (): Buffer => Buffer.from("/9j/4gHwSUNDX1BST0ZJTEUAAQEAAAHgbGNtcwQgAABtbnRyUkdCIFhZWiAH4gADABQACQAOAB1hY3NwTVNGVAAAAABzYXdzY3RybAAAAAAAAAAAAAAAAAAA9tYAAQAAAADTLWhhbmSC4qhyi4o/9yU+uZLuJNauAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAApkZXNjAAAA/AAAACRjcHJ0AAABIAAAACJ3dHB0AAABRAAAABRjaGFkAAABWAAAACxyWFlaAAABhAAAABRnWFlaAAABmAAAABRiWFlaAAABrAAAABRyVFJDAAABwAAAACBnVFJDAAABwAAAACBiVFJDAAABwAAAACBtbHVjAAAAAAAAAAEAAAAMZW5VUwAAAAgAAAAcAHMAUAAzAENtbHVjAAAAAAAAAAEAAAAMZW5VUwAAAAYAAAAcAEMAQwAwAABYWVogAAAAAAAA9tYAAQAAAADTLXNmMzIAAAAAAAEMQgAABd7///MlAAAHkwAA/ZD///uh///+TgAAA5oAAMAUWFlaIAAAAAAAAIPfAAA9vwAAAABYWVogAAAAAAAASr8AALE3AAAKtVhZWiAAAAAAAAAoOAAAEQoAAMh4cGFyYQAAAAAAAwAAAAJmaQAA8qcAAA1ZAAAT0AAAClv/2wBDAAIBAQEBAQIBAQECAgICAgQDAgICAgUEBAMEBgUGBgYFBgYGBwkIBgcJBwYGCAsICQoKCgoKBggLDAsKDAkKCgr/2wBDAQICAgICAgUDAwUKBwYHCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgr/wAARCAAQABADAREAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAf/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFgEBAQEAAAAAAAAAAAAAAAAAAAgJ/8QAFBEBAAAAAAAAAAAAAAAAAAAAAP/aAAwDAQACEQMRAD8AmaY2rgAAD//Z", "base64");

const pad = Buffer.from("28bf4e5e4e758a4164004e56fffa01082e2e00b6d0683e802f0ca9fe6453697a", "hex");
const md5 = (...parts: Uint8Array[]) => parts.reduce((hash, part) => hash.update(part), createHash("md5")).digest();
function rc4(key: Uint8Array, data: Uint8Array): Buffer {
  const box = Array.from({ length: 256 }, (_, index) => index);
  for (let i = 0, j = 0; i < 256; i += 1) {
    j = (j + box[i] + key[i % key.length]) & 255;
    [box[i], box[j]] = [box[j], box[i]];
  }
  let [a, b] = [0, 0];
  return Buffer.from(
    data.map((byte) => {
      a = (a + 1) & 255;
      b = (b + box[a]) & 255;
      [box[a], box[b]] = [box[b], box[a]];
      return byte ^ box[(box[a] + box[b]) & 255];
    }),
  );
}

/** Protected with the oldest method there is. Without a password it opens, but must not be changed. */
export function locked(password = "", words = "Locked page"): Uint8Array {
  const word = (text: string) => Buffer.concat([Buffer.from(text), pad]).subarray(0, 32);
  const id = Buffer.from("0123456789abcdef");
  const owner = rc4(md5(word("the owner")).subarray(0, 5), word(password));
  const rights = Buffer.alloc(4);
  rights.writeInt32LE(-64);
  const master = md5(word(password), owner, rights, id).subarray(0, 5);
  const user = rc4(master, pad);
  const crypt = (number: number, data: string) => rc4(md5(master, Buffer.from([number & 255, number >> 8, 0, 0, 0])).subarray(0, 10), Buffer.from(data, "latin1"));
  const content = crypt(5, `BT /F1 24 Tf 48 500 Td (${words}) Tj ET`);
  const hex = (data: Buffer) => `<${data.toString("hex")}>`;
  const objects: (string | Buffer)[][] = [
    ["<< /Type /Catalog /Pages 2 0 R >>"],
    ["<< /Type /Pages /Kids [4 0 R] /Count 1 >>"],
    ["<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>"],
    ["<< /Type /Page /Parent 2 0 R /MediaBox [0 0 420 595] /Resources << /Font << /F1 3 0 R >> >> /Contents 5 0 R >>"],
    [`<< /Length ${content.length} >>\nstream\n`, content, "\nendstream"],
    [`<< /Filter /Standard /V 1 /R 2 /O ${hex(owner)} /U ${hex(user)} /P -64 >>`],
  ];
  let file = Buffer.from("%PDF-1.4\n");
  const starts = objects.map((parts, index) => {
    const at = file.length;
    file = Buffer.concat([file, Buffer.from(`${index + 1} 0 obj\n`), ...parts.map((part) => (typeof part === "string" ? Buffer.from(part) : part)), Buffer.from("\nendobj\n")]);
    return at;
  });
  const table = file.length;
  return Buffer.concat([
    file,
    Buffer.from(`xref\n0 7\n0000000000 65535 f \n${starts.map((at) => `${String(at).padStart(10, "0")} 00000 n \n`).join("")}trailer\n<< /Size 7 /Root 1 0 R /Encrypt 6 0 R /ID [${hex(id)} ${hex(id)}] >>\nstartxref\n${table}\n%%EOF\n`),
  ]);
}

export const damaged = {
  /** Only the first line of a PDF. */
  stub: () => Buffer.from("%PDF-1.7\nThis is where the document would have been.\n"),
  /** The second half is missing, and with it the list of its parts. */
  half: async () => {
    const whole = await (await PDFDocument.load(await plain(3))).save({ useObjectStreams: false });
    return whole.slice(0, Math.floor(whole.length * 0.3));
  },
  /** All parts are there, but the list says they are somewhere else. */
  moved: async () => {
    const whole = Buffer.from(await (await PDFDocument.load(await plain(3))).save({ useObjectStreams: false }));
    const text = whole.toString("latin1").replace(/\d{10} 00000 n/g, "0000000007 00000 n").replace(/startxref\s+\d+/, "startxref\n99");
    return Buffer.from(text, "latin1");
  },
  /** No PDF at all, only its name is. */
  other: () => Buffer.from("Dear Sir or Madam, this is a letter."),
};

/** The text of each page, read by PDF.js: another program than the one that wrote the file. */
export async function wordsIn(bytes: Uint8Array, password?: string): Promise<string[]> {
  const { getDocument } = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const task = getDocument({ data: new Uint8Array(bytes), password, useSystemFonts: true, verbosity: 0 });
  const doc = await task.promise;
  const pages: string[] = [];
  for (let number = 1; number <= doc.numPages; number += 1) {
    const { items } = await (await doc.getPage(number)).getTextContent();
    pages.push(items.map((item) => ("str" in item ? item.str : "")).join(" ").replace(/\s+/g, " ").trim());
  }
  await task.destroy();
  return pages;
}

/** The files that hang on a PDF, with what is in them, read by PDF.js. */
export async function attachedTo(bytes: Uint8Array): Promise<Record<string, string>> {
  const { getDocument } = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const task = getDocument({ data: new Uint8Array(bytes), verbosity: 0 });
  const doc = await task.promise;
  const found: Record<string, string> = {};
  for (const name of (await doc.getAttachments())?.keys() ?? []) found[name] = new TextDecoder().decode((await doc.getAttachmentContent(name)) ?? undefined);
  await task.destroy();
  return found;
}

/** Where each piece of text stands on its page as shown: x and y in points from the lower left corner, and its direction. */
export async function placesIn(bytes: Uint8Array, page = 1): Promise<{ text: string; x: number; y: number; angle: number; size: number; width: number; page: { width: number; height: number } }[]> {
  const { getDocument, Util } = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const task = getDocument({ data: new Uint8Array(bytes), useSystemFonts: true, verbosity: 0 });
  const shown = await (await task.promise).getPage(page);
  const view = shown.getViewport({ scale: 1 });
  const { items } = await shown.getTextContent();
  const found = items.flatMap((item) => {
    if (!("str" in item) || !item.str.trim()) return [];
    const [a, b, , , x, y] = Util.transform(view.transform, item.transform) as number[];
    return [{ text: item.str, x, y: view.height - y, angle: (Math.round((Math.atan2(-b, a) * 180) / Math.PI) + 360) % 360, size: Math.hypot(a, b), width: item.width * view.scale, page: { width: view.width, height: view.height } }];
  });
  await task.destroy();
  return found;
}

/** Everything in the file that could be read by somebody who takes it apart: all objects, unpacked. */
export async function insides(bytes: Uint8Array): Promise<string> {
  const { decodePDFRawStream, PDFRawStream, PDFString } = await import("pdf-lib");
  const doc = await PDFDocument.load(bytes, { updateMetadata: false });
  const told: string[] = [];
  const read = (one: unknown): void => {
    if (one instanceof PDFString || one instanceof PDFHexString) told.push(one.decodeText());
    else if (one instanceof PDFDict) for (const value of one.values()) read(value);
    else if (one instanceof PDFArray) for (const value of one.asArray()) read(value);
  };
  for (const [, one] of doc.context.enumerateIndirectObjects()) {
    if (one instanceof PDFRawStream) {
      read(one.dict);
      try {
        const text = Buffer.from(decodePDFRawStream(one).decode()).toString("latin1");
        // Words are often written as numbers.
        told.push(text, text.replace(/<([\da-f\s]+)>/gi, (_, digits: string) => Buffer.from(digits.replace(/\s/g, ""), "hex").toString("latin1")));
      } catch {
        // A picture.
      }
    } else read(one);
  }
  return told.join("\n");
}

export { degrees, PDFDocument, PDFName, PDFNumber, PDFRef, rgb };
