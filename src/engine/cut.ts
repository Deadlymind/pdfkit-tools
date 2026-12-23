// Cuts a drawing along a frame: what lies outside is taken out of the instructions, not only out of sight. Letters
// go one by one, shapes when no part of them reaches in, and pictures lose the pixels outside. A shape that crosses
// the edge stays whole. What cannot be judged is reported, so that the page can be handled in another way.
import { PDFArray, PDFBool, type PDFContext, PDFDict, PDFHexString, PDFName, PDFNull, PDFNumber, type PDFObject, PDFRawStream, PDFRef, PDFStream } from "pdf-lib";
import { hexOf, isName, nameText, numbersIn, Pen, short, type Step, steps, type Token } from "./drawing";
import { cutRows, fax, unfax } from "./fax";
import { after, type Box, inverse, type Matrix, moved, type Window } from "./frame";
import { type Face, faceOf } from "./glyphs";
import { cutJpeg, headOf } from "./jpeg";
import { borrowers, neededFrom } from "./lists";
import { dictAt, itemsOf, key, listAt, nameAt, numberAt, numbersOf, packedIn, streamAt, unpacked } from "./low";
import { filtered, pack, plain } from "./png";

type Point = { x: number; y: number };
type Quad = [Point, Point, Point, Point];
/** A part of a picture, in shares of its width and height. */
type Share = { left: number; right: number; high: number; low: number };
/** A box as left, low, right and high. */
type Edge = readonly [number, number, number, number];

const same: Matrix = [1, 0, 0, 1, 0, 0];
const quad = (matrix: Matrix, left: number, low: number, right: number, high: number): Quad => [moved(matrix, left, low), moved(matrix, right, low), moved(matrix, right, high), moved(matrix, left, high)];

/** Whether two boxes share an area. The first may be turned, the second is the frame. */
function touches(one: readonly Point[], { x, y, width, height }: Box, slack = 0.01): boolean {
  let [left, right, low, high] = [Infinity, -Infinity, Infinity, -Infinity];
  for (const point of one) [left, right, low, high] = [Math.min(left, point.x), Math.max(right, point.x), Math.min(low, point.y), Math.max(high, point.y)];
  if (!(right > x + slack && left < x + width - slack && high > y + slack && low < y + height - slack)) return false;
  // Most letters lie inside with all of their corners. Only near the edge it matters how they are turned.
  if (left >= x && right <= x + width && low >= y && high <= y + height) return true;
  const frame = [{ x, y }, { x: x + width, y }, { x: x + width, y: y + height }, { x, y: y + height }];
  const axes = [{ x: one[0].y - one[1].y, y: one[1].x - one[0].x }, { x: one[1].y - one[2].y, y: one[2].x - one[1].x }];
  return axes.every((axis) => {
    const length = Math.hypot(axis.x, axis.y);
    if (!length) return true;
    const spread = (points: readonly Point[]) => {
      const along = points.map((point) => (point.x * axis.x + point.y * axis.y) / length);
      return [Math.min(...along), Math.max(...along)];
    };
    const [a, b] = [spread(one), spread(frame)];
    return a[1] > b[0] + slack && b[1] > a[0] + slack;
  });
}
const within = (points: readonly Point[], { x, y, width, height }: Box) => points.every((point) => point.x >= x - 0.01 && point.x <= x + width + 0.01 && point.y >= y - 0.01 && point.y <= y + height + 0.01);
const everywhere: Box = { x: -1e12, y: -1e12, width: 2e12, height: 2e12 };
const matrixIn = (dict: PDFDict): Matrix => {
  const own = numbersOf(listAt(dict, "Matrix"));
  return own.length === 6 && own.every(Number.isFinite) ? (own as unknown as Matrix) : same;
};
/** The edge of a drawing. What it draws behind it is never seen. */
const edgeIn = (dict: PDFDict): Edge | undefined => {
  const [a, b, c, d] = numbersOf(listAt(dict, "BBox"));
  return Number.isFinite(a + b + c + d) ? [Math.min(a, c), Math.min(b, d), Math.max(a, c), Math.max(b, d)] : undefined;
};
const divisor = (a: number, b: number): number => (b ? divisor(b, a % b) : a);
/** The smallest step that is a whole number of each of these steps. All are shares of a picture, as [part, of]. */
const step = (shares: readonly [number, number][]): number => {
  const [part, whole] = shares.reduce(([a, b], [c, d]) => {
    const [one, two] = [a * d, c * b];
    return [(one / divisor(one, two)) * two, b * d];
  });
  return part / whole;
};

