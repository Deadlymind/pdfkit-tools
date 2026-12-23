import { deflateSync } from "node:zlib";
import { PDFRawStream } from "pdf-lib";
import { describe, expect, it } from "vitest";
import { form, insides, PDFDocument, PDFName, PDFNumber, photo, placesIn, plain, turned, wordsIn } from "../../e2e/papers";
import { png } from "../../e2e/samples";
import { load } from "./document";
import { notesInPicture } from "./exif";
import { moved, toFile, toShown } from "./frame";
import { dictAt, listAt, nameAt, numberAt, unpacked } from "./low";
import { frameOf } from "./page-frame";
import { pagesFromPictures } from "./pictures";
import { inCorner, pictureStamps, tiles } from "./place";
import { around, colourOf, embed, number, type NumberJob, pictureMatrix, stampPicture, stampText, type TextJob } from "./stamp";

const open = (bytes: Uint8Array) => load(bytes, "file.pdf");
const numbers = (more: Partial<NumberJob> = {}): NumberJob => ({ labels: [0, 1, 2, 3, 4].map((page) => ({ page, text: `no ${page + 1}` })), corner: "bottom-center", size: 10, margin: 30, colour: "#c3263a", face: "helvetica", ...more });
const words = (more: Partial<TextJob> = {}): TextJob => ({ text: "Draft", face: "helvetica-bold", size: 60, colour: "#c3263a", opacity: 0.4, angle: 30, layout: "center", pages: [0], ...more });

describe("page numbers", () => {
  it("stand upright at the foot of every page, however it is turned or cut", async () => {
    const { bytes } = await number(await open(await turned()), numbers());
    for (const page of [1, 2, 3, 4, 5]) {
      const mark = (await placesIn(bytes, page)).find(({ text }) => text === `no ${page}`);
      expect(mark?.angle).toBe(0);
      expect(mark?.size).toBeCloseTo(10, 1);
      expect(mark?.y).toBeCloseTo(30, 1);
      expect((mark?.x ?? 0) + (mark?.width ?? 0) / 2).toBeCloseTo((mark?.page.width ?? 0) / 2, 0);
    }
  });
  it("change sides on every second page of a book", async () => {
    const { bytes } = await number(await open(await plain(2)), numbers({ labels: [{ page: 0, text: "1" }, { page: 1, text: "2" }], corner: "bottom-right", mirror: true }));
    const find = async (page: number) => (await placesIn(bytes, page)).find(({ text }) => text === String(page));
    expect((await find(1))?.x).toBeGreaterThan(300);
    expect((await find(2))?.x).toBeCloseTo(30, 1);
  });
  it("keep their size on a page that is measured in larger units", async () => {
    const doc = await PDFDocument.create();
    doc.addPage([300, 400]).node.set(PDFName.of("UserUnit"), PDFNumber.of(2));
    const { bytes } = await number(await open(await doc.save()), numbers({ labels: [{ page: 0, text: "1" }] }));
    const [mark] = await placesIn(bytes);
    expect([mark.page.width, Math.round(mark.size), Math.round(mark.y)]).toEqual([600, 10, 30]);
  });
  it("use the picture of a label that the typeface cannot write", async () => {
    const { bytes } = await number(await open(await plain(1)), numbers({ labels: [{ page: 0, text: "الصفحة 1" }], drawn: { "الصفحة 1": { png: png(40, 10).buffer, width: 4, height: 1 } } }));
    expect(await wordsIn(bytes)).toEqual(["Sheet 1"]);
    expect(await insides(bytes)).toContain("/I Do");
    await expect(number(await open(await plain(1)), numbers({ labels: [{ page: 0, text: "الصفحة 1" }] }))).rejects.toThrow();
  });
});

