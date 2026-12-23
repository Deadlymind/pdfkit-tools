import { deflateSync } from "node:zlib";
import { concatTransformationMatrix, drawObject, type PDFDict, PDFHexString, PDFRawStream, popGraphicsState, pushGraphicsState, StandardFonts } from "pdf-lib";
import { describe, expect, it } from "vitest";
import { form, insides, PDFDocument, PDFName, photo, placesIn, turned, wordsIn } from "../../e2e/papers";
import { png } from "../../e2e/samples";
import { crop } from "./crop";
import { load } from "./document";
import { steps } from "./drawing";
import { fax, unfax } from "./fax";
import { frameOf } from "./page-frame";
import { headOf } from "./jpeg";
import { dictAt, nameAt, numberAt, streamAt } from "./low";
import { embedPng, filtered, plain as rows, unpack } from "./png";

const open = (bytes: Uint8Array) => load(bytes, "file.pdf");
const upper = { x: 0, y: 300, width: 420, height: 295 };

/** Three lines, the middle one written in every way a PDF knows. */
async function lines(): Promise<PDFDocument> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const page = doc.addPage([420, 595]);
  page.drawText("TOPSECRET above", { x: 40, y: 540, size: 14, font });
  page.drawText("Left word and right word", { x: 40, y: 300, size: 20, font });
  page.drawText("TOPSECRET below", { x: 40, y: 50, size: 14, font });
  return open(await doc.save());
}
const written = (doc: PDFDocument, drawing: string, resources: Record<string, unknown> = {}) => {
  const page = doc.addPage([420, 595]);
  page.node.set(PDFName.of("Contents"), doc.context.register(doc.context.stream(drawing)));
  page.node.set(PDFName.of("Resources"), doc.context.obj(resources as Record<string, string>));
  return page;
};