/** Gives the pixels that nobody asked for the colour of the nearest one that stays. */
function fillSpare(pixels: Uint8Array, line: number, dot: number, { width, height, spare }: Window): void {
  const [first, last, end] = [spare.left, width - spare.right - 1, height - spare.bottom];
  if (spare.left || spare.right)
    for (let row = spare.top; row < end; row += 1) {
      const start = row * line * 8;
      const repeat = (from: number, to: number) => {
        for (let bit = 0; bit < dot; bit += 1) {
          const [a, b] = [start + from * dot + bit, start + to * dot + bit];
          if ((pixels[a >> 3] << (a & 7)) & 128) pixels[b >> 3] |= 128 >> (b & 7);
          else pixels[b >> 3] &= ~(128 >> (b & 7));
        }
      };
      for (let x = 0; x < first; x += 1) repeat(first, x);
      for (let x = last + 1; x < width; x += 1) repeat(last, x);
    }
  for (let row = 0; row < spare.top; row += 1) pixels.copyWithin(row * line, spare.top * line, (spare.top + 1) * line);
  for (let row = end; row < height; row += 1) pixels.copyWithin(row * line, (end - 1) * line, end * line);
}

/** Pictures inside the instructions have shorter names for everything. */
const longEntries: Record<string, string | undefined> = { BPC: "BitsPerComponent", CS: "ColorSpace", D: "Decode", DP: "DecodeParms", F: "Filter", H: "Height", I: "Interpolate", IM: "ImageMask", W: "Width" };
const longNames: Record<string, string | undefined> = {
  ...{ G: "DeviceGray", RGB: "DeviceRGB", CMYK: "DeviceCMYK", I: "Indexed" },
  ...{ AHx: "ASCIIHexDecode", A85: "ASCII85Decode", LZW: "LZWDecode", Fl: "FlateDecode", RL: "RunLengthDecode", CCF: "CCITTFaxDecode", DCT: "DCTDecode" },
};

type State = { ctm: Matrix; font?: PDFDict; size: number; letter: number; word: number; wide: number; leading: number; rise: number; line: number };
type Lists = Map<string, PDFDict>;
const kinds = ["Font", "XObject", "ExtGState", "ColorSpace", "Pattern", "Shading", "Properties"];

/** What was found out on one page is worth something on the next: a letterhead is measured and cut once, not on every page. */
export type Known = {
  faces: Map<PDFDict, Face | undefined>;
  /** Cut pictures and drawings, by what they were and how they were cut. Undefined when they stay as they are. */
  photos: Map<string, PDFRef | undefined>;
  drawings: Map<string, PDFRef | undefined>;
  /** Drawings that are being cut right now. */
  open: Set<PDFStream>;
  /** Where a drawing has something, in its own points. */
  reaches: Map<PDFStream, Edge | undefined>;
};
export const nothingKnown = (): Known => ({ faces: new Map(), photos: new Map(), drawings: new Map(), open: new Set(), reaches: new Map() });

export class Cutter {
  /** What could not be cut, in words for the log. Not empty: the page needs another treatment. */
  readonly unsure = new Set<string>();
  private doubts = 0;
  constructor(
    private readonly context: PDFContext,
    private readonly frame: Box,
    private readonly known: Known = nothingKnown(),
    /** Somebody who only wants to know where something is drawn. */
    private readonly note?: (points: readonly Point[]) => void,
  ) {}

  private doubt(what: string): void {
    this.unsure.add(what);
    this.doubts += 1;
  }

  private face(font: PDFDict | undefined): Face | undefined {
    if (!font) return undefined;
    const { faces } = this.known;
    if (!faces.has(font)) faces.set(font, faceOf(font));
    return faces.get(font);
  }

  /** Where a drawing has something, in its own points, whether its edge hides it or not. Undefined when nobody can tell. */
  private async reachOf(stream: PDFStream, resources: PDFDict | undefined, depth: number): Promise<Edge | undefined> {
    const { reaches } = this.known;
    if (reaches.has(stream)) return reaches.get(stream);
    // A drawing that draws itself finds this and stops.
    reaches.set(stream, undefined);
    const own = dictAt(stream.dict, "Resources");
    const drawing = depth < 15 ? unpacked(stream) : undefined;
    let [left, low, right, high] = [Infinity, Infinity, -Infinity, -Infinity];
    const scout = new Cutter(this.context, everywhere, this.known, (points) => {
      for (const { x, y } of points) [left, low, right, high] = [Math.min(left, x), Math.min(low, y), Math.max(right, x), Math.max(high, y)];
    });
    if (drawing) await scout.cut(drawing, own ?? resources, same, depth + 1);
    const reach: Edge | undefined = !drawing || scout.unsure.size || Number.isNaN(left + low + right + high) ? undefined : left > right ? [0, 0, 0, 0] : [left, low, right, high];
    // Without a list of its own, the typefaces are those of the page.
    if (own) reaches.set(stream, reach);
    else reaches.delete(stream);
    return reach;
  }

