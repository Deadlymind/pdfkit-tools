"use client";

import { plural, t } from "@/i18n";
import { useLocale } from "@/use-locale";
import type { PDFDocumentProxy } from "pdfjs-dist";
import { useMemo, useState } from "react";

import { Slider } from "@/components/ui/slider";
import { createPageItems, PageGrid } from "@/components/workspace/page-grid";
import { SelectionToolbar } from "@/components/workspace/selection-toolbar";
import { ActionArea, FileSummary, OptionGroup, Panel, Segmented, WorkspaceLayout } from "@/components/workspace/shell";
import { type LoadedPdf, SinglePdfTool } from "@/components/workspace/single-pdf-tool";
import { usePageSelection } from "@/hooks/use-page-selection";
import { useTask } from "@/hooks/use-task";
import { message, type OutputFile, yieldToBrowser } from "@/lib/files";
import type { ProgressFn } from "@/lib/pdf/operations";
import { canvasToBlob, releaseCanvas, renderPage, safeScale } from "@/lib/pdf/pdfjs";

type Format = "png" | "jpeg";

async function renderPagesToImages(
  doc: PDFDocumentProxy,
  pages: number[],
  base: string,
  { format, dpi, quality }: { format: Format; dpi: number; quality: number },
  progress: ProgressFn,
): Promise<OutputFile[]> {
  const outputs: OutputFile[] = [];
  const pad = String(doc.numPages).length;
  const pageNames = pages.map((index) => t("page-{page}", { page: String(index + 1).padStart(pad, "0") }));
  const canvas = document.createElement("canvas");
  try {
    for (let i = 0; i < pages.length; i++) {
      const index = pages[i];
      progress(i / pages.length, message("Rendering page {page} ({current} of {total})", { page: index + 1, current: i + 1, total: pages.length }));
      await yieldToBrowser();
      const page = await doc.getPage(index + 1);
      try {
        const scale = safeScale(page, dpi / 72);
        await renderPage(page, canvas, { scale, intent: "print" }).promise;
        const blob = await canvasToBlob(canvas, format === "png" ? "image/png" : "image/jpeg", quality);
        outputs.push({
          name: `${base}_${pageNames[i]}.${format === "png" ? "png" : "jpg"}`,
          blob,
        });
      } finally {
        page.cleanup();
      }
    }
  } finally {
    releaseCanvas(canvas);
  }
  progress(1);
  return outputs;
}

export default function PdfToImageTool() {
  // Rendering only needs PDF.js, so encrypted PDFs without an open password still work.
  return <SinglePdfTool requireEditable={false}>{(pdf) => <PdfToImageWorkspace {...pdf} />}</SinglePdfTool>;
}

function PdfToImageWorkspace({ file, doc, pageCount, base, reset }: LoadedPdf) {
  useLocale();
  const selection = usePageSelection(pageCount, "all");
  const [format, setFormat] = useState<Format>("png");
  const [dpi, setDpi] = useState("150");
  const [quality, setQuality] = useState(90);
  const task = useTask();
  const items = useMemo(() => createPageItems(pageCount), [pageCount]);
  const count = selection.selected.size;

  const withReset =
    <A extends unknown[]>(fn: (...args: A) => void) =>
    (...args: A) => {
      task.reset();
      fn(...args);
    };

  const run = () =>
    task.run((progress) =>
      renderPagesToImages(
        doc,
        selection.sorted,
        base,
        { format, dpi: Number(dpi), quality: quality / 100 },
        progress,
      ),
    );

  return (
    <WorkspaceLayout
      main={
        <>
          <FileSummary name={file.name} size={file.size} pageCount={pageCount} onReset={reset} disabled={task.busy} />
          <SelectionToolbar
            pageCount={pageCount}
            selected={selection.selected}
            onSelectAll={withReset(selection.selectAll)}
            onClear={withReset(selection.clear)}
            onInvert={withReset(selection.invert)}
            onReplace={withReset(selection.replace)}
          />
          <PageGrid doc={doc} items={items} selected={selection.selected} onPageClick={withReset(selection.toggle)} />
        </>
      }
      aside={
        <Panel title="Image options">
          <div className="space-y-5">
            <OptionGroup label="Format" hint={format === "png" ? "Lossless — best for text and graphics." : "Smaller files — best for photos and scans."}>
              <Segmented
                name="format"
                value={format}
                onChange={withReset(setFormat)}
                options={[
                  { value: "png", label: "PNG" },
                  { value: "jpeg", label: "JPEG" },
                ]}
              />
            </OptionGroup>
            <OptionGroup label="Resolution" hint="Very large pages are scaled down to stay within browser limits.">
              <Segmented
                name="dpi"
                value={dpi}
                onChange={withReset(setDpi)}
                options={[
                  { value: "72", label: "72 DPI" },
                  { value: "150", label: "150 DPI" },
                  { value: "300", label: "300 DPI" },
                ]}
              />
            </OptionGroup>
            {format === "jpeg" && (
              <OptionGroup label={`JPEG quality · ${quality}%`}>
                <Slider
                  value={[quality]}
                  min={40}
                  max={100}
                  step={5}
                  onValueChange={([v]) => withReset(setQuality)(v)}
                  aria-label="JPEG quality"
                />
              </OptionGroup>
            )}
            <ActionArea
              task={task.state}
              actionLabel={count > 0 ? <span translate="no">{plural(count, "Convert {count} page", "Convert {count} pages")}</span> : "Convert pages"}
              onAction={run}
              disabledReason={count === 0 ? "Select at least one page." : null}
              onBack={task.reset}
              onReset={reset}
              zipName={`${base}_${t("images.zip")}`}
            />
          </div>
        </Panel>
      }
    />
  );
}