describe("cutting a page", () => {
  it("shows the frame and nothing else, and takes the rest out of the file", async () => {
    const { bytes, unsure } = await crop(await lines(), { frames: [{ x: 30, y: 250, width: 300, height: 100 }] });
    expect(unsure).toEqual([]);
    const [page] = (await PDFDocument.load(bytes)).getPages();
    expect([page.getMediaBox(), page.getCropBox()]).toEqual([{ x: 30, y: 250, width: 300, height: 100 }, { x: 30, y: 250, width: 300, height: 100 }]);
    expect(await wordsIn(bytes)).toEqual(["Left word and right word"]);
    expect(await insides(bytes)).not.toContain("TOPSECRET");
  });
  it("keeps the rest when it is only to be hidden", async () => {
    const { bytes } = await crop(await lines(), { frames: [{ x: 30, y: 250, width: 300, height: 100 }], hide: true });
    const [page] = (await PDFDocument.load(bytes)).getPages();
    expect([page.getMediaBox().height, page.getCropBox().height]).toEqual([595, 100]);
    expect(await insides(bytes)).toContain("TOPSECRET");
  });
  it("cuts between two letters, and what stays does not move", async () => {
    const before = (await placesIn(await (await lines()).save()))[1];
    const { bytes } = await crop(await lines(), { frames: [{ x: 120, y: 250, width: 200, height: 100 }] });
    const [after] = await placesIn(bytes);
    expect(after.text.trim()).toMatch(/^[a-z]* ?and right word$/);
    expect(after.text).not.toContain("Left");
    // The end of the line stands where it stood.
    expect(after.x + 120 + after.width).toBeCloseTo(before.x + before.width, 0);
  });
  it("knows every way to write a line", async () => {
    const doc = await PDFDocument.create();
    const font = await doc.embedFont(StandardFonts.Helvetica);
    await doc.flush();
    // Kerning, word spacing, letter spacing, narrow type, next lines, and a turned line.
    written(doc, `BT /F 10 Tf 12 TL 2 Tw 0.5 Tc 80 Tz 40 500 Td [(GONE one ) -200 (two)] TJ (GONE next) ' 3 1 (GONE last) " 0 Tw 0 Tc 100 Tz 1 0 0 1 40 300 Tm (STAY) Tj T* (STAY too) Tj ET BT /F 10 Tf 0 1 -1 0 60 120 Tm (GONE up) Tj ET`, { Font: { F: font.ref } });
    const { bytes } = await crop(await open(await doc.save()), { frames: [{ x: 0, y: 250, width: 420, height: 100 }] });
    expect(await wordsIn(bytes)).toEqual(["STAY STAY too"]);
    expect(await insides(bytes)).not.toContain("GONE");
    const places = await placesIn(bytes);
    expect(places.map(({ x, y }) => [x, y])).toEqual([[40, 50], [40, 38]]);
  });
  it("leaves every letter that stays where it was, whatever its line begins with", async () => {
    const doc = await PDFDocument.create();
    const font = await doc.embedFont(StandardFonts.Helvetica);
    await doc.flush();
    written(doc, `BT /F 12 Tf 30 TL 3 Tw 1.5 Tc 90 Tz 40 500 Td [(first part ) -700 (second) 300 ( part)] TJ (next line of words) ' 7 2 (another line of words) " (and one more line) ' T* [(here) -15000 (far away)] TJ ET`, { Font: { F: font.ref } });
    const bytes = await doc.save();
    const ends = async (file: Uint8Array, moved = 0) => {
      const rows = new Map<number, number>();
      for (const { x, y, width } of await placesIn(file)) rows.set(Math.round(y), Math.max(rows.get(Math.round(y)) ?? 0, x + width + moved));
      return [...rows].sort((a, b) => b[0] - a[0]);
    };
    const before = await ends(bytes);
    const cut = (await crop(await open(bytes), { frames: [{ x: 90, y: 0, width: 330, height: 595 }] })).bytes;
    const after = await ends(cut, 90);
    expect(after.map(([y]) => y)).toEqual([500, 470, 440, 410, 380]);
    expect((await wordsIn(cut))[0].replaceAll(" ", "")).toContain("faraway");
    after.forEach(([, x], index) => expect(x).toBeCloseTo(before[index][1], 1));
    expect((await wordsIn(cut))[0]).not.toContain("first");
  });
  it("follows the page as it is shown, however it is turned", async () => {
    const doc = await open(await turned());
    const sizes = doc.getPages().map(frameOf);
    // Each time the half in which the words stand, seen by a reader.
    const words = await Promise.all([1, 2, 3, 4, 5].map(async (page) => (await placesIn(await turned(), page))[0]));
    const near = words.map(({ x, y, width, angle }) => {
      const [left, low] = angle === 0 ? [x, y] : angle === 90 ? [x - 20, y] : angle === 180 ? [x - width, y - 20] : [x - 5, y - width];
      return { x: Math.max(0, left - 8), y: Math.max(0, low - 8), width: (angle % 180 ? 24 : width) + 18, height: (angle % 180 ? width : 24) + 18 };
    });
    const kept = await crop(doc, { frames: near });
    expect(await wordsIn(kept.bytes)).toEqual(["Turned 0", "Turned 90", "Turned 180", "Turned 270", "Inside the frame"]);
    const far = await crop(await open(await turned()), { frames: sizes.map(({ width, height }, index) => (near[index].y > height / 2 ? { x: 0, y: 0, width, height: height / 3 } : { x: 0, y: height * 0.75, width, height: height / 4 })) });
    expect(await wordsIn(far.bytes)).toEqual(["", "", "", "", ""]);
    expect(await insides(far.bytes)).not.toContain("Turned");
  });
  it("takes fields, links and comments outside along, and keeps those inside", async () => {
    const { bytes, notes } = await crop(await open(await form()), { frames: [null, upper, upper].map((one) => one && { ...one, y: 430, height: 60 }) });
    const doc = await PDFDocument.load(bytes);
    expect(doc.getForm().getFields().map((field) => field.getName()).sort()).toEqual(["agree", "name", "person.city"]);
    expect(doc.getForm().getTextField("name").getText()).toBe("Olive Marrow");
    const inside = await insides(bytes);
    expect(inside).not.toContain("SECRET-41000");
    expect(inside).not.toContain("Form page 2");
    expect(inside).toContain("Form page 1");
    expect(notes).toEqual([]);
  });
  it("cuts drawings inside drawings, also when the same one is used twice", async () => {
    const doc = await PDFDocument.create();
    const font = await doc.embedFont(StandardFonts.Helvetica);
    await doc.flush();
    const { context } = doc;
    const inner = context.register(context.stream("BT /F 12 Tf 10 10 Td (INNER low) Tj 0 200 Td (INNER high) Tj ET", { Type: "XObject", Subtype: "Form", BBox: [0, 0, 300, 300], Resources: { Font: { F: font.ref } } }));
    const outer = context.register(context.stream("q 1 0 0 1 5 5 cm /I Do Q", { Type: "XObject", Subtype: "Form", BBox: [0, 0, 400, 400], Matrix: [1, 0, 0, 1, 20, 100], Resources: { XObject: { I: inner } } }));
    written(doc, "/O Do", { XObject: { O: outer } });
    written(doc, "/O Do", { XObject: { O: outer } });
    const { bytes, unsure } = await crop(await open(await doc.save()), { frames: [{ x: 0, y: 250, width: 420, height: 200 }, { x: 0, y: 0, width: 420, height: 200 }] });
    expect(unsure).toEqual([]);
    expect(await wordsIn(bytes)).toEqual(["INNER high", "INNER low"]);
  });
  it("throws shapes away that do not reach into the frame", async () => {
    const doc = await PDFDocument.create();
    written(doc, "1 0 0 rg 10 10 20 20 re f 100 400 20 20 re 300 20 5 5 re f 0 0 m 400 590 l 5 w S 0 0 420 595 re 50 50 9 9 re W n 0 0 1 rg 15 15 5 5 re f");
    const { bytes } = await crop(await open(await doc.save()), { frames: [upper] });
    const [page] = (await PDFDocument.load(bytes)).getPages();
    const drawing = await unpack(new Uint8Array((page.node.Contents() as PDFRawStream).contents));
    const text = Buffer.from(drawing).toString();
    expect(text).toContain("100 400 20 20 re");
    expect(text).toContain("400 590 l");
    // What others are clipped to stays whole.
    expect(text).toContain("0 0 420 595 re\n50 50 9 9 re\nW\nn");
    for (const gone of ["10 10 20 20", "300 20 5 5", "15 15 5 5"]) expect(text).not.toContain(gone);
  });
  it("drops notes that repeat the words, but keeps layers", async () => {
    const doc = await PDFDocument.create();
    const layer = doc.context.register(doc.context.obj({ Type: "OCG", Name: PDFHexString.fromText("Layer") }));
    written(doc, "/Span <</ActualText (TOPSECRET note)>> BDC EMC /OC /L BDC 10 400 20 20 re f EMC", { Properties: { L: layer } });
    const { bytes } = await crop(await open(await doc.save()), { frames: [upper] });
    const inside = await insides(bytes);
    expect(inside).not.toContain("TOPSECRET");
    expect(inside).toContain("/OC /L BDC");
  });
  it("needs a frame, and one that is large enough", async () => {
    await expect(crop(await lines(), { frames: [null] })).rejects.toThrow("Draw a frame first");
    await expect(crop(await lines(), { frames: [{ x: 1, y: 1, width: 5, height: 300 }] })).rejects.toThrow("too small");
  });
});

