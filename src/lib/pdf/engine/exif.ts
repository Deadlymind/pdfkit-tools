// The notes a camera or scanner leaves in a picture: how it was held, and how fine it is.
import type { Matrix } from "./frame";

export type PictureNotes = {
  /** 1 to 8, as in EXIF. 1 is upright. */
  orientation: number;
  /** Dots per inch, when the file says so. */
  dpi?: number;
};

const text = (view: DataView, at: number, length: number) => String.fromCharCode(...new Uint8Array(view.buffer, view.byteOffset + at, length));

function readTiff(view: DataView, start: number): PictureNotes {
  const little = view.getUint16(start) === 0x4949;
  const list = start + view.getUint32(start + 4, little);
  const notes: PictureNotes = { orientation: 1 };
  let fine: number | undefined;
  let unit = 2;
  for (let index = 0, count = view.getUint16(list, little); index < count; index += 1) {
    const entry = list + 2 + index * 12;
    if (entry + 12 > view.byteLength) break;
    const tag = view.getUint16(entry, little);
    if (tag === 0x0112) {
      const value = view.getUint16(entry + 8, little);
      if (value >= 1 && value <= 8) notes.orientation = value;
    } else if (tag === 0x0128) unit = view.getUint16(entry + 8, little);
    else if (tag === 0x011a) {
      const at = start + view.getUint32(entry + 8, little);
      if (at + 8 <= view.byteLength) fine = view.getUint32(at, little) / view.getUint32(at + 4, little);
    }
  }
  if (fine) notes.dpi = unit === 3 ? fine * 2.54 : fine;
  return notes;
}

function readJpeg(view: DataView): PictureNotes {
  const notes: PictureNotes = { orientation: 1 };
  for (let at = 2; at + 4 <= view.byteLength; ) {
    const mark = view.getUint16(at);
    // The picture itself begins: nothing more is noted after it.
    if ((mark & 0xff00) !== 0xff00 || mark === 0xffda) break;
    const size = view.getUint16(at + 2);
    if (mark === 0xffe0 && size >= 14 && text(view, at + 4, 4) === "JFIF") {
      const unit = view.getUint8(at + 11);
      const across = view.getUint16(at + 12);
      if (unit === 1) notes.dpi = across;
      if (unit === 2) notes.dpi = across * 2.54;
    }
    if (mark === 0xffe1 && size >= 16 && text(view, at + 4, 4) === "Exif") {
      const found = readTiff(view, at + 10);
      notes.orientation = found.orientation;
      notes.dpi ??= found.dpi;
    }
    at += 2 + size;
  }
  return notes;
}

function readPng(view: DataView): PictureNotes {
  for (let at = 8; at + 12 <= view.byteLength; at += 12 + view.getUint32(at)) {
    const kind = text(view, at + 4, 4);
    if (kind === "pHYs" && view.getUint8(at + 16) === 1) return { orientation: 1, dpi: view.getUint32(at + 8) * 0.0254 };
    if (kind === "IDAT") break;
  }
  return { orientation: 1 };
}

export function notesInPicture(bytes: Uint8Array): PictureNotes {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  try {
    if (view.getUint16(0) === 0xffd8) return readJpeg(view);
    if (view.getUint32(0) === 0x89504e47) return readPng(view);
  } catch {
    // Cut short or damaged: as if nothing was noted.
  }
  return { orientation: 1 };
}

const starts = (bytes: Uint8Array, word: string) => [...word].every((letter, at) => bytes[at] === letter.charCodeAt(0));

/**
 * A photo without everything that is not the picture: the place and the time a camera wrote down, its small copy of the
 * photo, and what phones hang on behind the end, such as a film with sound. The picture itself is not touched. What its
 * colours mean goes apart, because a PDF wants that in another place.
 */
export function bare(jpeg: Uint8Array): { photo: Uint8Array<ArrayBuffer>; profile?: Uint8Array<ArrayBuffer> } {
  const parts: Uint8Array[] = [jpeg.subarray(0, 2)];
  const profile: Uint8Array[] = [];
  let at = 2;
  while (at + 4 <= jpeg.length) {
    const mark = jpeg[at + 1];
    // Not as it should be: better a photo with its notes than none.
    if (jpeg[at] !== 255) return { photo: new Uint8Array(jpeg) };
    if (mark === 0xd9) break;
    if (mark === 255 || mark === 1 || (mark >= 0xd0 && mark <= 0xd7)) {
      at += mark === 255 ? 1 : 2;
      continue;
    }
    let end = at + 2 + ((jpeg[at + 2] << 8) | jpeg[at + 3]);
    const inside = jpeg.subarray(at + 4, end);
    if (mark === 0xe2 && starts(inside, "ICC_PROFILE\0")) profile[inside[12]] = inside.subarray(14);
    // The points of a scan have no length. They end at the next mark that is none of their own.
    if (mark === 0xda) for (; end < jpeg.length; end += 1) if (jpeg[end] === 255 && jpeg[end + 1] && jpeg[end + 1] !== 255 && (jpeg[end + 1] & 0xf8) !== 0xd0) break;
    // Two notes say how the numbers of the picture are meant.
    const needed = (mark === 0xe0 && starts(inside, "JFIF\0") && inside.length === 14) || (mark === 0xee && starts(inside, "Adobe"));
    if (needed || !((mark >= 0xe0 && mark <= 0xef) || mark === 0xfe)) parts.push(jpeg.subarray(at, end));
    at = end;
  }
  const whole = (list: readonly Uint8Array[]) => {
    const out = new Uint8Array(list.reduce((sum, { length }) => sum + length, 0));
    let to = 0;
    for (const part of list) {
      out.set(part, to);
      to += part.length;
    }
    return out;
  };
  const colours = whole(profile.filter(Boolean));
  return { photo: whole([...parts, Uint8Array.of(255, 0xd9)]), ...(colours.length ? { profile: colours } : {}) };
}

/**
 * How large a picture is on paper. Scanners note how fine they scanned, and that gives the size of the original.
 * Cameras and screens write 72 without meaning it, so everything coarse is taken as 96 dots per inch.
 */
export function inchesPerDot(dpi: number | undefined): number {
  return 1 / (dpi && dpi >= 100 && dpi <= 2400 ? dpi : 96);
}

/** Takes a picture that was stored lying or mirrored to the way it is meant to be seen, within a square of 1 × 1. */
export function turnMatrix(orientation: number): Matrix {
  switch (orientation) {
    case 2:
      return [-1, 0, 0, 1, 1, 0];
    case 3:
      return [-1, 0, 0, -1, 1, 1];
    case 4:
      return [1, 0, 0, -1, 0, 1];
    case 5:
      return [0, -1, -1, 0, 1, 1];
    case 6:
      return [0, -1, 1, 0, 0, 1];
    case 7:
      return [0, 1, 1, 0, 0, 0];
    case 8:
      return [0, 1, -1, 0, 1, 0];
    default:
      return [1, 0, 0, 1, 0, 0];
  }
}
