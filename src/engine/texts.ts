// The text of a whole document, put together from what was found on its pages.
import type { Size } from "./frame";
import { type Block, furniture, type Line, textOfBlock } from "./reading";

export type PageText = { blocks: Block[]; size: Size };
export type TextOptions = {
  paragraphs: boolean;
  hyphens: boolean;
  /** Leaves out titles and page numbers that come back on page after page. */
  heads: boolean;
};

/** The blocks of every page as text. What is left out is an empty string, so that the numbers on the page stay right. */
export function textsOf(pages: readonly PageText[], { paragraphs, hyphens, heads }: TextOptions): string[][] {
  const out: ReadonlySet<Line> = heads ? furniture(pages) : new Set();
  return pages.map(({ blocks }) =>
    blocks.map((block) => {
      const lines = block.lines.filter((line) => !out.has(line));
      return lines.length ? textOfBlock({ ...block, lines }, { paragraphs, hyphens }) : "";
    }),
  );
}
/** All of it. `label` gives the line that begins a page. */
export function whole(texts: readonly string[][], label?: (page: number) => string): string {
  const pages = texts.map((blocks, page) => {
    const text = blocks.filter(Boolean).join("\n\n");
    return label ? `${label(page)}\n\n${text}`.trimEnd() : text;
  });
  return `${pages.filter(Boolean).join(label ? "\n\n\n" : "\n\n")}\n`.replace(/^\n$/, "");
}