describe("drawings inside a drawing", () => {
  const things = (doc: PDFDocument, kind: string) => doc.context.enumerateIndirectObjects().flatMap(([, one]) => (one instanceof PDFRawStream && nameAt(one.dict, "Subtype") === kind ? [one] : []));
  const picture = (doc: PDFDocument, bytes = 12) => doc.context.register(doc.context.stream(new Uint8Array(bytes).fill(9), { Type: "XObject", Subtype: "Image", Width: 2, Height: bytes / 6, BitsPerComponent: 8, ColorSpace: "DeviceRGB" }));
  const drawn = (doc: PDFDocument, drawing: string, entries: Record<string, unknown>) => doc.context.register(doc.context.stream(drawing, { Type: "XObject", Subtype: "Form", ...entries } as never));
  const words = (text: string) => `BT /F 12 Tf 10 10 Td (${text}) Tj ET`;

  it("takes nothing along that only stands in the same list", async () => {
    const doc = await PDFDocument.create();
    const font = (await doc.embedFont(StandardFonts.Helvetica)).ref;
    const list = doc.context.nextRef();
    const [label, secret, lent] = [drawn(doc, words("Label"), { BBox: [0, 0, 100, 40], Resources: list }), drawn(doc, words("TOPSECRET"), { BBox: [0, 0, 100, 40], Resources: list }), drawn(doc, words("Without a list"), { BBox: [0, 0, 100, 40] })];
    doc.context.assign(list, doc.context.obj({ Font: { F: font }, XObject: { Label: label, Secret: secret, Lent: lent, Photo: picture(doc) } }));
    const page = written(doc, "q 1 0 0 1 60 300 cm /Label Do Q q 1 0 0 1 60 340 cm /Lent Do Q q 1 0 0 1 60 40 cm /Secret Do Q q 100 0 0 100 200 40 cm /Photo Do Q");
    page.node.set(PDFName.of("Resources"), list);
    const { bytes, unsure } = await crop(await open(await doc.save()), { frames: [{ x: 50, y: 250, width: 300, height: 200 }] });
    expect(unsure).toEqual([]);
    expect(await wordsIn(bytes)).toEqual(["Label Without a list"]);
    expect(await insides(bytes)).not.toContain("TOPSECRET");
    const made = await PDFDocument.load(bytes);
    expect([things(made, "Image").length, things(made, "Form").length]).toEqual([0, 2]);
  });
  it("finds what a drawing hides behind its own edge", async () => {
    const doc = await PDFDocument.create();
    const font = (await doc.embedFont(StandardFonts.Helvetica)).ref;
    const label = drawn(doc, `${words("Label")} BT /F 12 Tf 10 -200 Td (TOPSECRET) Tj ET q 100 0 0 100 0 -250 cm /Photo Do Q`, { BBox: [0, 0, 100, 40], Resources: { Font: { F: font }, XObject: { Photo: picture(doc) } } });
    written(doc, "q 1 0 0 1 60 300 cm /Label Do Q", { XObject: { Label: label } });
    const { bytes } = await crop(await open(await doc.save()), { frames: [{ x: 50, y: 250, width: 300, height: 200 }] });
    expect(await wordsIn(bytes)).toEqual(["Label"]);
    expect(await insides(bytes)).not.toContain("TOPSECRET");
    expect(things(await PDFDocument.load(bytes), "Image")).toHaveLength(0);
  });
  it("leaves one alone that loses nothing, and cuts a letterhead once for all pages", async () => {
    const doc = await PDFDocument.create();
    const font = (await doc.embedFont(StandardFonts.Helvetica)).ref;
    // The sign reaches over the edge, but nothing in it does. The letterhead loses its first line and half of its picture.
    const sign = drawn(doc, words("Sign"), { BBox: [-200, 0, 100, 40], Resources: { Font: { F: font } } });
    const head = drawn(doc, `${words("Second line")} BT /F 12 Tf 10 100 Td (First line) Tj ET q 20 0 0 100 200 0 cm /Photo Do Q`, { BBox: [0, 0, 300, 120], Resources: { Font: { F: font }, XObject: { Photo: picture(doc, 60) } } });
    for (let page = 1; page <= 3; page += 1) written(doc, `q 1 0 0 1 60 400 cm /Head Do Q q 1 0 0 1 60 300 cm /Sign Do Q q 1 0 0 1 60 260 cm /Sign Do Q BT /F 12 Tf 200 300 Td (Page ${page}) Tj ET`, { Font: { F: font }, XObject: { Head: head, Sign: sign } });
    const { bytes, unsure } = await crop(await open(await doc.save()), { frames: [1, 2, 3].map(() => ({ x: 50, y: 250, width: 300, height: 200 })) });
    expect(unsure).toEqual([]);
    expect(await wordsIn(bytes)).toEqual([1, 2, 3].map((page) => `Second line Sign Sign Page ${page}`));
    expect(await insides(bytes)).not.toContain("First line");
    const made = await PDFDocument.load(bytes);
    expect([things(made, "Image").map(({ dict }) => numberAt(dict, "Height")), things(made, "Form").length]).toEqual([[5], 2]);
  });
  it("cuts the mask that says where a drawing can be seen", async () => {
    const doc = await PDFDocument.create();
    const mask = drawn(doc, "q 100 0 0 200 0 0 cm /Photo Do Q", { BBox: [0, 0, 100, 200], Group: { S: "Transparency", CS: "DeviceRGB" }, Resources: { XObject: { Photo: picture(doc, 60) } } });
    written(doc, "q 1 0 0 1 60 150 cm /Soft gs 0 0 100 200 re f Q", { ExtGState: { Soft: { SMask: { S: "Luminosity", G: mask } } } });
    const { bytes, unsure } = await crop(await open(await doc.save()), { frames: [{ x: 50, y: 250, width: 300, height: 200 }] });
    expect(unsure).toEqual([]);
    const made = await PDFDocument.load(bytes);
    // Half of its ten rows are left.
    expect(things(made, "Image").map(({ dict }) => numberAt(dict, "Height"))).toEqual([5]);
    const [look] = dictAt(made.getPage(0).node.Resources(), "ExtGState")?.values() ?? [];
    const soft = made.context.lookup(look) as PDFDict;
    expect([nameAt(dictAt(soft, "SMask"), "S"), nameAt(streamAt(dictAt(soft, "SMask"), "G")?.dict, "Subtype")]).toEqual(["Luminosity", "Form"]);
  });
  it("comes to an end when a drawing draws itself", async () => {
    const doc = await PDFDocument.create();
    const own = doc.context.nextRef();
    doc.context.assign(own, doc.context.stream("/Own Do /Own Do 0 0 10 10 re f", { Type: "XObject", Subtype: "Form", BBox: [0, 0, 100, 100], Resources: { XObject: { Own: own } } } as never));
    written(doc, "q 1 0 0 1 60 200 cm /Own Do Q", { XObject: { Own: own } });
    written(doc, "q 1 0 0 1 60 300 cm /Own Do Q", { XObject: { Own: own } });
    const frame = { x: 50, y: 250, width: 300, height: 200 };
    expect((await crop(await open(await doc.save()), { frames: [frame, frame] })).unsure).toEqual([0]);
  });
});

