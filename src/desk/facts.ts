// What the desk notices about a file, and what each tool could do with it.
import type { Size } from "@/engine/frame";
import type { Info } from "@/engine/info";
import { type Shares, together } from "@/engine/ink";
import { impose } from "@/engine/impose";
import { directionOf } from "@/engine/reading";
import { told } from "@/engine/say";
import { plural, t } from "@/i18n";
import type { PageText } from "@/engine/texts";
import { about } from "@/sample/about";
import { samplePages } from "@/sample/pieces";
import type { ToolSlug } from "@/tools/list";
import type { Paper } from "./desk";

export type Facts = {
  /** Whether all pages were looked at. In a long file it is only the first ones. */
  whole: boolean;
  /** Pages whose text does not stand upright, counted from 0, and how far they have to be turned. */
  sideways: { page: number; turn: number }[];
  /** Null when only some of the pages were read. */
  words: number | null;
  /** Whether there is any text at all on the pages that were read. */
  text: boolean;
  author: string;
  /** White margins that all pages have in common, as shares of the page. Only when all of them were looked at. */
  ink?: Shares;
  /** The second page as it is read, or the only one: the home page draws the order on it. */
  second?: PageText;
};

/** Known without looking, because the sample is ours. */
export const sampleFacts: Facts = { whole: true, sideways: about.book.sideways, words: about.book.words, text: true, author: about.book.author, second: samplePages("book")[1], ink: { left: 0.125, top: 0.091, right: 0.874, bottom: 0.913 } };

/** The narrowest white margin of all four, in whole millimetres. Not rounded up, because it is said to be at least that. */
function whiteMargin(ink: Shares | undefined, { width, height }: Size): number {
  if (!ink) return 0;
  const points = Math.min(ink.left * width, (1 - ink.right) * width, ink.top * height, (1 - ink.bottom) * height);
  return Math.floor((points / 72) * 25.4 + 0.05);
}

const paperFor = "a4" as const;
/** One short sentence for a tool, when there is something to say about this file. */
export function factOf(tool: ToolSlug, { pages, chapters = [], locked }: Paper, facts: Facts | undefined): string | undefined {
  const count = pages.length;
  const first = pages[0];
  if (!first || (locked && tool !== "pdf-to-image" && tool !== "pdf-to-text")) return undefined;
  switch (tool) {
    case "rotate-pdf": {
      const [one, ...more] = facts?.sideways ?? [];
      if (!one) return undefined;
      if (!facts?.whole) return t("Some pages do not stand upright");
      if (more.length) return plural(more.length + 1, "{count} page does not stand upright", "{count} pages do not stand upright");
      return one.turn === 180 ? t("Page {page} stands upside down", { page: one.page + 1 }) : t("Page {page} lies on its side", { page: one.page + 1 });
    }
    case "booklet-pdf": {
      if (count < 3 || count > 200) return undefined;
      const sides = impose(pages, { kind: "booklet", paper: paperFor, binding: "left", fold: 0, margin: 0, flip: "short" });
      return plural(Math.ceil(sides.length / 2), "Folds from {count} sheet of paper", "Folds from {count} sheets of paper");
    }
    case "split-pdf":
      return chapters.length > 1 ? plural(chapters.length, "Has {count} chapter to split at", "Has {count} chapters to split at") : undefined;
    case "pdf-to-text":
      if (facts?.words) return plural(facts.words, "{count} word to take out", "{count} words to take out");
      return undefined;
    case "edit-metadata":
      return facts?.author ? t("Names {name} as the author", { name: told(facts.author) }) : undefined;
    case "crop-pdf": {
      const margin = whiteMargin(facts?.ink, first);
      return margin >= 8 ? t("At least {size} mm of white all around", { size: margin }) : undefined;
    }
    case "pdf-to-image":
      return t("{width} × {height} pixels a page at 150 DPI", { width: Math.round((first.width / 72) * 150), height: Math.round((first.height / 72) * 150) });
    default:
      return undefined;
  }
}

/** At most this many pages are read for the facts. */
const read = 40;
/** Looks into a file that somebody brought. Runs while nothing else is going on. */
export async function factsOf(paper: Paper, signal: AbortSignal): Promise<Facts> {
  const [{ paintPage, piecesOn }, { runJob }, { inkOf }, { readPage, textOfBlock, wordCount }] = await Promise.all([import("./pdfjs"), import("./work"), import("@/engine/ink"), import("@/engine/reading")]);
  const count = Math.min(paper.pages.length, read);
  const whole = count === paper.pages.length;
  const sideways: Facts["sideways"] = [];
  let words = 0;
  let text = false;
  let second: PageText | undefined;
  for (let page = 0; page < count; page += 1) {
    if (signal.aborted) break;
    const pieces = await piecesOn(paper.id, page);
    if (!pieces.length) continue;
    text = true;
    const angle = directionOf(pieces);
    if (angle) sideways.push({ page, turn: 360 - angle });
    const blocks = readPage(pieces, paper.pages[page]);
    if (page === Math.min(1, count - 1)) second = { blocks, size: paper.pages[page] };
    words += wordCount(blocks.map((block) => textOfBlock(block, { paragraphs: true, hyphens: true })).join("\n\n"));
  }
  let info: Info | undefined;
  if (!paper.locked) info = (await runJob({ do: "read", file: paper.id, name: paper.name }, { signal }).catch(() => undefined))?.info;
  const inks: (Shares | undefined)[] = [];
  for (let page = 0; whole && page < count; page += 1) {
    if (signal.aborted) break;
    const { canvas } = await paintPage(paper.id, page, { scale: 0.5, signal });
    const pixels = canvas.getContext("2d")?.getImageData(0, 0, canvas.width, canvas.height);
    inks.push(pixels ? inkOf(pixels.data, canvas.width, canvas.height) : undefined);
    canvas.width = 0;
  }
  return { whole, sideways, words: whole ? words : null, text, author: info?.author ?? "", ink: together(inks), second };
}
