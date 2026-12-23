// How wide the letters of a typeface are, to know where each of them stands on the page.
import { PDFArray, PDFDict, PDFName, PDFNumber, StandardFontEmbedder, StandardFonts } from "pdf-lib";
import { type Token, isName, steps } from "./drawing";
import { dictAt, itemsOf, listAt, nameAt, numberAt, numbersOf, streamAt, unpacked } from "./low";

/** One letter as it is written in the file, with its width in sizes of the type. */
export type Glyph = { code: Uint8Array; width: number; /** Word spacing is added after it. */ space: boolean };
export type Face = {
  glyphs: (text: Uint8Array) => Glyph[];
  /** Runs from top to bottom. */
  down: boolean;
  /** The part of a line that its letters fill, from the baseline. */
  low: number;
  high: number;
};

const same: Record<string, StandardFonts> = {};
for (const font of Object.values(StandardFonts)) same[font.toLowerCase().replace(/[^a-z]/g, "")] = font;
Object.assign(same, {
  arial: StandardFonts.Helvetica, arialbold: StandardFonts.HelveticaBold, arialitalic: StandardFonts.HelveticaOblique, arialbolditalic: StandardFonts.HelveticaBoldOblique,
  arialmt: StandardFonts.Helvetica, arialboldmt: StandardFonts.HelveticaBold, arialitalicmt: StandardFonts.HelveticaOblique, arialbolditalicmt: StandardFonts.HelveticaBoldOblique,
  timesnewroman: StandardFonts.TimesRoman, timesnewromanps: StandardFonts.TimesRoman, timesnewromanpsmt: StandardFonts.TimesRoman, timesnewromanbold: StandardFonts.TimesRomanBold, timesnewromanpsboldmt: StandardFonts.TimesRomanBold,
  timesnewromanitalic: StandardFonts.TimesRomanItalic, timesnewromanpsitalicmt: StandardFonts.TimesRomanItalic, timesnewromanbolditalic: StandardFonts.TimesRomanBoldItalic, timesnewromanpsbolditalicmt: StandardFonts.TimesRomanBoldItalic,
  couriernew: StandardFonts.Courier, couriernewpsmt: StandardFonts.Courier, couriernewbold: StandardFonts.CourierBold, couriernewpsboldmt: StandardFonts.CourierBold,
});

/** Widths of the typefaces that every reader has built in and that a file may leave out. */
function builtIn(font: PDFDict): ((code: number) => number | undefined) | undefined {
  const name = (nameAt(font, "BaseFont") ?? "").replace(/^[A-Z]{6}\+/, "").toLowerCase().replace(/[^a-z]/g, "");
  const known = same[name];
  if (!known) return undefined;
  const { encoding, font: metrics } = StandardFontEmbedder.for(known as unknown as Parameters<typeof StandardFontEmbedder.for>[0]);
  const names = new Map<number, string>();
  for (const point of encoding.supportedCodePoints) {
    const { code, name: glyph } = encoding.encodeUnicodeCodePoint(point);
    names.set(code, glyph);
  }
  const written = dictAt(font, "Encoding");
  const base = nameAt(font, "Encoding") ?? nameAt(written, "BaseEncoding");
  // Other tables than this one agree with it in plain letters, digits and signs only.
  const agrees = base === "WinAnsiEncoding" || known === StandardFonts.Symbol || known === StandardFonts.ZapfDingbats;
  if (!agrees) for (const code of [...names.keys()]) if (code > 126 || code === 39 || code === 96) names.delete(code);
  if (!agrees) names.set(39, base === "MacRomanEncoding" ? "quotesingle" : "quoteright").set(96, base === "MacRomanEncoding" ? "grave" : "quoteleft");
  let next = 0;
  for (const one of itemsOf(listAt(written, "Differences"))) {
    if (one instanceof PDFNumber) next = one.asNumber();
    else if (one instanceof PDFName) names.set(next++, one.decodeText());
  }
  return (code) => {
    const glyph = names.get(code);
    return glyph === undefined ? undefined : metrics.getWidthOfGlyph(glyph) || undefined;
  };
}

const valueOf = (bytes: Uint8Array) => bytes.reduce((sum, byte) => sum * 256 + byte, 0);
type Codes = { read: (text: Uint8Array) => { code: Uint8Array; id: number }[]; down: boolean };