/** The points of a picture as numbers, whichever way they are packed. */
async function dotsOf(one: PDFRawStream, colours = 1): Promise<number[]> {
  const raw = await unpack(new Uint8Array(one.contents));
  return [...(one.dict.has(PDFName.of("DecodeParms")) ? rows(raw, (numberAt(one.dict, "Width") ?? 0) * colours, numberAt(one.dict, "Height") ?? 0, colours) : raw)];
}
describe("cutting pictures", () => {
  /** The pixels of the only picture of a file, and where it stands. */
  async function pictureIn(bytes: Uint8Array) {
    const doc = await PDFDocument.load(bytes);
    const [page] = doc.getPages();
    const list = dictAt(page.node.Resources(), "XObject");
    const stream = list?.values().map((ref) => doc.context.lookup(ref)).find((one) => one instanceof PDFRawStream) as PDFRawStream;
    const [width, height] = [numberAt(stream.dict, "Width") ?? 0, numberAt(stream.dict, "Height") ?? 0];
    return { doc, page, stream, width, height, drawing: Buffer.from(await unpack(new Uint8Array((page.node.Contents() as PDFRawStream).contents))).toString() };
  }
  async function sheet(picture: Uint8Array, more?: (doc: PDFDocument, ref: PDFDict) => void): Promise<PDFDocument> {
    const doc = await PDFDocument.create();
    const page = doc.addPage([400, 400]);
    const { ref } = await embedPng(doc, picture);
    more?.(doc, (doc.context.lookup(ref) as PDFRawStream).dict);
    const name = page.node.newXObject("Scan", ref);
    page.pushOperators(pushGraphicsState(), concatTransformationMatrix(400, 0, 0, 400, 0, 0), drawObject(name), popGraphicsState());
    return open(await doc.save());
  }
  it("removes the rows and columns outside", async () => {
    // Each pixel says where it was.
    const doc = await sheet(png(100, 100, (x, y) => [x, y, 7, 255]).buffer);
    const { bytes, unsure } = await crop(doc, { frames: [{ x: 100, y: 200, width: 40, height: 80 }] });
    expect(unsure).toEqual([]);
    const { stream, width, height, drawing } = await pictureIn(bytes);
    expect([width, height]).toEqual([10, 20]);
    const pixels = await dotsOf(stream, 3);
    // 80 units below the upper edge is row 30, and 100 units from the left is column 25.
    expect([pixels.length, pixels.slice(0, 3), pixels.slice(-3)]).toEqual([600, [25, 30, 7], [34, 49, 7]]);
    expect(drawing).toContain("0.1 0 0 0.2 0.25 0.5 cm");
  });
  it("cuts the mask along with the picture", async () => {
    const doc = await sheet(png(100, 100, (x, y) => [x, y, 7, x]).buffer);
    const { bytes } = await crop(doc, { frames: [{ x: 100, y: 200, width: 40, height: 80 }] });
    const { stream } = await pictureIn(bytes);
    const mask = streamAt(stream.dict, "SMask") as PDFRawStream;
    expect([numberAt(mask.dict, "Width"), numberAt(mask.dict, "Height")]).toEqual([10, 20]);
    expect((await dotsOf(mask)).slice(0, 11)).toEqual([25, 26, 27, 28, 29, 30, 31, 32, 33, 34, 25]);
  });
  it("packs photos and drawings each in the way that suits them", async () => {
    let seed = 7;
    const rough = () => {
      seed = (seed * 48271) % 2147483647;
      return seed % 7;
    };
    // Soft colours, and dots of two colours without any order.
    const [soft, flat] = [png(200, 200, (x, y) => [x + rough(), y + rough(), (x + y) / 2 + rough(), 255]), png(200, 200, () => (rough() > 3 ? [255, 250, 240, 255] : [10, 60, 200, 255]))];
    const sizes: boolean[] = [];
    for (const picture of [soft, flat]) {
      const { bytes } = await crop(await sheet(picture.buffer), { frames: [{ x: 100, y: 100, width: 200, height: 200 }] });
      const { stream, width, height } = await pictureIn(bytes);
      expect([width, height]).toEqual([100, 100]);
      sizes.push(stream.dict.has(PDFName.of("DecodeParms")));
      const pixels = await dotsOf(stream, 3);
      const other = sizes.length === 1 ? deflateSync(Uint8Array.from(pixels)) : deflateSync(filtered(Uint8Array.from(pixels), 300, 100));
      expect(stream.contents.length).toBeLessThan(other.length * 1.02);
    }
    expect(sizes).toEqual([true, false]);
  });
  it("cuts black and white scans, and leaves no pixel in the rest of a byte", async () => {
    const doc = await PDFDocument.create();
    const page = doc.addPage([400, 400]);
    // 100 dots in 13 bytes, all black.
    const scan = doc.context.register(doc.context.stream(new Uint8Array(13 * 100).fill(255), { Type: "XObject", Subtype: "Image", Width: 100, Height: 100, BitsPerComponent: 1, ColorSpace: "DeviceGray" }));
    const name = page.node.newXObject("Scan", scan);
    page.pushOperators(pushGraphicsState(), concatTransformationMatrix(400, 0, 0, 400, 0, 0), drawObject(name), popGraphicsState());
    const { bytes, unsure } = await crop(await open(await doc.save()), { frames: [{ x: 100, y: 200, width: 40, height: 80 }] });
    expect(unsure).toEqual([]);
    const { stream, width, drawing } = await pictureIn(bytes);
    // It begins at dot 24, the last one before 25 where a byte begins.
    expect(width).toBe(11);
    expect([...(await unpack(new Uint8Array(stream.contents))).subarray(0, 2)]).toEqual([255, 0b11100000]);
    expect(drawing).toContain("0.11 0 0 0.2 0.24 0.5 cm");
  });
  /** A page of 320 × 160 that is filled by one picture, and one with words only. */
  async function filled(bytes: Uint8Array, entries: Record<string, unknown>): Promise<PDFDocument> {
    const doc = await PDFDocument.create();
    const page = doc.addPage([320, 160]);
    const name = page.node.newXObject("Scan", doc.context.register(doc.context.stream(bytes, { Type: "XObject", Subtype: "Image", BitsPerComponent: 8, ColorSpace: "DeviceRGB", ...entries } as never)));
    page.pushOperators(pushGraphicsState(), concatTransformationMatrix(320, 0, 0, 160, 0, 0), drawObject(name), popGraphicsState());
    doc.addPage([320, 160]).drawText("Only words");
    return open(await doc.save());
  }
  const frames = [{ x: 0, y: 0, width: 100, height: 160 }, { x: 0, y: 0, width: 320, height: 100 }];
  it("cuts a photo without painting it again, however it is packed", async () => {
    const jpeg = new Uint8Array(photo(6));
    const size = { Width: 32, Height: 16 };
    const once = await filled(jpeg, { ...size, Filter: "DCTDecode" });
    const twice = await filled(new Uint8Array(deflateSync(jpeg)), { ...size, Filter: ["FlateDecode", "DCTDecode"] });
    for (const doc of [once, twice]) {
      const { bytes, unsure } = await crop(doc, { frames });
      expect(unsure).toEqual([]);
      const { stream, width, height } = await pictureIn(bytes);
      expect([width, height, nameAt(stream.dict, "Filter")]).toEqual([10, 16, "DCTDecode"]);
      expect(headOf(stream.contents)).toMatchObject({ width: 10, height: 16, colours: 3 });
      // The note on how the camera was held can come with a small copy of the whole photo.
      expect(Buffer.from(stream.contents).includes("Exif")).toBe(false);
    }
  });
  it("cuts a fax without painting it again", async () => {
    const stripes = Array.from({ length: 16 }, (_, row) => [row, row + 8, 30]);
    const doc = await filled(fax(stripes, 32), { Width: 32, Height: 16, BitsPerComponent: 1, ColorSpace: "DeviceGray", Filter: "CCITTFaxDecode", DecodeParms: { K: -1, Columns: 32, BlackIs1: true } });
    const { bytes, unsure } = await crop(doc, { frames });
    expect(unsure).toEqual([]);
    const { stream, width, height } = await pictureIn(bytes);
    expect([width, height]).toEqual([10, 16]);
    expect(stream.dict.lookup(PDFName.of("DecodeParms"))?.toString().replace(/\s+/g, " ")).toBe("<< /K -1 /Columns 10 /Rows 16 /BlackIs1 true >>");
    expect(unfax(stream.contents, { columns: 10, rows: 16, k: -1, aligned: false })).toEqual(stripes.map((row) => row.filter((place) => place < 10)));
  });
  it("cuts pictures that stand inside the drawing", async () => {
    const doc = await PDFDocument.create();
    // Eight dots in two rows, each with the number of its colour in a list of four, and four grey ones that are named in full.
    written(doc, "q 80 0 0 40 40 300 cm BI /W 8 /H 2 /BPC 8 /CS [/I /RGB 3 <FF0000 00FF00 0000FF FFFFFF>] /F /AHx ID 0001020301020300 0101010102020202> EI Q");
    written(doc, "q 80 0 0 40 40 300 cm BI /Width 2 /Height 2 /BitsPerComponent 8 /ColorSpace /DeviceGray /Filter /ASCIIHexDecode ID 11223344> EI Q q 10 0 0 10 60 310 cm BI /W 1 /H 1 /IM true ID \x00 EI Q");
    const { bytes, unsure } = await crop(await open(await doc.save()), { frames: [{ x: 60, y: 200, width: 40, height: 120 }, { x: 60, y: 200, width: 40, height: 200 }] });
    expect(unsure).toEqual([]);
    const made = await PDFDocument.load(bytes);
    const pictures = made.context.enumerateIndirectObjects().flatMap(([, one]) => (one instanceof PDFRawStream && nameAt(one.dict, "Subtype") === "Image" ? [one] : []));
    // The dots 2 to 5 of the lower row, and the right column of the grey one, which the frame cuts in the middle of a dot.
    const inside = await Promise.all(pictures.map(async (one) => [numberAt(one.dict, "Width"), numberAt(one.dict, "Height"), ...(await dotsOf(one))]));
    expect(inside).toEqual([[4, 1, 1, 1, 2, 2], [2, 2, 0x11, 0x22, 0x33, 0x44]]);
    const drawings = await Promise.all(made.getPages().map(async (page) => Buffer.from(await unpack(new Uint8Array((page.node.Contents() as PDFRawStream).contents))).toString("latin1")));
    expect(drawings.map((one) => one.split("BI").length - 1)).toEqual([0, 1]);
    expect(drawings[0]).toContain("0.5 0 0 0.5 0.25 0 cm");
  });
  it("says which pages it could not cut, and takes them as pictures", async () => {
    // JPEG 2000 is not taken apart here.
    const make = () => filled(new Uint8Array(40), { Width: 32, Height: 16, Filter: "JPXDecode" });
    expect((await crop(await make(), { frames })).unsure).toEqual([0]);
    // Painted, the page is a picture and nothing of the old drawing is left.
    const painted = await crop(await make(), { frames, painted: { 0: { name: "page.png", kind: "png", bytes: png(50, 80).buffer } } });
    expect(painted.unsure).toEqual([]);
    expect((await pictureIn(painted.bytes)).drawing.trim()).toBe("q 100 0 0 160 0 0 cm /Page Do Q");
  });
  it("leaves out a picture that lies outside", async () => {
    const doc = await PDFDocument.create();
    const page = doc.addPage([400, 400]);
    const { ref } = await embedPng(doc, png(50, 50).buffer);
    const name = page.node.newXObject("Scan", ref);
    page.pushOperators(pushGraphicsState(), concatTransformationMatrix(100, 0, 0, 100, 0, 0), drawObject(name), popGraphicsState());
    const { bytes } = await crop(await open(await doc.save()), { frames: [{ x: 200, y: 200, width: 100, height: 100 }] });
    const made = await PDFDocument.load(bytes);
    expect(made.context.enumerateIndirectObjects().some(([, one]) => one instanceof PDFRawStream && one.dict.get(PDFName.of("Subtype")) === PDFName.of("Image"))).toBe(false);
  });
});