  /** The drawing without what lies outside, and the list of what it still needs. `whole`: nothing had to be taken away. */
  async cut(bytes: Uint8Array, resources: PDFDict | undefined, start: Matrix = same, depth = 0): Promise<{ bytes: Uint8Array; resources: PDFDict; whole: boolean }> {
    const { context, frame, note } = this;
    let whole = true;
    /** Whether something of it is inside the frame. */
    const seen = (points: readonly Point[], slack?: number): boolean => {
      note?.(points);
      return touches(points, frame, slack);
    };
    const pen = new Pen(bytes);
    const used: Lists = new Map();
    const lists = new Map(kinds.map((kind) => [kind, resources?.lookup(key(kind))]));
    const find = (kind: string, name: string): PDFObject | undefined => {
      const list = lists.get(kind);
      return list instanceof PDFDict ? list.get(PDFName.of(name)) : undefined;
    };
    const keep = (kind: string, name: string, value = find(kind, name)): void => {
      if (!value) return;
      const list = used.get(kind) ?? PDFDict.withContext(context);
      list.set(PDFName.of(name), value);
      used.set(kind, list);
    };
    let fresh = 0;
    const add = (kind: string, value: PDFObject): string => {
      let name: string;
      do name = `Cut${(fresh += 1)}`;
      while (find(kind, name));
      keep(kind, name, value);
      return name;
    };
    /** A drawing without a list of its own takes its things from this one. */
    const lent = new Set<PDFObject>();
    const lend = (one: PDFObject): void => {
      if (lent.has(one)) return;
      lent.add(one);
      const drawings = borrowers(one).flatMap((stream) => unpacked(stream) ?? []);
      const needed = resources && drawings.length ? neededFrom(resources, drawings) : undefined;
      if (needed) for (const [kind, entries] of needed.kinds) for (const [name, value] of entries.entries()) keep(kind.decodeText(), name.decodeText(), value);
    };
    for (const name of ["DefaultGray", "DefaultRGB", "DefaultCMYK"]) keep("ColorSpace", name);

    let state: State = { ctm: start, size: 0, letter: 0, word: 0, wide: 1, leading: 0, rise: 0, line: 1 };
    const stack: State[] = [];
    let [text, row]: [Matrix, Matrix] = [same, same];
    // After letters of unknown width nobody knows where the next ones stand, until they are given a place.
    let adrift = false;
    const newLine = (x: number, y: number) => {
      row = after([1, 0, 0, 1, x, y], row);
      text = row;
      adrift = false;
    };

    // The path that is being drawn: its parts, each with the space it takes.
    type Part = { steps: Step[]; points: Point[] };
    let path: Part[] = [];
    let clips: Step[] = [];
    let point: Point = { x: 0, y: 0 };
    const draw = (step: Step, points: [number, number][], opens = false) => {
      const there = points.map(([x, y]) => moved(state.ctm, x, y));
      if (opens || !path.length) path.push({ steps: [], points: opens ? [] : [moved(state.ctm, point.x, point.y)] });
      const part = path[path.length - 1];
      part.steps.push(step);
      part.points.push(...there);
      const last = points.at(-1);
      if (last) point = { x: last[0], y: last[1] };
    };
    const spread = () => (state.line / 2) * Math.max(Math.hypot(state.ctm[0], state.ctm[1]), Math.hypot(state.ctm[2], state.ctm[3])) + 0.1;
    const boxOf = (points: readonly Point[], more: number): Point[] => {
      const [xs, ys] = [points.map(({ x }) => x), points.map(({ y }) => y)];
      const [left, right] = [xs.reduce((a, b) => Math.min(a, b)) - more, xs.reduce((a, b) => Math.max(a, b)) + more];
      const [low, high] = [ys.reduce((a, b) => Math.min(a, b)) - more, ys.reduce((a, b) => Math.max(a, b)) + more];
      return [{ x: left, y: low }, { x: right, y: low }, { x: right, y: high }, { x: left, y: high }];
    };

    const show = (step: Step) => {
      const { op, args } = step;
      const list: Token[] = op === "TJ" ? (Array.isArray(args[0]) ? args[0] : []) : [args[op === '"' ? 2 : 0]];
      if (op === '"') [state.word, state.letter] = [Number(args[0]) || 0, Number(args[1]) || 0];
      if (op !== "Tj" && op !== "TJ") newLine(0, -state.leading);
      const face = this.face(state.font);
      const { size, letter, word, wide, rise } = state;
      if (!face) {
        // Nobody knows how far this text goes, but no letter is wider than this. When it lies inside anyway, all is well.
        const letters = list.reduce((sum: number, one) => sum + (one instanceof Uint8Array ? one.length * (size * 1.3 + Math.abs(letter) + Math.abs(word)) : typeof one === "number" ? (Math.abs(one) / 1000) * size : 0), 0);
        const most = quad(after(text, state.ctm), 0, rise - 0.3 * size, letters * wide, rise + size);
        note?.(most);
        if (adrift || !within(most, frame)) this.doubt("typeface");
        adrift = true;
        return pen.copy(step);
      }
      if (adrift) this.doubt("typeface");
      const out: string[] = [];
      let kept: number[] = [];
      let gap = 0;
      let lost = false;
      const close = () => {
        if (kept.length) out.push(hexOf(kept));
        kept = [];
      };
      const jump = () => {
        if (!gap) return;
        close();
        out.push(short(gap));
        gap = 0;
      };
      for (const one of list) {
        if (typeof one === "number") {
          gap += one;
          const move = (-one / 1000) * size;
          text = after(face.down ? [1, 0, 0, 1, 0, move] : [1, 0, 0, 1, move * wide, 0], text);
          continue;
        }
        if (!(one instanceof Uint8Array)) continue;
        for (const glyph of face.glyphs(one)) {
          const matrix = after(after([size * wide, 0, 0, size, 0, rise], text), state.ctm);
          const shape = face.down ? quad(matrix, -0.45, -0.95, 0.45, -0.05) : quad(matrix, Math.min(glyph.width * 0.04, 0.02), face.low, Math.max(glyph.width * 0.96, 0.02), face.high);
          const more = letter + (glyph.space ? word : 0);
          if (seen(shape)) {
            jump();
            for (const byte of glyph.code) kept.push(byte);
          } else {
            lost = true;
            if (size) gap -= glyph.width * 1000 + (more * 1000) / size;
            else if (more) this.doubt("letters without a size");
          }
          const move = glyph.width * size + more;
          text = after(face.down ? [1, 0, 0, 1, 0, move] : [1, 0, 0, 1, move * wide, 0], text);
        }
      }
      if (!lost) return pen.copy(step);
      whole = false;
      if (gap) {
        close();
        out.push(short(gap));
      }
      close();
      if (op === '"') pen.write(`${short(state.word)} Tw ${short(state.letter)} Tc`);
      if (op !== "Tj" && op !== "TJ") pen.write("T*");
      // Some readers add the letter spacing to a move at the beginning, so it is switched off for that.
      if (letter && out[0] && !out[0].startsWith("<")) pen.write(`0 Tc [${out.shift() ?? 0}] TJ ${short(letter)} Tc`);
      if (out.length) pen.write(`[${out.join(" ")}] TJ`);
      return undefined;
    };

    const image = async (stream: PDFStream | undefined, copy: () => void) => {
      const shape = quad(state.ctm, 0, 0, 1, 1);
      if (!seen(shape)) {
        whole = false;
        return;
      }
      if (within(shape, frame)) return copy();
      // The frame, seen from the picture: 0, 0 is its upper left corner.
      const back = inverse(state.ctm);
      const corners = [[frame.x, frame.y], [frame.x + frame.width, frame.y], [frame.x + frame.width, frame.y + frame.height], [frame.x, frame.y + frame.height]].map(([x, y]) => moved(back, x, y));
      if (!corners.every(({ x, y }) => Number.isFinite(x) && Number.isFinite(y))) return copy();
      const share = (value: number) => Math.min(1, Math.max(0, value));
      const [left, right] = [share(Math.min(...corners.map(({ x }) => x))), share(Math.max(...corners.map(({ x }) => x)))];
      const [high, low] = [share(1 - Math.max(...corners.map(({ y }) => y))), share(1 - Math.min(...corners.map(({ y }) => y)))];
      const found = stream && (await this.window(stream, { left, right, high, low }));
      if (!found) {
        this.doubt(`picture ${nameAt(stream?.dict, "Filter") ?? ""}`.trim());
        return copy();
      }
      const { ref, part } = found;
      const own = add("XObject", ref);
      whole = false;
      pen.write(`q ${[part.right - part.left, 0, 0, part.low - part.high, part.left, 1 - part.low].map((one) => String(Math.round(one * 1e8) / 1e8)).join(" ")} cm ${nameText(own)} Do Q`);
      return undefined;
    };

    /** A drawing inside this one without what lies outside the frame. Undefined when it can stay as it is. */
    const trimmed = async (stream: PDFStream): Promise<PDFRef | undefined> => {
      const inner = after(matrixIn(stream.dict), state.ctm);
      const edge = edgeIn(stream.dict);
      const own = dictAt(stream.dict, "Resources");
      if (note || (edge && within(quad(inner, ...edge), frame))) {
        // It may also draw behind its own edge, where nobody sees it. When nobody can tell, the edge has to do.
        const reach = (await this.reachOf(stream, own ?? resources, depth)) ?? edge;
        if (reach) note?.(quad(inner, ...reach));
        else this.doubt("drawing");
        if (note || !reach || within(quad(inner, ...reach), frame)) return undefined;
      }
      const { drawings, open } = this.known;
      const id = own && [context.getObjectRef(stream), ...inner.map(short), ...Object.values(frame)].join(" ");
      if (id && drawings.has(id)) return drawings.get(id);
      // One that draws itself would never end.
      const drawing = depth < 15 && !open.has(stream) ? unpacked(stream) : undefined;
      if (!drawing) {
        this.doubt("drawing");
        return undefined;
      }
      const before = this.doubts;
      open.add(stream);
      const made = await this.cut(drawing, own ?? resources, inner, depth + 1);
      open.delete(stream);
      let ref: PDFRef | undefined;
      if (!made.whole) {
        const dict = PDFDict.withContext(context);
        for (const [entry, value] of stream.dict.entries()) if (!["Filter", "DecodeParms", "Length", "Resources", "PieceInfo", "Metadata", "LastModified", "StructParent", "StructParents", "Name", "OPI"].includes(entry.decodeText())) dict.set(entry, value);
        dict.set(key("Resources"), made.resources);
        dict.set(key("Filter"), key("FlateDecode"));
        ref = context.register(PDFRawStream.of(dict, await pack(new Uint8Array(made.bytes))));
      }
      if (id && this.doubts === before) drawings.set(id, ref);
      return ref;
    };

    const nested = async (step: Step, name: string, stream: PDFStream) => {
      const edge = edgeIn(stream.dict);
      if (edge && !touches(quad(after(matrixIn(stream.dict), state.ctm), ...edge), frame)) {
        whole = false;
        return;
      }
      const ref = await trimmed(stream);
      if (ref) {
        whole = false;
        pen.write(`${nameText(add("XObject", ref))} Do`);
      } else {
        keep("XObject", name);
        lend(stream);
        pen.copy(step);
      }
    };

    for (const step of steps(bytes)) {
      const { op, args } = step;
      const number = numbersIn(args);
      const named = args.findLast((one) => isName(one)) as { name: string } | undefined;
      switch (op) {
        case "q":
          stack.push({ ...state });
          pen.copy(step);
          break;
        case "Q":
          state = stack.pop() ?? state;
          pen.copy(step);
          break;
        case "cm":
          if (number.length === 6) state.ctm = after(number as unknown as Matrix, state.ctm);
          pen.copy(step);
          break;
        case "w":
          state.line = number[0] ?? state.line;
          pen.copy(step);
          break;
        case "gs": {
          const look = named && resources ? this.lookup(find("ExtGState", named.name)) : undefined;
          if (look instanceof PDFDict) {
            state.line = numberAt(look, "LW") ?? state.line;
            const font = itemsOf(listAt(look, "Font"));
            if (font[0] instanceof PDFDict) [state.font, state.size] = [font[0], font[1] instanceof PDFNumber ? font[1].asNumber() : state.size];
            // A mask is a drawing, too: it says where the next ones can be seen.
            const mask = dictAt(look, "SMask");
            const drawing = streamAt(mask, "G");
            const ref = drawing && (await trimmed(drawing));
            if (mask && ref) {
              const [own, veil] = [look, mask].map((dict) => PDFDict.fromMapWithContext(new Map(dict.entries()), context));
              veil.set(key("G"), ref);
              own.set(key("SMask"), veil);
              whole = false;
              pen.write(`${nameText(add("ExtGState", own))} gs`);
              break;
            }
            lend(look);
          }
          if (named) keep("ExtGState", named.name);
          pen.copy(step);
          break;
        }

        case "BT":
          [text, row] = [same, same];
          pen.copy(step);
          break;
        case "Tf": {
          const font = named ? this.lookup(find("Font", named.name)) : undefined;
          state.font = font instanceof PDFDict ? font : undefined;
          state.size = number[0] ?? 0;
          if (named) keep("Font", named.name);
          if (state.font) lend(state.font);
          pen.copy(step);
          break;
        }
        case "Tc":
        case "Tw":
        case "TL":
        case "Ts":
        case "Tz":
          state = { ...state, [{ Tc: "letter", Tw: "word", TL: "leading", Ts: "rise", Tz: "wide" }[op]]: op === "Tz" ? (number[0] ?? 100) / 100 : (number[0] ?? 0) };
          pen.copy(step);
          break;
        case "Td":
        case "TD":
          if (op === "TD") state.leading = -(number[1] ?? 0);
          newLine(number[0] ?? 0, number[1] ?? 0);
          pen.copy(step);
          break;
        case "Tm":
          if (number.length === 6) row = number as unknown as Matrix;
          text = row;
          adrift = false;
          pen.copy(step);
          break;
        case "T*":
          newLine(0, -state.leading);
          pen.copy(step);
          break;
        case "Tj":
        case "TJ":
        case "'":
        case '"':
          try {
            show(step);
          } catch {
            this.doubt("letters");
            pen.copy(step);
          }
          break;

        case "m":
          draw(step, [[number[0], number[1]]], true);
          break;
        case "l":
          draw(step, [[number[0], number[1]]]);
          break;
        case "c":
          draw(step, [[number[0], number[1]], [number[2], number[3]], [number[4], number[5]]]);
          break;
        case "v":
        case "y":
          draw(step, [[number[0], number[1]], [number[2], number[3]]]);
          break;
        case "re": {
          const [x, y, width, height] = number;
          draw(step, [[x + width, y], [x + width, y + height], [x, y + height], [x, y]], true);
          break;
        }
        case "h":
          if (path.length) path[path.length - 1].steps.push(step);
          break;
        case "W":
        case "W*":
          clips.push(step);
          break;
        case "S":
        case "s":
        case "f":
        case "F":
        case "f*":
        case "B":
        case "B*":
        case "b":
        case "b*":
        case "n": {
          const more = /^[SsBb]/.test(op) ? spread() : 0.05;
          // A shape that others are clipped to has to stay as it is.
          const left = clips.length ? path : op === "n" ? [] : path.filter(({ points }) => points.some(({ x, y }) => !Number.isFinite(x + y)) || seen(boxOf(points, more), 0));
          if (op !== "n" && left.length < path.length) whole = false;
          if (left.length) {
            for (const part of left) for (const one of part.steps) pen.copy(one);
            for (const one of clips) pen.copy(one);
            pen.copy(step);
          }
          path = [];
          clips = [];
          break;
        }

        case "Do": {
          const stream = named ? this.lookup(find("XObject", named.name)) : undefined;
          if (!named || !(stream instanceof PDFStream)) break;
          const kind = nameAt(stream.dict, "Subtype");
          const layer = stream.dict.has(key("OC"));
          if (kind === "Image")
            await image(stream, () => {
              keep("XObject", named.name);
              pen.copy(step);
            });
          else if (kind === "Form") await nested(step, named.name, stream);
          else if (!layer) keep("XObject", named.name);
          break;
        }
        case "BI": {
          const picture = this.lifted(step, resources);
          await image(picture.stream, () => {
            if (picture.space) keep("ColorSpace", picture.space);
            pen.copy(step);
          });
          break;
        }
        case "sh":
          if (named) keep("Shading", named.name);
          pen.copy(step);
          break;
        case "cs":
        case "CS":
          if (named) keep("ColorSpace", named.name);
          pen.copy(step);
          break;
        case "scn":
        case "SCN":
          if (named) {
            const pattern = this.lookup(find("Pattern", named.name));
            // A cell as large as the page is no pattern but a way to draw the page.
            if (pattern instanceof PDFStream) {
              const own = numbersOf(listAt(pattern.dict, "Matrix"));
              const box = numbersOf(listAt(pattern.dict, "BBox"));
              const cell = quad(own.length === 6 ? after(own as unknown as Matrix, start) : start, box[0], box[1], box[2], box[3]);
              const list = dictAt(pattern.dict, "Resources") ?? resources;
              const drawing = Math.hypot(cell[0].x - cell[2].x, cell[0].y - cell[2].y) > Math.min(frame.width, frame.height) / 2 ? unpacked(pattern) : undefined;
              const needed = list && drawing && neededFrom(list, [drawing]);
              if (needed && ["XObject", "Font"].some((kind) => needed.kinds.get(key(kind))?.keys().length)) this.doubt("pattern");
              lend(pattern);
            }
            keep("Pattern", named.name);
          }
          pen.copy(step);
          break;

        // Notes on what a part of the drawing means can repeat its words. Only layers are needed.
        case "BDC": {
          const [tag, value] = args;
          if (isName(tag) && tag.name === "OC" && isName(value)) {
            keep("Properties", value.name);
            pen.copy(step);
          } else pen.write(`${isName(tag) ? nameText(tag.name) : "/Span"} BMC`);
          break;
        }
        case "DP":
        case "MP":
          break;
        default:
          pen.copy(step);
      }
    }
    const list = PDFDict.withContext(context);
    for (const [kind, entries] of used) list.set(key(kind), entries);
    return { bytes: pen.finish(), resources: list, whole };
  }

