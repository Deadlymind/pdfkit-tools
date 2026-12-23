// PDF.js shows the pages of files that people bring, and reads the text on them. It is only loaded once there is such
// a file. The sample documents are drawn without it.
import type { PDFDocumentProxy, PDFPageProxy } from "pdfjs-dist";
import type { Size } from "@/engine/frame";
import { piecesOf } from "@/engine/pieces";
import type { Piece } from "@/engine/reading";
import { isSample } from "./desk";
import { bytesOf, whenGone } from "./store";

type Library = typeof import("pdfjs-dist/legacy/build/pdf.mjs");
let library: Promise<Library> | undefined;
export function pdfjs(): Promise<Library> {
  library ??= import("pdfjs-dist/legacy/build/pdf.mjs").then((loaded) => {
    loaded.GlobalWorkerOptions.workerSrc = "/workers/pdfjs/pdf.worker.min.mjs";
    return loaded;
  });
  // Without a connection the first try fails. The next one may work.
  library.catch(() => {
    library = undefined;
  });
  return library;
}

/** The file asks for a password, or did not accept the last one. */
export class NeedsPassword extends Error {
  constructor(readonly wrong: boolean) {
    super("This file needs a password.");
    this.name = "NeedsPassword";
  }
}
/** Only for this visit. A password is never stored. */
const passwords = new Map<string, string>();

type Opened = { doc: Promise<PDFDocumentProxy>; bytes: number; busy: number; used: number };
const open = new Map<string, Opened>();
/** Beside the one that was used last. PDF.js holds a copy of every file that is open. */
const mostOpen = { files: 6, bytes: 200_000_000 };

async function read(id: string): Promise<PDFDocumentProxy> {
  const [{ getDocument }, bytes] = await Promise.all([pdfjs(), bytesOf(id)]);
  const task = getDocument({
    // PDF.js takes the bytes away, so it gets a copy.
    data: bytes.slice(),
    password: passwords.get(id),
    cMapUrl: "/pdfjs/cmaps/",
    cMapPacked: true,
    standardFontDataUrl: "/workers/pdfjs/standard_fonts/",
    wasmUrl: "/workers/pdfjs/wasm/",
    iccUrl: "/pdfjs/iccs/",
    enableXfa: false,
    verbosity: 0,
  });
  try {
    return await task.promise;
  } catch (error) {
    await task.destroy().catch(() => undefined);
    if ((error as Error).name === "PasswordException") throw new NeedsPassword(passwords.has(id));
    throw error;
  }
}
async function withDoc<T>(id: string, work: (doc: PDFDocumentProxy) => Promise<T>): Promise<T> {
  let entry = open.get(id);
  if (!entry) {
    const made: Opened = { doc: read(id), bytes: 0, busy: 0, used: 0 };
    entry = made;
    open.set(id, made);
    made.doc.catch(() => open.delete(id));
    bytesOf(id).then(
      ({ length }) => {
        made.bytes = length;
      },
      () => undefined,
    );
  }
  entry.busy += 1;
  entry.used = performance.now();
  try {
    return await work(await entry.doc);
  } finally {
    entry.busy -= 1;
    let [count, sum] = [0, 0];
    for (const [other, { busy, bytes }] of [...open].sort(([, a], [, b]) => b.used - a.used)) {
      count += 1;
      sum += bytes;
      if (!busy && count > 1 && (count > mostOpen.files || sum > mostOpen.bytes)) close(other);
    }
  }
}
function close(id: string): void {
  const entry = open.get(id);
  open.delete(id);
  entry?.doc.then((doc) => doc.loadingTask.destroy()).catch(() => undefined);
}
whenGone(close);
/** Tries a password. It is remembered until the page is closed. */
export async function unlock(id: string, password: string): Promise<void> {
  close(id);
  passwords.set(id, password);
  try {
    await withDoc(id, async () => undefined);
  } catch (error) {
    passwords.delete(id);
    throw error instanceof NeedsPassword ? new NeedsPassword(true) : error;
  }
}

/** What PDF.js finds in a file that the engine cannot open. */
export const sizesOf = (id: string): Promise<{ pages: Size[]; protected: boolean }> =>
  withDoc(id, async (doc) => {
    const pages: Size[] = [];
    for (let index = 1; index <= doc.numPages; index += 1) {
      const { width, height } = (await doc.getPage(index)).getViewport({ scale: 1 });
      pages.push({ width, height });
    }
    const { info } = await doc.getMetadata().catch(() => ({ info: {} }));
    return { pages, protected: Boolean((info as { EncryptFilterName?: string }).EncryptFilterName) };
  });

const withPage = <T,>(id: string, index: number, use: (page: PDFPageProxy) => Promise<T>): Promise<T> => withDoc(id, async (doc) => use(await doc.getPage(index + 1)));

/** Browsers give up on larger canvases, phones earlier than others. */
export const mostPixels = (): number => (isSmall() ? 16_000_000 : 100_000_000);
const longest = 16_000;
const isSmall = () => typeof navigator !== "undefined" && (navigator.maxTouchPoints > 1 || ((navigator as { deviceMemory?: number }).deviceMemory ?? 8) <= 4);

export type Paint = {
  /** Pixels per point. */
  scale: number;
  /** Only this part, in points as shown from the upper left corner. */
  part?: { x: number; y: number; width: number; height: number };
  /** Notes and form fields that lie on the page. */
  notes?: boolean;
  /** Without white paper below it. */
  clear?: boolean;
  signal?: AbortSignal;
};
/**
 * Paints a page as people see it. The scale is lowered when the browser could not hold the picture; the result says
 * what it became. `turn` is how far the page is turned in the file.
 */
export const paintPage = (id: string, index: number, { scale, part, notes = true, clear = false, signal }: Paint): Promise<{ canvas: HTMLCanvasElement; scale: number; turn: number }> =>
  withPage(id, index, async (page) => {
    const natural = page.getViewport({ scale: 1 });
    const { x, y, width, height } = part ?? { x: 0, y: 0, width: natural.width, height: natural.height };
    const real = Math.max(0.01, Math.min(scale, Math.sqrt(mostPixels() / (width * height)), longest / Math.max(width, height)));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(width * real));
    canvas.height = Math.max(1, Math.round(height * real));
    const viewport = page.getViewport({ scale: real, offsetX: -x * real, offsetY: -y * real });
    const task = page.render({ canvas, viewport, background: clear ? "rgba(0,0,0,0)" : "#ffffff", annotationMode: notes ? 1 : 0 });
    const stop = () => task.cancel();
    signal?.addEventListener("abort", stop, { once: true });
    try {
      await task.promise;
      return { canvas, scale: real, turn: ((page.rotate % 360) + 360) % 360 };
    } catch (error) {
      canvas.width = 0;
      throw error;
    } finally {
      signal?.removeEventListener("abort", stop);
    }
  });

const pieces = new Map<string, Promise<Piece[]>>();
/** The text on a page, as pieces on the page as it is shown. */
export function piecesOn(id: string, index: number): Promise<Piece[]> {
  const name = `${id} ${index}`;
  let found = pieces.get(name);
  if (!found) {
    found = withPage(id, index, async (page) => {
      const { items } = await page.getTextContent();
      const { width, height, transform } = page.getViewport({ scale: 1 });
      return piecesOf(items, { width, height, transform, scale: 1 });
    });
    pieces.set(name, found);
    found.catch(() => pieces.delete(name));
    if (pieces.size > 2000) pieces.delete(pieces.keys().next().value as string);
  }
  return found;
}
export const forgetOpen = (id: string): void => {
  if (isSample(id)) return;
  close(id);
  passwords.delete(id);
};