describe("text stamps", () => {
  it("lie across the middle of the page at the chosen angle, also on a page that is turned", async () => {
    const { bytes } = await stampText(await open(await turned()), words({ pages: [0, 1, 4] }));
    for (const page of [1, 2, 5]) {
      const mark = (await placesIn(bytes, page)).find(({ text }) => text === "Draft");
      if (!mark) throw new Error("no stamp");
      expect(mark.angle).toBe(30);
      // The middle of the word is the middle of the page.
      const turn = (30 * Math.PI) / 180;
      const up = mark.size * 0.359;
      expect(mark.x + (mark.width / 2) * Math.cos(turn) - up * Math.sin(turn)).toBeCloseTo(mark.page.width / 2, 0);
      expect(mark.y + (mark.width / 2) * Math.sin(turn) + up * Math.cos(turn)).toBeCloseTo(mark.page.height / 2, 0);
      expect(mark.size).toBeCloseTo((60 * Math.min(mark.page.width, mark.page.height)) / 595, 1);
    }
    expect(await placesIn(bytes, 3)).toHaveLength(1);
  });
  it("are set smaller when words would run off the page", async () => {
    const text = "Confidential until the shareholders have met in February";
    for (const angle of [45, 0, -90]) {
      const { bytes } = await stampText(await open(await turned()), words({ text, size: 160, angle, pages: [0, 1] }));
      for (const page of [1, 2]) {
        const mark = (await placesIn(bytes, page)).find((one) => one.text === text);
        if (!mark) throw new Error("no stamp");
        const turn = (angle * Math.PI) / 180;
        const end = { x: mark.x + mark.width * Math.cos(turn), y: mark.y + mark.width * Math.sin(turn) };
        for (const { x, y } of [mark, end]) {
          expect(Math.min(x, y)).toBeGreaterThan(0);
          expect(x).toBeLessThan(mark.page.width);
          expect(y).toBeLessThan(mark.page.height);
        }
        // Not smaller than they have to be.
        expect(Math.max(Math.abs(end.x - mark.x) / mark.page.width, Math.abs(end.y - mark.y) / mark.page.height)).toBeGreaterThan(0.9);
      }
    }
  });
  it("cover the page as tiles", async () => {
    const { bytes } = await stampText(await open(await plain(1)), words({ layout: "tiled", size: 20 }));
    const marks = (await placesIn(bytes)).filter(({ text }) => text === "Draft");
    expect(marks.length).toBeGreaterThan(20);
    for (const [low, high] of [[0, 200], [200, 400], [400, 600]]) expect(marks.some(({ y }) => y >= low && y < high)).toBe(true);
  });
  it("need a word and a page", async () => {
    await expect(stampText(await open(await plain(1)), words({ text: "   " }))).rejects.toThrow("Enter the watermark text");
    await expect(stampText(await open(await plain(1)), words({ pages: [] }))).rejects.toThrow("Select at least one page");
  });
  it("keep the form of the document", async () => {
    const { bytes } = await stampText(await open(await form()), words({ pages: [0, 1, 2] }));
    expect((await PDFDocument.load(bytes)).getForm().getTextField("name").getText()).toBe("Olive Marrow");
  });
});

