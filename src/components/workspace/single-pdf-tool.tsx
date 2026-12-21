"use client";

import type { PDFDocumentProxy } from "pdfjs-dist";
import type React from "react";
import { Fragment, useEffect, useRef } from "react";

import { Dropzone } from "@/components/workspace/dropzone";
import { ErrorState, LoadingState } from "@/components/workspace/shell";
import { usePdfFile } from "@/hooks/use-pdf-file";
import { message, baseName } from "@/lib/files";

export interface LoadedPdf {
  file: File;
  bytes: Uint8Array;
  doc: PDFDocumentProxy;
  pageCount: number;
  /** File name without extension, safe for output names. */
  base: string;
  reset: () => void;
}

/**
 * Handles the upload → loading → error/ready lifecycle shared by every tool
 * that works on one PDF. `children` receives the loaded document and is
 * remounted for each new file so tool state never leaks between files.
 */
export function SinglePdfTool({
  requireEditable = true,
  children,
}: {
  requireEditable?: boolean;
  children: (pdf: LoadedPdf) => React.ReactNode;
}) {
  const { state, load, reset } = usePdfFile({ requireEditable });
  const topRef = useRef<HTMLDivElement>(null);

  // Bring the workspace into view when a document finishes loading.
  useEffect(() => {
    if (state.status === "ready") {
      topRef.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
    }
  }, [state.status]);

  let content: React.ReactNode;
  if (state.status === "empty") {
    content = <Dropzone accept="pdf" onFiles={(files) => files[0] && load(files[0])} />;
  } else if (state.status === "loading") {
    content = <LoadingState label={message("Opening {name}…", { name: state.file.name })} />;
  } else if (state.status === "error") {
    content = (
      <div className="space-y-4">
        <ErrorState message={state.error} onRetry={reset} />
        <Dropzone accept="pdf" compact onFiles={(files) => files[0] && load(files[0])} title="Try another PDF" />
      </div>
    );
  } else {
    content = (
      <Fragment key={`${state.file.name}-${state.file.lastModified}-${state.file.size}-${state.pageCount}`}>
        {children({
          file: state.file,
          bytes: state.bytes,
          doc: state.doc,
          pageCount: state.pageCount,
          base: baseName(state.file.name),
          reset,
        })}
      </Fragment>
    );
  }

  return (
    <div ref={topRef} className="scroll-mt-24">
      {content}
    </div>
  );
}
