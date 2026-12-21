"use client";

import type { PDFDocumentProxy } from "pdfjs-dist";
import { useCallback, useEffect, useRef, useState } from "react";

import { type UiMessage, message, errorMessage, isPdfBytes, looksLikePdfFile, readFileBytes, UserFacingError } from "@/lib/files";
import { closePdfjsDocument, openPdfjsDocument } from "@/lib/pdf/pdfjs";

export type PdfFileState =
  | { status: "empty" }
  | { status: "loading"; file: File }
  | { status: "error"; file?: File; error: UiMessage }
  | {
      status: "ready";
      file: File;
      bytes: Uint8Array;
      doc: PDFDocumentProxy;
      pageCount: number;
    };

export interface UsePdfFileOptions {
  /**
   * Also parse with pdf-lib to reject encrypted or unparseable files up front,
   * for tools that write a new PDF. PDF → image only needs PDF.js.
   */
  requireEditable?: boolean;
}

export async function validatePdfFile(file: File): Promise<Uint8Array> {
  if (!looksLikePdfFile(file)) {
    throw new UserFacingError(message("“{name}” is not a PDF file. Choose a file ending in .pdf.", { name: file.name }));
  }
  if (file.size === 0) throw new UserFacingError(message("“{name}” is empty.", { name: file.name }));
  const bytes = await readFileBytes(file);
  if (!isPdfBytes(bytes)) {
    throw new UserFacingError(message("“{name}” does not contain PDF data. It may be damaged or mislabeled.", { name: file.name }));
  }
  return bytes;
}

/** Loads a single PDF for preview and processing, and cleans PDF.js up afterwards. */
export function usePdfFile({ requireEditable = true }: UsePdfFileOptions = {}) {
  const [state, setState] = useState<PdfFileState>({ status: "empty" });
  const docRef = useRef<PDFDocumentProxy | null>(null);
  const loadId = useRef(0);

  const destroyDoc = useCallback(() => {
    const doc = docRef.current;
    docRef.current = null;
    if (doc) void closePdfjsDocument(doc);
  }, []);

  const load = useCallback(
    async (file: File) => {
      const id = ++loadId.current;
      destroyDoc();
      setState({ status: "loading", file });
      try {
        const bytes = await validatePdfFile(file);
        if (requireEditable) {
          const { loadPdf } = await import("@/lib/pdf/operations");
          await loadPdf(bytes, file.name);
        }
        const doc = await openPdfjsDocument(bytes);
        if (id !== loadId.current) {
          void closePdfjsDocument(doc);
          return;
        }
        if (doc.numPages < 1) {
          void closePdfjsDocument(doc);
          throw new UserFacingError("This PDF has no pages.");
        }
        docRef.current = doc;
        setState({ status: "ready", file, bytes, doc, pageCount: doc.numPages });
      } catch (error) {
        if (id !== loadId.current) return;
        if (!(error instanceof UserFacingError)) console.error(error);
        setState({
          status: "error",
          file,
          error: errorMessage(error, message("“{name}” could not be opened. It may be damaged.", { name: file.name })),
        });
      }
    },
    [destroyDoc, requireEditable],
  );

  const reset = useCallback(() => {
    loadId.current++;
    destroyDoc();
    setState({ status: "empty" });
  }, [destroyDoc]);

  // On leaving the tool, also cancel a load that is still running, so its document is closed when it arrives.
  useEffect(
    () => () => {
      loadId.current++;
      destroyDoc();
    },
    [destroyDoc],
  );

  return { state, load, reset };
}