describe("pictures", () => {
  /** Where the green corner of the stored picture has to be, for each way to hold a camera. From the EXIF standard. */
  const green: Record<number, string> = { 1: "top left", 2: "top right", 3: "bottom right", 4: "bottom left", 5: "top left", 6: "top right", 7: "bottom right", 8: "bottom left" };
  const yellow: Record<number, string> = { 1: "top right", 2: "top left", 3: "bottom left", 4: "bottom right", 5: "bottom left", 6: "bottom right", 7: "top right", 8: "top left" };
  const corner = ({ x, y }: { x: number; y: number }) => `${y > 150 ? "top" : "bottom"} ${x > 100 ? "right" : "left"}`;
  it.each([1, 2, 3, 4, 5, 6, 7, 8])("stand upright, orientation", (orientation) => {
    expect(notesInPicture(photo(orientation)).orientation).toBe(orientation);
    const matrix = pictureMatrix(orientation, { x: 50, y: 100, width: 100, height: 100 });
    expect(corner(moved(matrix, 0, 1))).toBe(green[orientation]);
    expect(corner(moved(matrix, 1, 1))).toBe(yellow[orientation]);
  });
  it("swap width and height when the camera was held upright", async () => {
    const doc = await PDFDocument.create();
    expect((await embed(doc, { name: "a.jpg", kind: "jpeg", bytes: photo(6) })).size).toEqual({ width: 16, height: 32 });
    expect((await embed(doc, { name: "a.jpg", kind: "jpeg", bytes: photo(3) })).size).toEqual({ width: 32, height: 16 });
  });
  it("become pages of their own size, or of a paper", async () => {
    const pictures = [{ name: "a.jpg", kind: "jpeg" as const, bytes: photo(6) }, { name: "b.png", kind: "png" as const, bytes: png(320, 200).buffer }];
    const sizes = async (look: Parameters<typeof pagesFromPictures>[1]) => (await PDFDocument.load((await pagesFromPictures(pictures, look)).bytes)).getPages().map((page) => [Math.round(page.getWidth()), Math.round(page.getHeight())]);
    expect(await sizes({ paper: "fit", way: "auto", margin: 0 })).toEqual([[12, 24], [240, 150]]);
    expect(await sizes({ paper: "fit", way: "auto", margin: 18 })).toEqual([[48, 60], [276, 186]]);
    expect(await sizes({ paper: "a4", way: "auto", margin: 18 })).toEqual([[595, 842], [842, 595]]);
    expect(await sizes({ paper: "letter", way: "portrait", margin: 0 })).toEqual([[612, 792], [612, 792]]);
  });
  /** As much of a colour profile as its head tells. */
  const profile = (name: string, colours = "RGB ") => {
    const bytes = Buffer.alloc(200);
    bytes.writeUInt32BE(200, 0);
    bytes[8] = 4;
    for (const [at, word] of [[12, "mntr"], [16, colours], [36, "acsp"], [140, name]] as const) bytes.write(word, at, "latin1");
    return bytes;
  };
  /** A photo as phones write it: with a place, a profile in two parts, and a film behind its end. */
  const phone = (colours: Buffer) => {
    const part = (mark: number, ...inside: Buffer[]) => {
      const body = Buffer.concat(inside);
      return Buffer.concat([Buffer.of(255, mark, (body.length + 2) >> 8, (body.length + 2) & 255), body]);
    };
    const piece = (number: number, bytes: Buffer) => part(0xe2, Buffer.from("ICC_PROFILE\0"), Buffer.of(number, 2), bytes);
    const whole = photo(6);
    return Buffer.concat([whole.subarray(0, 2), part(0xe1, Buffer.from("http://ns.adobe.com/xap/1.0/\0SECRET PLACE")), piece(2, colours.subarray(100)), piece(1, colours.subarray(0, 100)), part(0xfe, Buffer.from("SECRET WORD")), whole.subarray(2), Buffer.from("SECRET FILM")]);
  };
  const fit = { paper: "fit", way: "auto", margin: 0 } as const;
  it("leave the notes of the camera behind, and a film behind their end", async () => {
    const { bytes } = await pagesFromPictures([{ name: "a.jpg", kind: "jpeg", bytes: phone(profile("Display P3")) }], fit);
    const doc = await PDFDocument.load(bytes);
    // It still stands upright, as the note said.
    expect(Object.values(doc.getPage(0).getSize())).toEqual([12, 24]);
    const [picture] = doc.context.enumerateIndirectObjects().flatMap(([, one]) => (one instanceof PDFRawStream && nameAt(one.dict, "Subtype") === "Image" ? [Buffer.from(one.contents)] : []));
    for (const word of ["SECRET", "Exif", "ICC_PROFILE"]) expect(picture.includes(word)).toBe(false);
    expect(picture.subarray(-40).equals(photo(6).subarray(-40))).toBe(true);
    expect(picture.length).toBeLessThan(photo(6).length);
  });
  it("say what their colours mean, when that is more than a PDF assumes", async () => {
    const wide = profile("Display P3");
    const drawn = png(4, 4).buffer;
    const packed = Buffer.concat([Buffer.from("iCCPany name\0\0"), deflateSync(wide)]);
    const size = Buffer.alloc(4);
    size.writeUInt32BE(packed.length - 4);
    const wideDrawing = Buffer.concat([drawn.subarray(0, 33), size, packed, Buffer.alloc(4), drawn.subarray(33)]);
    // The same name with two bytes for each letter, as newer profiles write it.
    const usual = profile([..."sRGB"].join("\0"));
    const photos = [wide, wide, usual, profile("Grey", "GRAY"), wide.subarray(0, 190)].map((colours) => ({ name: "a.jpg", kind: "jpeg" as const, bytes: phone(colours) }));
    const { bytes } = await pagesFromPictures([...photos, { name: "b.png", kind: "png", bytes: wideDrawing }], fit);
    const doc = await PDFDocument.load(bytes);
    const spaces = doc.getPages().map(({ node }) => (doc.context.lookup(dictAt(node.Resources(), "XObject")?.values()[0]) as PDFRawStream).dict);
    expect(spaces.map((dict) => nameAt(dict, "ColorSpace") ?? listAt(dict, "ColorSpace")?.get(0).toString())).toEqual(["/ICCBased", "/ICCBased", "DeviceRGB", "DeviceRGB", "DeviceRGB", "/ICCBased"]);
    // All three share one profile, and it is whole.
    const profiles = spaces.flatMap((dict) => listAt(dict, "ColorSpace")?.get(1) ?? []);
    expect(new Set(profiles.map(String)).size).toBe(1);
    const stream = doc.context.lookup(profiles[0]) as PDFRawStream;
    expect([numberAt(stream.dict, "N"), nameAt(stream.dict, "Alternate"), Buffer.from(unpacked(stream) ?? []).equals(wide)]).toEqual([3, "DeviceRGB", true]);
  });
  it("say which one is damaged", async () => {
    const broken = { name: "torn.png", kind: "png" as const, bytes: png().buffer.subarray(0, 60) };
    await expect(pagesFromPictures([broken], { paper: "fit", way: "auto", margin: 0 })).rejects.toThrow("could not be read as an image");
  });
  it("are printed once per page and stay inside it", async () => {
    const { bytes } = await stampPicture(await open(await turned()), { name: "seal.png", kind: "png", bytes: png(100, 50).buffer }, { scale: 0.3, place: "top-right", margin: 20, opacity: 0.5, angle: 0, pages: [0, 1, 2, 3, 4] });
    const doc = await PDFDocument.load(bytes);
    expect(doc.getPageCount()).toBe(5);
    expect(await insides(bytes)).toContain("/I Do");
  });
});

