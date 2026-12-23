// Reads the text of every page of a file, one after the other.
import { readPage } from "@/engine/reading";
import type { PageText } from "@/engine/texts";
import { piecesOn } from "./pdfjs";
import type { Paper } from "./store";

export async function readPages(paper: Paper, signal: AbortSignal, tell: (pages: PageText[]) => void): Promise<void> {
  const read: PageText[] = [];
  let last = performance.now();
  for (const [page, size] of paper.pages.entries()) {
    const pieces = await piecesOn(paper.id, page);
    if (signal.aborted) return;
    read.push({ size, blocks: readPage(pieces, size) });
    // The first pages are shown as they come, later ones in portions.
    if (page < 3 || performance.now() - last > 400) {
      last = performance.now();
      tell([...read]);
    }
  }
  tell(read);
}