describe("drawing instructions", () => {
  const read = (text: string) => [...steps(Buffer.from(text, "latin1"))].map(({ op, args }) => [op, ...args.map((one) => (one instanceof Uint8Array ? Buffer.from(one).toString("latin1") : one))]);
  it("are read the way they are written", () => {
    expect(read("q % a note (with a bracket\n-.5 +2 1. --3 re/N#20ame gs(a\\(b\\051\\\nc(d)\\101)Tj<41 4>Tj Q")).toEqual([["q"], ["re", -0.5, 2, 1, -3], ["gs", { name: "N ame" }], ["Tj", "a(b)c(d)A"], ["Tj", "A@"], ["Q"]]);
    expect(read("[(a) -2.5 (b)] TJ /T <</MCID 3 /L [1 2]>> BDC")).toEqual([["TJ", [Uint8Array.of(97), -2.5, Uint8Array.of(98)]], ["BDC", { name: "T" }, new Map<string, unknown>([["MCID", 3], ["L", [1, 2]]])]]);
  });
  it("may hold a picture whose data looks like an end", () => {
    const [picture, next] = [...steps(Buffer.from("BI /W 2 /H 1 ID \x01 EI\x02\x03 EI\nQ", "latin1"))];
    expect(picture.op).toBe("BI");
    expect(picture.data?.length).toBe(6);
    expect(next.op).toBe("Q");
  });
});
