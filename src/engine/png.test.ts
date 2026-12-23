import { PDFArray, PDFName, PDFNumber, PDFRawStream, type PDFRef } from "pdf-lib";
import { describe, expect, it } from "vitest";
import { PDFDocument } from "../../e2e/papers";
import { png } from "../../e2e/samples";
import { listAt, nameAt, numberAt } from "./low";
import { embedPng, unpack } from "./png";

/** Reads a picture back out of the document, the way a PDF reader does. */
async function pixels(doc: PDFDocument, ref: PDFRef): Promise<{ rows: number[][]; mask?: number[][]; space: string }> {
  const stream = doc.context.lookup(ref) as PDFRawStream;
  const { dict } = stream;
  const height = numberAt(dict, "Height") ?? 0;
  const raw = await unpack(new Uint8Array(stream.contents));
  const row = raw.length / height - 1;
  const rows: number[][] = [];
  for (let line = 0; line < height; line += 1) {
    const filter = raw[line * (row + 1)];
    expect([0, 2]).toContain(filter);
    rows.push(Array.from({ length: row }, (_, index) => (raw[line * (row + 1) + 1 + index] + (filter === 2 && line ? rows[line - 1][index] : 0)) & 255));
  }
  const mask = dict.get(PDFName.of("SMask")) as PDFRef | undefined;
  return { rows, mask: mask ? (await pixels(doc, mask)).rows : undefined, space: nameAt(dict, "ColorSpace") ?? listAt(dict, "ColorSpace")?.get(0).toString() ?? "" };
}
const palette = "iVBORw0KGgoAAAANSUhEUgAAAAYAAAAEAgMAAADQaqbQAAAACVBMVEVMaXEUFNzcFBTvPMFOAAAAAnRSTlMAgJsrThgAAAAJcEhZcwAAA+gAAAPoAbV7UmsAAAANSURBVAiZY1jKwABDABDOApUtj0wgAAAAAElFTkSuQmCC";

describe("PNG pictures", () => {
  it("keep every colour, and what can be seen through", async () => {
    const doc = await PDFDocument.create();
    const picture = png(5, 3, (x, y) => [x * 40, y * 90, 200, x === 4 ? 0 : 255]).buffer;
    const { ref, width, height } = await embedPng(doc, picture);
    expect([width, height]).toEqual([5, 3]);
    const { rows, mask } = await pixels(doc, ref);
    expect(rows[2]).toEqual([0, 180, 200, 40, 180, 200, 80, 180, 200, 120, 180, 200, 160, 180, 200]);
    expect(mask).toEqual([[255, 255, 255, 255, 0], [255, 255, 255, 255, 0], [255, 255, 255, 255, 0]]);
  });
  it("need no mask when nothing can be seen through", async () => {
    const doc = await PDFDocument.create();
    const { ref } = await embedPng(doc, png(4, 4, () => [1, 2, 3, 255]).buffer);
    expect((await pixels(doc, ref)).mask).toBeUndefined();
  });
  it("may have a list of colours, some of them see-through", async () => {
    const doc = await PDFDocument.create();
    const { ref } = await embedPng(doc, Buffer.from(palette, "base64"));
    const { mask, space } = await pixels(doc, ref);
    expect(space).toBe("/Indexed");
    expect(mask?.[0]).toEqual([255, 255, 128, 128, 0, 0]);
    const list = (doc.context.lookup(ref) as PDFRawStream).dict.lookup(PDFName.of("ColorSpace"), PDFArray);
    const colours = (list.lookup(3) as PDFRawStream).contents;
    expect([...colours.subarray(6, 9)]).toEqual([220, 20, 20]);
    expect(list.lookup(2, PDFNumber).asNumber()).toBe(2);
  });
  it("are refused when they are cut short or damaged, instead of being read forever", async () => {
    const doc = await PDFDocument.create();
    const whole = png(60, 60).buffer;
    await expect(embedPng(doc, whole.subarray(0, 60))).rejects.toThrow();
    await expect(embedPng(doc, whole.subarray(0, whole.length - 40))).rejects.toThrow();
    const bent = Buffer.from(whole);
    bent.fill(0, 60, 90);
    await expect(embedPng(doc, bent)).rejects.toThrow();
    // All data is there, but the picture says it is twice as high.
    const tall = Buffer.from(whole);
    tall.writeUInt32BE(120, 20);
    await expect(embedPng(doc, tall)).rejects.toThrow("cut short");
  });
});
