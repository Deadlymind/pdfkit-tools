"use client";

import type { PDFDocumentProxy, PDFPageProxy, RenderTask } from "pdfjs-dist";

import { UserFacingError } from "@/lib/files";

type PdfjsModule = typeof import("pdfjs-dist");

const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
const ASSET_BASE = `${BASE_PATH}/pdfjs`;

/** Browsers (notably Safari/iOS) refuse to allocate canvases above ~16.7M pixels. */
export const MAX_CANVAS_PIXELS = 16_000_000;

let pdfjsPromise: Promise<PdfjsModule> | null = null;

/**
 * Loads PDF.js lazily, on the client only. The worker file is served from
 * /public/pdfjs (copied from node_modules at install/build time by
 * scripts/copy-pdfjs-assets.mjs) so its version always matches the library.
 */
export function getPdfjs(): Promise<PdfjsModule> {
  if (typeof window === "undefined") {
    return Promise.reject(new Error("PDF.js can only be loaded in the browser."));
  }
  if (!pdfjsPromise) {
    pdfjsPromise = import("pdfjs-dist/legacy/build/pdf.mjs")
      .then((mod) => {
        const pdfjs = mod as unknown as PdfjsModule;
        pdfjs.GlobalWorkerOptions.workerSrc = `${ASSET_BASE}/pdf.worker.min.mjs`;
        return pdfjs;
      })
      .catch((error) => {
        pdfjsPromise = null;
        throw error;
      });
  }
  return pdfjsPromise;
}

/**
 * Opens a document with PDF.js. The bytes are copied because PDF.js transfers
 * the underlying buffer to its worker, which would detach the caller's copy.
 */
export async function openPdfjsDocument(bytes: Uint8Array): Promise<PDFDocumentProxy> {
  const pdfjs = await getPdfjs();
  const task = pdfjs.getDocument({
    data: bytes.slice(),
    cMapUrl: `${ASSET_BASE}/cmaps/`,
    cMapPacked: true,
    standardFontDataUrl: `${ASSET_BASE}/standard_fonts/`,
    wasmUrl: `${ASSET_BASE}/wasm/`,
    iccUrl: `${ASSET_BASE}/iccs/`,
    enableXfa: false,
  });
  try {
    return await task.promise;
  } catch (error) {
    await task.destroy().catch(() => undefined);
    throw describePdfjsError(error);
  }
}

function describePdfjsError(error: unknown): Error {
  const name = (error as { name?: string } | null)?.name;
  if (name === "PasswordException") {
    return new UserFacingError(
      "This PDF is password-protected. Remove the password with the software that created it, then try again.",
    );
  }
  if (name === "InvalidPDFException") {
    return new UserFacingError("This file is not a valid PDF or it is damaged.");
  }
  if (error instanceof UserFacingError) return error;
  return new UserFacingError("The PDF could not be opened for preview. It may be damaged.");
}

export interface RenderOptions {
  /** Render scale where 1 = 72 DPI. */
  scale: number;
  /** Extra clockwise rotation in degrees, on top of the page's own rotation. */
  rotation?: number;
  background?: string;
  /**
   * "print" renders without requestAnimationFrame pacing, so exports keep
   * running in background tabs; it also follows the annotations' print flags,
   * which is the right semantics for producing output files.
   */
  intent?: "display" | "print";
}

/** Computes a scale that keeps the rendered canvas under the browser's pixel limit. */
export function safeScale(page: PDFPageProxy, scale: number, rotation = 0): number {
  const viewport = page.getViewport({ scale, rotation: normalizeRotation(page.rotate + rotation) });
  const pixels = viewport.width * viewport.height;
  if (pixels <= MAX_CANVAS_PIXELS) return scale;
  return scale * Math.sqrt(MAX_CANVAS_PIXELS / pixels) * 0.98;
}

export function renderPage(
  page: PDFPageProxy,
  canvas: HTMLCanvasElement,
  { scale, rotation = 0, background = "#ffffff", intent = "display" }: RenderOptions,
): RenderTask {
  const viewport = page.getViewport({
    scale,
    rotation: normalizeRotation(page.rotate + rotation),
  });
  canvas.width = Math.max(1, Math.floor(viewport.width));
  canvas.height = Math.max(1, Math.floor(viewport.height));
  return page.render({ canvas, viewport, background, intent });
}

export function normalizeRotation(deg: number): number {
  return ((Math.round(deg / 90) * 90) % 360 + 360) % 360;
}

export function canvasToBlob(
  canvas: HTMLCanvasElement,
  type: "image/png" | "image/jpeg",
  quality?: number,
): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) =>
        blob
          ? resolve(blob)
          : reject(new UserFacingError("Your browser could not encode the image. Try a lower resolution.")),
      type,
      quality,
    );
  });
}

/** Releases canvas backing memory immediately instead of waiting for GC. */
export function releaseCanvas(canvas: HTMLCanvasElement): void {
  canvas.width = 0;
  canvas.height = 0;
}

/** Renders the first page as a small PNG object URL. The caller must revoke it. */
export async function renderThumbnailUrl(
  doc: PDFDocumentProxy,
  pageIndex: number,
  maxWidth = 240,
): Promise<string> {
  const page = await doc.getPage(pageIndex + 1);
  const base = page.getViewport({ scale: 1 });
  const scale = Math.min(maxWidth / base.width, 2);
  const canvas = document.createElement("canvas");
  try {
    await renderPage(page, canvas, { scale, intent: "print" }).promise;
    const blob = await canvasToBlob(canvas, "image/png");
    return URL.createObjectURL(blob);
  } finally {
    releaseCanvas(canvas);
    page.cleanup();
  }
}

/** Destroys a PDF.js document, its worker transport and cached resources. */
export function closePdfjsDocument(doc: PDFDocumentProxy): Promise<void> {
  return doc.loadingTask.destroy().catch(() => undefined);
}
