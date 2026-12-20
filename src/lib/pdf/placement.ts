import type { PDFPage } from "pdf-lib";

/**
 * Helpers for placing content relative to how a page is *displayed*.
 *
 * PDF pages can carry a /Rotate value. Drawing at raw user-space coordinates
 * would put a "bottom-center" page number on the side of a rotated page and
 * render text sideways. These helpers work in a visual coordinate space
 * (origin bottom-left of the page as displayed, y up) and map to user space.
 */
export interface PageFrame {
  x: number;
  y: number;
  /** Unrotated crop box size. */
  width: number;
  height: number;
  rotation: 0 | 90 | 180 | 270;
  /** Size of the page as displayed. */
  visualWidth: number;
  visualHeight: number;
}

export function getPageFrame(page: PDFPage): PageFrame {
  // A box may be written from any two opposite corners; pdf-lib then reports a negative width or height.
  const raw0 = page.getCropBox();
  const box = {
    x: Math.min(raw0.x, raw0.x + raw0.width),
    y: Math.min(raw0.y, raw0.y + raw0.height),
    width: Math.abs(raw0.width),
    height: Math.abs(raw0.height),
  };
  const raw = page.getRotation().angle;
  const rotation = ((((Math.round(raw / 90) * 90) % 360) + 360) % 360) as PageFrame["rotation"];
  const swap = rotation === 90 || rotation === 270;
  return {
    x: box.x,
    y: box.y,
    width: box.width,
    height: box.height,
    rotation,
    visualWidth: swap ? box.height : box.width,
    visualHeight: swap ? box.width : box.height,
  };
}

/** Maps a visual point to PDF user space. */
export function visualToUser(frame: PageFrame, vx: number, vy: number): { x: number; y: number } {
  const { x, y, width: W, height: H } = frame;
  switch (frame.rotation) {
    case 90:
      return { x: x + W - vy, y: y + vx };
    case 180:
      return { x: x + W - vx, y: y + H - vy };
    case 270:
      return { x: x + vy, y: y + H - vx };
    default:
      return { x: x + vx, y: y + vy };
  }
}

/**
 * For an element of size (w, h) centred at (cx, cy) and rotated by `angle`
 * degrees counter-clockwise (visual space), returns the user-space origin
 * (its rotated bottom-left corner) and the user-space rotation to pass to
 * pdf-lib's drawText/drawImage, which rotate around that origin.
 */
export function placeCentered(
  frame: PageFrame,
  cx: number,
  cy: number,
  w: number,
  h: number,
  angle: number,
): { x: number; y: number; rotate: number } {
  const rad = (angle * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const vx = cx - (w / 2) * cos + (h / 2) * sin;
  const vy = cy - (w / 2) * sin - (h / 2) * cos;
  const point = visualToUser(frame, vx, vy);
  return { ...point, rotate: angle + frame.rotation };
}

/** Places an unrotated element whose visual bottom-left corner is at (vx, vy). */
export function placeAt(
  frame: PageFrame,
  vx: number,
  vy: number,
): { x: number; y: number; rotate: number } {
  return { ...visualToUser(frame, vx, vy), rotate: frame.rotation };
}

export function hexToRgb01(hex: string): { r: number; g: number; b: number } {
  const clean = hex.replace("#", "");
  const full =
    clean.length === 3
      ? clean
          .split("")
          .map((c) => c + c)
          .join("")
      : clean.padEnd(6, "0").slice(0, 6);
  const n = Number.parseInt(full, 16);
  if (Number.isNaN(n)) return { r: 0, g: 0, b: 0 };
  return { r: ((n >> 16) & 255) / 255, g: ((n >> 8) & 255) / 255, b: (n & 255) / 255 };
}