  /** A picture that stands inside the instructions, as an object like all the others. `space` is the name of its colours in the list of the page. */
  private lifted({ args, data }: Step, resources: PDFDict | undefined): { stream?: PDFStream; space?: string } {
    const dict = this.context.obj({ Type: "XObject", Subtype: "Image" });
    let space: string | undefined;
    for (let at = 0; at + 1 < args.length; at += 2) {
      const [entry, value] = [args[at], args[at + 1]];
      if (!isName(entry)) return {};
      const name = longEntries[entry.name] ?? entry.name;
      const known = name === "ColorSpace" && isName(value) ? dictAt(resources, "ColorSpace")?.lookup(key(value.name)) : undefined;
      if (known && isName(value)) space = value.name;
      dict.set(key(name), known ?? this.objectOf(value));
    }
    return { stream: data && PDFRawStream.of(dict, data), space };
  }

  private objectOf(token: Token): PDFObject {
    if (isName(token)) return key(longNames[token.name] ?? token.name);
    if (typeof token === "number") return PDFNumber.of(token);
    if (typeof token === "string") return token === "true" || token === "false" ? (token === "true" ? PDFBool.True : PDFBool.False) : PDFNull;
    if (token instanceof Uint8Array) return PDFHexString.of(hexOf(token).slice(1, -1));
    if (Array.isArray(token)) {
      const list = PDFArray.withContext(this.context);
      for (const one of token) list.push(this.objectOf(one));
      return list;
    }
    const dict = PDFDict.withContext(this.context);
    for (const [name, value] of token) dict.set(key(name), this.objectOf(value));
    return dict;
  }

