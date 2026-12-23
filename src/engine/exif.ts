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
