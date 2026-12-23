// Where page numbers, stamps and pictures go. The preview on the desk and the writer of the file both ask
// here, so what is shown is what is saved. All values are points on the page as shown, y upwards.
import type { Size } from "./frame";

export type Spot = { x: number; y: number };

export const faces = ["helvetica", "helvetica-bold", "times", "courier"] as const;
export type Face = (typeof faces)[number];
/** How high the capitals of the four built-in typefaces stand, per point of size. */
export const heights: Record<Face, number> = { helvetica: 0.718, "helvetica-bold": 0.718, times: 0.676, courier: 0.629 };

export const corners = ["top-left", "top-center", "top-right", "middle-left", "center", "middle-right", "bottom-left", "bottom-center", "bottom-right"] as const;
export type Corner = (typeof corners)[number];

const parts = (corner: Corner): [string, string] => (corner === "center" ? ["middle", "center"] : (corner.split("-") as [string, string]));
/** Never more than a quarter of the page, or small pages would lose what is put on them. */
const kept = (margin: number, { width, height }: Size) => Math.min(margin, width / 4, height / 4);

/** The other side of the same row, for the left-hand pages of a book. */
export function mirrored(corner: Corner): Corner {
  if (corner.endsWith("left")) return corner.replace("left", "right") as Corner;
  if (corner.endsWith("right")) return corner.replace("right", "left") as Corner;
  return corner;
}

/** Lower left corner of a thing that stands in a corner of the page, `margin` away from the edges. */
export function inCorner(page: Size, thing: Size, corner: Corner, margin: number): Spot {
  const [row, column] = parts(corner);
  const away = kept(margin, page);
  return {
    x: column === "left" ? away : column === "right" ? page.width - away - thing.width : (page.width - thing.width) / 2,
    y: row === "bottom" ? away : row === "top" ? page.height - away - thing.height : (page.height - thing.height) / 2,
  };
}

/** Where a number stands on its page, as its lower left corner. `index` counts the pages of the document from 0. */
export const numberAt = (page: Size, text: Size, index: number, { corner, mirror, margin }: { corner: Corner; mirror?: boolean; margin: number }): Spot => inCorner(page, text, mirror && index % 2 ? mirrored(corner) : corner, margin);

export type Layout = "center" | "tiled";
/** The size of a text stamp: chosen for A4, and the same share of any other page. */
const chosenSize = (page: Size, size: number): number => (size * Math.min(page.width, page.height)) / 595;
/** A single stamp is set smaller when some of its words would run off the page. `words` is measured in sizes of the type. */
export function stampSize(page: Size, words: Size, { size, angle, layout }: { size: number; angle: number; layout: Layout }): number {
  const chosen = chosenSize(page, size);
  if (layout === "tiled") return chosen;
  const turn = (angle * Math.PI) / 180;
  const [along, across] = [Math.abs(Math.cos(turn)), Math.abs(Math.sin(turn))];
  const room = 0.96;
  return Math.min(chosen, (page.width * room) / (words.width * along + words.height * across), (page.height * room) / (words.width * across + words.height * along));
}
/** Whether a stamp had to be set smaller than it was chosen. */
export const wasShrunk = (page: Size, words: Size, look: { size: number; angle: number; layout: Layout }): boolean => stampSize(page, words, look) < chosenSize(page, look.size) - 0.01;

/** At most this many copies of a stamp on one page. */
const most = 400;
/** Centres of a pattern of tiles over the whole page. Every other row is moved by half a tile. */
export function tiles(page: Size, tile: Size): Spot[] {
  let across = Math.max(tile.width, 40);
  let up = Math.max(tile.height, 40);
  const count = () => (Math.ceil(page.width / across) + 1) * (Math.floor(page.height / up) + 1);
  // A large page with a small mark: spaced out a little, instead of stopping before the page is full.
  while (count() > most) {
    const more = Math.max(1.02, Math.sqrt(count() / most));
    across *= more;
    up *= more;
  }
  const found: Spot[] = [];
  for (let row = 0, y = up / 2; y < page.height + up / 2; row += 1, y += up) {
    for (let x = row % 2 ? 0 : across / 2; x < page.width + across / 2; x += across) found.push({ x, y });
  }
  return found.slice(0, most);
}

/** Centres of a text stamp whose capitals are `text.height` high. */
export const textStamps = (page: Size, text: Size, layout: Layout): Spot[] =>
  layout === "tiled" ? tiles(page, { width: text.width * 1.6, height: text.height * 5 }) : [{ x: page.width / 2, y: page.height / 2 }];

export type PicturePlace = Corner | "tiled" | { x: number; y: number };
export type PictureStamp = {
  /** Its width as a share of the page. */
  scale: number;
  /** A corner, a pattern, or its centre as shares of the page from the lower left corner. */
  place: PicturePlace;
  margin: number;
};
/** The size and the centres of a picture stamp. `shape` is height divided by width. */
export function pictureStamps(page: Size, shape: number, { scale, place, margin }: PictureStamp): { size: Size; at: Spot[] } {
  let width = page.width * scale;
  let height = width * shape;
  if (height > page.height) {
    height = page.height * 0.98;
    width = height / shape;
  }
  const size = { width, height };
  if (place === "tiled") return { size, at: tiles(page, { width: width * 1.5, height: height * 1.5 }) };
  if (typeof place === "object") return { size, at: [{ x: place.x * page.width, y: place.y * page.height }] };
  const corner = inCorner(page, size, place, margin);
  return { size, at: [{ x: corner.x + width / 2, y: corner.y + height / 2 }] };
}

export const papers = {
  a4: { width: 595.28, height: 841.89 },
  a3: { width: 841.89, height: 1190.55 },
  a5: { width: 419.53, height: 595.28 },
  letter: { width: 612, height: 792 },
  legal: { width: 612, height: 1008 },
  tabloid: { width: 792, height: 1224 },
} as const satisfies Record<string, Size>;
export type PaperName = keyof typeof papers;

/** PDF pages are limited to 200 × 200 inches. */
const largest = 14_400;
export type PicturePage = {
  /** "fit" makes the page as large as the picture. */
  paper: "fit" | "a4" | "letter" | "legal";
  way: "auto" | "portrait" | "landscape";
  /** Points. */
  margin: number;
};
/** The page for a picture of this many points, and where the picture lies on it. */
export function picturePage(picture: Size, { paper, way, margin }: PicturePage): { page: Size; at: { x: number; y: number } & Size } {
  let page: Size;
  if (paper === "fit") {
    const shrink = Math.min(1, (largest - margin * 2) / Math.max(picture.width, picture.height));
    page = { width: picture.width * shrink + margin * 2, height: picture.height * shrink + margin * 2 };
  } else {
    const { width, height } = papers[paper];
    const wide = way === "landscape" || (way === "auto" && picture.width > picture.height);
    page = wide ? { width: height, height: width } : { width, height };
  }
  const room = { width: Math.max(1, page.width - margin * 2), height: Math.max(1, page.height - margin * 2) };
  const scale = Math.min(room.width / picture.width, room.height / picture.height);
  const size = { width: picture.width * scale, height: picture.height * scale };
  return { page, at: { x: (page.width - size.width) / 2, y: (page.height - size.height) / 2, ...size } };
}