  private lookup(one: PDFObject | undefined): PDFObject | undefined {
    return one instanceof PDFRef ? this.context.lookup(one) : one;
  }

  /** A picture without the rows and columns outside, and which part of the old one it is. */
  private async window(stream: PDFStream, wanted: Share): Promise<{ ref: PDFRef; part: Share } | undefined> {
    const { dict } = stream;
    const veils = ["SMask", "Mask"].flatMap((name) => {
      const veil = streamAt(dict, name);
      return veil ? [{ name, veil }] : [];
    });
    // Picture and mask may have different sizes. Both are cut at a line that falls between two pixels in either, and
    // where each of them can begin: a JPEG with a group of blocks, rows of small pixels with a whole byte.
    const all = [stream, ...veils.map(({ veil }) => veil)].map((one) => {
      const packed = packedIn(one);
      const head = packed?.way === "DCTDecode" ? headOf(packed.bytes) : undefined;
      const dot = one.dict.lookup(key("ImageMask"))?.toString() === "true" ? 1 : (numberAt(one.dict, "BitsPerComponent") ?? 8) * (this.coloursOf(one.dict.lookup(key("ColorSpace"))) ?? 1);
      const bytes = dot < 8 && packed?.way !== "CCITTFaxDecode" ? 8 / divisor(8, dot) : 1;
      return { width: numberAt(one.dict, "Width") ?? 0, height: numberAt(one.dict, "Height") ?? 0, across: head?.across ?? bytes, down: head?.down ?? 1 };
    });
    if (all.some(({ width, height }) => !width || !height)) return undefined;
    const before = (share: number, each: number) => Math.floor(share / each + 1e-6) * each;
    const behind = (share: number, each: number) => Math.min(1, Math.ceil(share / each - 1e-6) * each);
    const part = {
      left: before(wanted.left, step(all.map(({ width, across }) => [across, width]))),
      right: behind(wanted.right, step(all.map(({ width }) => [1, width]))),
      high: before(wanted.high, step(all.map(({ height, down }) => [down, height]))),
      low: behind(wanted.low, step(all.map(({ height }) => [1, height]))),
    };
    const id = `${this.context.getObjectRef(stream)?.toString() ?? Math.random()} ${[part, wanted].flatMap((one) => Object.values(one)).join(" ")}`;
    const { photos } = this.known;
    if (!photos.has(id)) {
      const made = await this.cutPixels(stream, part, wanted);
      let ok = Boolean(made);
      for (const { name, veil } of veils) {
        const mask = made ? await this.cutPixels(veil, part, wanted) : undefined;
        if (made && mask) made.dict.set(key(name), this.context.register(mask));
        else ok = false;
      }
      photos.set(id, made && ok ? this.context.register(made) : undefined);
    }
    const ref = photos.get(id);
    return ref ? { ref, part } : undefined;
  }

