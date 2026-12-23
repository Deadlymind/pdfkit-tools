// PNG pictures go into a PDF nearly as they are: both pack pixels in the same way. Only the see-through part has
// to be taken out, because a PDF keeps it as a picture of its own. Every picture is unpacked once to see that it is
// whole; the decoder of pdf-lib runs forever on one that is cut short.
import type { PDFDocument, PDFRef } from "pdf-lib";
import { spaceFor } from "./colours";

type Png = { width: number; height: number; depth: number; kind: number; woven: boolean; data: Uint8Array<ArrayBuffer>; palette?: Uint8Array; clear?: Uint8Array; /** Packed. */ profile?: Uint8Array };

const join = (parts: readonly Uint8Array[]): Uint8Array<ArrayBuffer> => {
  const whole = new Uint8Array(parts.reduce((sum, { length }) => sum + length, 0));
  let at = 0;
  for (const part of parts) {
    whole.set(part, at);
    at += part.length;
  }
  return whole;
};
const through = async (data: Uint8Array<ArrayBuffer>, way: DecompressionStream | CompressionStream): Promise<Uint8Array<ArrayBuffer>> => new Uint8Array(await new Response(new Blob([data]).stream().pipeThrough(way)).arrayBuffer());
export const pack = (data: Uint8Array<ArrayBuffer>) => through(data, new CompressionStream("deflate"));
export const unpack = (data: Uint8Array<ArrayBuffer>) => through(data, new DecompressionStream("deflate"));

function read(bytes: Uint8Array): Png {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const parts: Uint8Array[] = [];
  let png: Omit<Png, "data"> | undefined;
  for (let at = 8; at + 12 <= bytes.length; ) {
    const size = view.getUint32(at);
    const kind = String.fromCharCode(...bytes.subarray(at + 4, at + 8));
    const data = bytes.subarray(at + 8, at + 8 + size);
    if (data.length < size) break;
    if (kind === "IHDR") png = { width: view.getUint32(at + 8), height: view.getUint32(at + 12), depth: data[8], kind: data[9], woven: data[12] === 1 };
    else if (kind === "PLTE" && png) png.palette = data;
    else if (kind === "tRNS" && png) png.clear = data;
    else if (kind === "iCCP" && png) png.profile = data.subarray(data.indexOf(0) + 2);
    else if (kind === "IDAT") parts.push(data);
    else if (kind === "IEND") break;
    at += 12 + size;
  }
  if (!png?.width || !png.height || !parts.length) throw new Error("This is no whole PNG picture.");
  return { ...png, data: join(parts) };
}

/** Undoes the filters: each row was written as the difference to what stands around it. */
export function plain(raw: Uint8Array, row: number, height: number, step: number): Uint8Array {
  const out = new Uint8Array(row * height);
  for (let line = 0; line < height; line += 1) {
    const filter = raw[line * (row + 1)];
    const from = line * (row + 1) + 1;
    const to = line * row;
    for (let index = 0; index < row; index += 1) {
      const left = index >= step ? out[to + index - step] : 0;
      const up = line ? out[to + index - row] : 0;
      let guess = 0;
      if (filter === 1) guess = left;
      else if (filter === 2) guess = up;
      else if (filter === 3) guess = (left + up) >> 1;
      else if (filter === 4) {
        const corner = line && index >= step ? out[to + index - row - step] : 0;
        const [a, b, c] = [Math.abs(up - corner), Math.abs(left - corner), Math.abs(left + up - corner * 2)];
        guess = a <= b && a <= c ? left : b <= c ? up : corner;
      }
      out[to + index] = raw[from + index] + guess;
    }
  }
  return out;
}

/** Writes each row as the difference to the one above it, which packs much better. */
export function filtered(pixels: Uint8Array, row: number, height: number): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array((row + 1) * height);
  for (let line = 0; line < height; line += 1) {
    const to = line * (row + 1);
    out[to] = 2;
    for (let index = 0; index < row; index += 1) out[to + 1 + index] = pixels[line * row + index] - (line ? pixels[(line - 1) * row + index] : 0);
  }
  return out;
}

export async function embedPng(doc: PDFDocument, bytes: Uint8Array): Promise<{ ref: PDFRef; width: number; height: number }> {
  const png = read(bytes);
  const { width, height, depth, kind, palette, clear } = png;
  const colours = ({ 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 } as Record<number, number>)[kind];
  if (png.woven || !colours || (kind === 3 && !palette)) throw new Error("This kind of PNG picture has to be painted again.");
  const row = Math.ceil((width * colours * depth) / 8);
  const raw = await unpack(png.data);
  if (raw.length < (row + 1) * height) throw new Error("This PNG picture is cut short.");
  const { context } = doc;
  const profile = png.profile && (await unpack(new Uint8Array(png.profile)).catch(() => undefined));
  const grey = spaceFor(doc, 1, profile);
  const colour = spaceFor(doc, 3, profile);

  const add = (data: Uint8Array, count: number, bits: number, space: unknown, more: Record<string, unknown> = {}) =>
    context.register(
      context.stream(data, {
        Type: "XObject",
        Subtype: "Image",
        Width: width,
        Height: height,
        BitsPerComponent: bits,
        ColorSpace: space as string,
        Filter: "FlateDecode",
        DecodeParms: { Predictor: 15, Colors: count, BitsPerComponent: bits, Columns: width },
        ...(more as Record<string, string>),
      }),
    );
  const mask = async (alpha: Uint8Array, bits: number) => (alpha.every((one) => one === 255) ? {} : { SMask: add(await pack(filtered(alpha, alpha.length / height, height)), 1, bits, "DeviceGray") });

  if (kind === 4 || kind === 6) {
    const size = depth / 8;
    const step = colours * size;
    const pixels = plain(raw, row, height, step);
    const own = (colours - 1) * size;
    const [picture, alpha] = [new Uint8Array(width * height * own), new Uint8Array(width * height * size)];
    for (let index = 0; index < width * height; index += 1) {
      for (let part = 0; part < own; part += 1) picture[index * own + part] = pixels[index * step + part];
      for (let part = 0; part < size; part += 1) alpha[index * size + part] = pixels[index * step + own + part];
    }
    const seen = await mask(alpha, depth);
    return { ref: add(await pack(filtered(picture, width * own, height)), colours - 1, depth, colours === 2 ? grey : colour, seen), width, height };
  }
  if (kind === 3 && palette) {
    const space = ["Indexed", colour, palette.length / 3 - 1, context.register(context.stream(palette))];
    let seen: Record<string, unknown> = {};
    if (clear) {
      const pixels = plain(raw, row, height, 1);
      const alpha = new Uint8Array(width * height);
      const most = 2 ** depth - 1;
      for (let y = 0; y < height; y += 1) {
        for (let x = 0; x < width; x += 1) {
          const number = (pixels[y * row + ((x * depth) >> 3)] >> (8 - depth - ((x * depth) & 7))) & most;
          alpha[y * width + x] = clear[number] ?? 255;
        }
      }
      seen = await mask(alpha, 8);
    }
    return { ref: add(png.data, 1, depth, space, seen), width, height };
  }
  // One colour that counts as see-through.
  const key = clear ? Array.from({ length: clear.length / 2 }, (_, index) => (clear[index * 2] << 8) | clear[index * 2 + 1]) : [];
  return { ref: add(png.data, colours, depth, colours === 1 ? grey : colour, key.length === colours ? { Mask: key.flatMap((one) => [one, one]) } : {}), width, height };
}