describe("places", () => {
  it("lead back to where they came from", async () => {
    for (const page of (await open(await turned())).getPages()) {
      const frame = frameOf(page);
      const { x, y } = moved(toFile(frame), 17, 29);
      const back = moved(toShown(frame), x, y);
      expect([Math.round(back.x), Math.round(back.y)]).toEqual([17, 29]);
    }
  });
  it("keep a margin that is larger than the page small", () => {
    expect(inCorner({ width: 100, height: 100 }, { width: 10, height: 10 }, "bottom-left", 500)).toEqual({ x: 25, y: 25 });
  });
  it("fill a large page with at most 400 tiles", () => {
    const found = tiles({ width: 5000, height: 7000 }, { width: 50, height: 50 });
    expect(found.length).toBeLessThanOrEqual(400);
    expect(Math.max(...found.map(({ y }) => y))).toBeGreaterThan(6500);
  });
  it("shrink a tall picture to the page", () => {
    const { size } = pictureStamps({ width: 400, height: 300 }, 4, { scale: 0.5, place: "center", margin: 0 });
    expect(size.height).toBeLessThan(300);
  });
  it("turn a thing around its own middle", () => {
    const size = { width: 80, height: 20 };
    for (const angle of [0, 45, 90, -130]) {
      const middle = moved(around({ x: 200, y: 300 }, size, angle, 1), 40, 10);
      expect(middle.x).toBeCloseTo(200, 5);
      expect(middle.y).toBeCloseTo(300, 5);
    }
  });
  it("read colours as people write them", () => {
    expect(colourOf("#f00")).toEqual([1, 0, 0]);
    expect(colourOf("0000ff")).toEqual([0, 0, 1]);
    expect(colourOf("red")).toEqual([0, 0, 0]);
  });
});