  private async cutPixels(stream: PDFStream, part: Share, wanted: Share): Promise<PDFRawStream | undefined> {
    const { dict } = stream;
    const [width, height] = [numberAt(dict, "Width") ?? 0, numberAt(dict, "Height") ?? 0];
    const [left, right, top, bottom] = [part.left * width, part.right * width, part.high * height, part.low * height].map(Math.round);
    const extra = (points: number) => Math.max(0, Math.floor(points + 1e-6));
    const window: Window = {
      left,
      top,
      width: right - left,
      height: bottom - top,
      spare: { left: extra(wanted.left * width - left), right: extra(right - wanted.right * width), top: extra(wanted.high * height - top), bottom: extra(bottom - wanted.low * height) },
    };
    if (window.width < 1 || window.height < 1) return undefined;
    const made = PDFDict.withContext(this.context);
    for (const [entry, value] of dict.entries()) if (!["Filter", "DecodeParms", "Length", "Metadata", "PieceInfo", "Alternates", "OPI", "SMask", "Name", "StructParent"].includes(entry.decodeText()) && !(entry.decodeText() === "Mask" && !(this.lookup(value) instanceof PDFArray))) made.set(entry, value);
    made.set(key("Width"), PDFNumber.of(window.width));
    made.set(key("Height"), PDFNumber.of(window.height));

    // Photos and faxes stay what they are, so they keep their quality and stay small.
    const { way, bytes, look } = packedIn(stream) ?? {};
    if (way === "DCTDecode" && bytes) {
      const head = headOf(bytes);
      const photo = head?.width === width && head.height === height ? cutJpeg(bytes, window) : undefined;
      if (!photo) return undefined;
      made.set(key("Filter"), key("DCTDecode"));
      if (look) made.set(key("DecodeParms"), look);
      return PDFRawStream.of(made, photo);
    }
    if (way === "CCITTFaxDecode" && bytes) {
      const says = (name: string) => look?.lookup(key(name))?.toString() === "true";
      const lines = (numberAt(look, "Columns") ?? 1728) === width ? unfax(bytes, { columns: width, rows: height, k: numberAt(look, "K") ?? 0, aligned: says("EncodedByteAlign") }) : undefined;
      if (!lines) return undefined;
      made.set(key("Filter"), key("CCITTFaxDecode"));
      made.set(key("DecodeParms"), this.context.obj({ K: -1, Columns: window.width, Rows: window.height, BlackIs1: says("BlackIs1") }));
      return PDFRawStream.of(made, fax(cutRows(lines, window), window.width));
    }

    const masks = dict.lookup(key("ImageMask"))?.toString() === "true";
    const bits = masks ? 1 : (numberAt(dict, "BitsPerComponent") ?? 0);
    const colours = masks ? 1 : this.coloursOf(dict.lookup(key("ColorSpace")));
    const raw = unpacked(stream);
    if (!raw || !bits || !colours) return undefined;
    const dot = colours * bits;
    const line = Math.ceil((width * dot) / 8);
    const settings = dict.lookup(key("DecodeParms"));
    const last = settings instanceof PDFArray ? itemsOf(settings).findLast((one) => one instanceof PDFDict) : settings;
    const predictor = last instanceof PDFDict ? (numberAt(last, "Predictor") ?? 1) : 1;
    let pixels: Uint8Array = raw;
    if (predictor >= 10) {
      if (raw.length < (line + 1) * height) return undefined;
      pixels = plain(raw, line, height, Math.max(1, dot >> 3));
    } else if (predictor === 2) {
      if (bits !== 8) return undefined;
      pixels = raw.slice();
      for (let at = 0; at < pixels.length; at += 1) if (at % line >= colours) pixels[at] = (pixels[at] + pixels[at - colours]) & 255;
    }
    if (pixels.length < line * height || (window.left * dot) % 8) return undefined;
    const own = Math.ceil((window.width * dot) / 8);
    const cut = new Uint8Array(own * window.height);
    const from = (window.left * dot) / 8;
    for (let one = 0; one < window.height; one += 1) cut.set(pixels.subarray((window.top + one) * line + from, (window.top + one) * line + from + own), one * own);
    fillSpare(cut, own, dot, window);
    // Unused bits at the end of a row would still hold what stood there.
    const spare = own * 8 - window.width * dot;
    if (spare) for (let one = own - 1; one < cut.length; one += own) cut[one] &= 255 << spare;
    made.set(key("Filter"), key("FlateDecode"));
    if (bits !== 8) return PDFRawStream.of(made, await pack(cut));
    // Differences between neighbours pack better in photos, and worse in drawings and screenshots. A part of the picture says which it is.
    const rows = Math.min(window.height, Math.max(1, Math.floor(2 ** 21 / own)));
    const first = Math.floor((window.height - rows) / 2);
    const probe = cut.subarray(first * own, (first + rows) * own);
    const [flat, steep] = [await pack(probe), await pack(filtered(probe, own, rows))];
    const photo = steep.length < flat.length;
    if (photo) made.set(key("DecodeParms"), this.context.obj({ Predictor: 15, Colors: colours, BitsPerComponent: 8, Columns: window.width }));
    return PDFRawStream.of(made, rows === window.height ? (photo ? steep : flat) : await pack(photo ? filtered(cut, own, window.height) : cut));
  }

  private coloursOf(space: PDFObject | undefined): number | undefined {
    const name = space instanceof PDFName ? space.decodeText() : space instanceof PDFArray ? (space.lookup(0) as PDFName | undefined)?.decodeText?.() : undefined;
    if (!name) return undefined;
    const known = ({ DeviceGray: 1, G: 1, CalGray: 1, Indexed: 1, Separation: 1, DeviceRGB: 3, RGB: 3, CalRGB: 3, Lab: 3, DeviceCMYK: 4, CMYK: 4 } as Record<string, number>)[name];
    if (known) return known;
    const more = space instanceof PDFArray ? space.lookup(1) : undefined;
    if (name === "ICCBased" && more instanceof PDFStream) return numberAt(more.dict, "N");
    if (name === "DeviceN" && more instanceof PDFArray) return more.size();
    return undefined;
  }
}