/** How the bytes of a text are cut into codes, and which letter each code stands for. */
function codesOf(font: PDFDict): Codes | undefined {
  const name = nameAt(font, "Encoding");
  const two = (text: Uint8Array) => Array.from({ length: Math.ceil(text.length / 2) }, (_, index) => ({ code: text.subarray(index * 2, index * 2 + 2), id: (text[index * 2] << 8) | (text[index * 2 + 1] ?? 0) }));
  if (name === "Identity-H" || name === "Identity-V") return { read: two, down: name.endsWith("V") };
  const stream = streamAt(font, "Encoding");
  const table = unpacked(stream);
  // A table that builds on another one is not worth the trouble.
  if (!table || stream?.dict.has(PDFName.of("UseCMap"))) return undefined;
  const spaces: { from: number; to: number; size: number }[] = [];
  const ranges: { from: number; to: number; size: number; id: number }[] = [];
  let down = numberAt(stream?.dict, "WMode") === 1;
  for (const { op, args } of steps(table)) {
    if (op === "usecmap") return undefined;
    if (op === "def" && isName(args[0]) && args[0].name === "WMode") down = args[1] === 1;
    const bytes = (token: Token | undefined) => (token instanceof Uint8Array ? token : new Uint8Array());
    if (op === "endcodespacerange") for (let at = 0; at + 1 < args.length; at += 2) spaces.push({ from: valueOf(bytes(args[at])), to: valueOf(bytes(args[at + 1])), size: bytes(args[at]).length });
    if (op === "endcidrange") for (let at = 0; at + 2 < args.length; at += 3) ranges.push({ from: valueOf(bytes(args[at])), to: valueOf(bytes(args[at + 1])), size: bytes(args[at]).length, id: Number(args[at + 2]) });
    if (op === "endcidchar") for (let at = 0; at + 1 < args.length; at += 2) ranges.push({ from: valueOf(bytes(args[at])), to: valueOf(bytes(args[at])), size: bytes(args[at]).length, id: Number(args[at + 1]) });
  }
  if (!spaces.length) return undefined;
  const longest = Math.max(...spaces.map(({ size }) => size));
  return {
    down,
    read: (text) => {
      const found: { code: Uint8Array; id: number }[] = [];
      for (let at = 0; at < text.length; ) {
        let size = 1;
        while (size < longest && !spaces.some((one) => one.size === size && valueOf(text.subarray(at, at + size)) >= one.from && valueOf(text.subarray(at, at + size)) <= one.to)) size += 1;
        const code = text.subarray(at, at + size);
        const value = valueOf(code);
        const range = ranges.find((one) => one.size === code.length && value >= one.from && value <= one.to);
        found.push({ code, id: range ? range.id + value - range.from : 0 });
        at += size;
      }
      return found;
    },
  };
}

function widthsOfMany(font: PDFDict): Map<number, number> {
  const widths = new Map<number, number>();
  const list = itemsOf(listAt(font, "W"));
  for (let at = 0; at < list.length; ) {
    const first = list[at];
    const next = list[at + 1];
    if (!(first instanceof PDFNumber)) break;
    if (next instanceof PDFArray) {
      numbersOf(next).forEach((width, index) => widths.set(first.asNumber() + index, width));
      at += 2;
    } else {
      const width = list[at + 2];
      if (!(next instanceof PDFNumber) || !(width instanceof PDFNumber)) break;
      for (let id = first.asNumber(); id <= Math.min(next.asNumber(), first.asNumber() + 70000); id += 1) widths.set(id, width.asNumber());
      at += 3;
    }
  }
  return widths;
}

/** Undefined when the file does not say enough to know where the letters are. */
export function faceOf(font: PDFDict | undefined): Face | undefined {
  if (!font) return undefined;
  const kind = nameAt(font, "Subtype");
  // A letter counts as inside when a part of its body is. Tails and accents alone are not enough.
  const body = { low: -0.1, high: 0.78 };
  if (kind === "Type0") {
    const own = itemsOf(listAt(font, "DescendantFonts"))[0];
    const codes = codesOf(font);
    if (!(own instanceof PDFDict) || !codes || (codes.down && own.has(PDFName.of("W2")))) return undefined;
    const widths = widthsOfMany(own);
    const usual = numberAt(own, "DW") ?? 1000;
    const step = codes.down ? (numbersOf(listAt(own, "DW2"))[1] ?? -1000) : undefined;
    return { ...body, down: codes.down, glyphs: (text) => codes.read(text).map(({ code, id }) => ({ code, width: (step ?? widths.get(id) ?? usual) / 1000, space: code.length === 1 && code[0] === 32 })) };
  }
  const widths = numbersOf(listAt(font, "Widths"));
  const first = numberAt(font, "FirstChar") ?? 0;
  let unit = 0.001;
  if (kind === "Type3") {
    const matrix = numbersOf(listAt(font, "FontMatrix"));
    const box = numbersOf(listAt(font, "FontBBox"));
    unit = matrix[0] || unit;
    const [low, high] = [Math.min(box[1], box[3]) * (matrix[3] || unit), Math.max(box[1], box[3]) * (matrix[3] || unit)];
    if (high - low > 0.05 && high - low < 4) Object.assign(body, { low, high });
    if (!widths.length) return undefined;
  }
  const missing = numberAt(dictAt(font, "FontDescriptor"), "MissingWidth");
  const known = widths.length ? undefined : builtIn(font);
  if (!widths.length && !known) return undefined;
  const widthOf = (code: number): number | undefined => {
    if (known) return known(code);
    const width = widths[code - first];
    return Number.isFinite(width) ? width : (missing ?? 0);
  };
  return {
    ...body,
    down: false,
    glyphs: (text) =>
      Array.from(text, (value, index) => {
        const width = widthOf(value);
        if (width === undefined) throw new Error("This letter is not known.");
        return { code: text.subarray(index, index + 1), width: width * unit, space: value === 32 };
      }),
  };
}
