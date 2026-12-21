"use client";

import { plural, t } from "@/i18n";
import { useLocale } from "@/use-locale";
import { useMemo, useState } from "react";

import { createPageItems, PageGrid } from "@/components/workspace/page-grid";
import { SelectionToolbar } from "@/components/workspace/selection-toolbar";
import { ActionArea, FileSummary, OptionGroup, Panel, Segmented, WorkspaceLayout } from "@/components/workspace/shell";
import { type LoadedPdf, SinglePdfTool } from "@/components/workspace/single-pdf-tool";
import { usePageSelection } from "@/hooks/use-page-selection";
import { useTask } from "@/hooks/use-task";
import { pdfBlob } from "@/lib/files";
import { extractPages, splitPdf } from "@/lib/pdf/operations";
import { formatPageSelection } from "@/lib/pdf/ranges";

export default function ExtractTool() {
  return <SinglePdfTool>{(pdf) => <ExtractWorkspace {...pdf} />}</SinglePdfTool>;
}

function ExtractWorkspace({ file, bytes, doc, pageCount, base, reset }: LoadedPdf) {
  useLocale();
  const selection = usePageSelection(pageCount);
  const [mode, setMode] = useState<"one" | "separate">("one");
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
    task.run(async (progress) => {
      const pages = selection.sorted;
      if (mode === "one") {
        const out = await extractPages(bytes, pages, progress);
        const label = formatPageSelection(pages).replace(/\s+/g, "").replace(/,/g, "_");
        const name = label.length <= 40 ? `${base}_${t("pages-{range}", { range: label })}.pdf` : `${base}_${t("extracted.pdf")}`;
        return [{ name, blob: pdfBlob(out) }];
      }
      // One parse of the source document, one output per selected page.
      return splitPdf(
        bytes,
        pages.map((p) => ({ start: p, end: p })),
        base,
        progress,
      );
    });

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
        <Panel title="Extract options">
          <div className="space-y-5">
            <p className="text-sm text-muted-foreground">
              Click pages to select them. Shift+click selects a range.
            </p>
            <OptionGroup label="Output">
              <Segmented
                name="extract-mode"
                value={mode}
                onChange={withReset(setMode)}
                options={[
                  { value: "one", label: "One PDF" },
                  { value: "separate", label: "One PDF per page" },
                ]}
              />
            </OptionGroup>
            <ActionArea
              task={task.state}
              actionLabel={count > 0 ? <span translate="no">{plural(count, "Extract {count} page", "Extract {count} pages")}</span> : "Extract pages"}
              onAction={run}
              disabledReason={count === 0 ? "Select at least one page." : null}
              onBack={task.reset}
              onReset={reset}
              zipName={`${base}_${t("pages.zip")}`}
            />
          </div>
        </Panel>
      }
    />
  );
}
