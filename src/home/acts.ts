// What the pages on the home page do when somebody points at a tool: where each one goes, and what happens to it.
// All measures are hundredths of the width of the desk. The desk is 100 wide and 62 high.
import { impose } from "@/engine/impose";
import type { Look } from "@/desk/store";
import type { ToolSlug } from "@/tools/list";

export type Pose = {
  /** The middle of the page. */
  x: number;
  y: number;
  /** Clockwise, in degrees. */
  turn: number;
  scale: number;
  dim?: boolean;
  z?: number;
  /** What a tool does to the page itself. */
  mark?: "gone" | "picked" | "number" | "stamp" | "crop" | "order" | "seal";
};
export type Act = { poses: Pose[]; /** Where the red pencil cuts or folds: x of a line from y1 to y2. */ lines?: { x: number; from: number; to: number }[]; /** The second paper that slides in. */ guest?: Pose[] };

/** At most this many pages lie on the desk of the home page. */
export const shown = 8;
const place = { width: 17.6, height: 25 };
const tilts = [-1.6, 0.9, -0.7, 1.5, 1.1, -1.2, 0.8, -1.4];

/** The width of a page so that it keeps to its place. */
export const widthOf = ({ width, height }: Look): number => Math.min(place.width, (place.height * width) / height);

/** A page that lies on its side takes less room than the others. Once it stands, it is as large as they are. */
const risen = (look: Look): number => Math.max(1, (widthOf({ width: look.height, height: look.width }) * look.width) / (widthOf(look) * look.height));

const rows = (count: number) => (count > 4 ? 2 : 1);
/** Pages in one or two rows, as somebody would spread them out. */
function spread(count: number): Pose[] {
  const across = count > 4 ? 4 : count;
  const step = across > 1 ? Math.min(24.5, 98 / across) : 0;
  return Array.from({ length: count }, (_, page) => {
    const row = Math.floor(page / 4);
    const inRow = row ? count - 4 : Math.min(count, 4);
    // The second row begins where the first one does. A single row stands in the middle.
    const start = 50 - (step * ((row ? across : inRow) - 1)) / 2;
    return { x: start + (page % 4) * step, y: rows(count) > 1 ? 16 + row * 30 : 31, turn: tilts[page], scale: 1 };
  });
}

export type Known = {
  /** Pages counted from 0 that lie on their side, and how far they have to be turned. */
  sideways: readonly { page: number; turn: number }[];
  /** Pages on which a chapter begins. */
  chapters: readonly number[];
};

export function actOf(tool: ToolSlug | null, looks: readonly Look[], { sideways, chapters }: Known): Act {
  const count = Math.min(shown, looks.length);
  const rest = spread(count);
  switch (tool) {
    case "rotate-pdf": {
      const turned = sideways.filter(({ page }) => page < count);
      const all = turned.length ? turned : [{ page: Math.min(1, count - 1), turn: 90 }];
      return { poses: rest.map((pose, page) => {
        const found = all.find((one) => one.page === page);
        if (!found) return { ...pose, dim: turned.length > 0 };
        return { ...pose, turn: found.turn > 180 ? found.turn - 360 : found.turn, scale: found.turn % 180 ? risen(looks[page]) : 1, z: 5 };
      }) };
    }
    case "merge-pdf": {
      const all = count + 2;
      const step = Math.min(9.4, 78 / Math.max(1, all - 1));
      const row = Array.from({ length: all }, (_, index): Pose => ({ x: 50 - (step * (all - 1)) / 2 + index * step, y: 31 + (index % 2 ? 0.6 : -0.6), turn: tilts[index % 8] * 0.7, scale: 1, z: index }));
      return { poses: row.slice(0, count), guest: row.slice(count) };
    }
    case "booklet-pdf": {
      const sides = impose(looks.slice(0, count), { kind: "booklet", paper: "double", binding: "left", fold: 0, margin: 0, flip: "short" });
      const poses = [...rest];
      const lines: Act["lines"] = [];
      sides.slice(0, 4).forEach(({ slots }, index) => {
        const two = sides.length > 2;
        const x = sides.length > 1 ? (index % 2 ? 73 : 27) : 50;
        const y = two ? 16 + Math.floor(index / 2) * 30 : 31;
        slots.forEach(({ page }, side) => {
          if (page === null) return;
          const half = widthOf(looks[page]) / 2;
          poses[page] = { x: x + (side ? half : -half), y, turn: 0, scale: 1 };
        });
        lines.push({ x, from: y - 14, to: y + 14 });
      });
      return { poses, lines };
    }
    case "split-pdf": {
      const starts = new Set(chapters.length > 1 ? chapters : [Math.ceil(count / 2)]);
      const lines: Act["lines"] = [];
      const poses = rest.map((pose) => ({ ...pose, turn: 0 }) as Pose);
      poses.forEach((pose, page) => {
        const next = poses[page + 1];
        if (!next || !starts.has(page + 1) || next.y !== pose.y) return;
        lines.push({ x: (pose.x + next.x) / 2, from: pose.y - 14, to: pose.y + 14 });
      });
      return { poses, lines };
    }
    case "organize-pdf": {
      if (count < 2) return { poses: rest };
      const [one, two] = count > 5 ? [2, 5] : [0, count - 1];
      return { poses: rest.map((pose, page) => (page === one ? { ...rest[two], turn: 3, z: 6 } : page === two ? { ...rest[one], turn: -3, z: 6 } : { ...pose, dim: true })) };
    }
    case "extract-pages":
      return { poses: rest.map((pose, page) => (page === 1 || page === 2 || count < 3 ? { ...pose, y: pose.y - 2, scale: 1.08, z: 5, mark: "picked" } : { ...pose, dim: true })) };
    case "delete-pages":
      return { poses: rest.map((pose, page) => (page === count - 1 || page === count - 3 ? { ...pose, mark: "gone" } : pose)) };
    case "add-page-numbers":
      return { poses: rest.map((pose) => ({ ...pose, mark: "number" })) };
    case "text-watermark":
      return { poses: rest.map((pose) => ({ ...pose, mark: "stamp" })) };
    case "image-watermark":
      return { poses: rest.map((pose) => ({ ...pose, mark: "seal" })) };
    case "crop-pdf":
      return { poses: rest.map((pose) => ({ ...pose, turn: 0, mark: "crop" })) };
    case "pdf-to-text": {
      const main = Math.min(1, count - 1);
      const others = rest.map((_, page) => page).filter((page) => page !== main);
      return {
        poses: rest.map((pose, page) => {
          if (page === main) return { x: 27, y: 31, turn: 0, scale: 58 / 25, z: 9, mark: "order" };
          const index = others.indexOf(page);
          return { x: 62 + index * 4.6, y: 31, turn: tilts[page], scale: 1, dim: true, z: 8 - index };
        }),
      };
    }
    default:
      return { poses: rest };
  }
}
