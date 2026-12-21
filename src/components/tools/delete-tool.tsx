"use client";

import { plural, t } from "@/i18n";
import { useLocale } from "@/use-locale";
import { useMemo } from "react";

import { createPageItems, PageGrid } from "@/components/workspace/page-grid";
import { SelectionToolbar } from "@/components/workspace/selection-toolbar";
import { ActionArea, FileSummary, Panel, WorkspaceLayout } from "@/components/workspace/shell";
import { type LoadedPdf, SinglePdfTool } from "@/components/workspace/single-pdf-tool";
import { usePageSelection } from "@/hooks/use-page-selection";
import { useTask } from "@/hooks/use-task";
import { pdfBlob } from "@/lib/files";
import { deletePages } from "@/lib/pdf/operations";

export default function DeleteTool() {
  return <SinglePdfTool>{(pdf) => <DeleteWorkspace {...pdf} />}</SinglePdfTool>;
}

function DeleteWorkspace({ file, bytes, doc, pageCount, base, reset }: LoadedPdf) {
  useLocale();
  const selection = usePageSelection(pageCount);
  const task = useTask();
  const items = useMemo(() => createPageItems(pageCount), [pageCount]);
  const count = selection.selected.size;
  const remaining = pageCount - count;

  const withReset =
    <A extends unknown[]>(fn: (...args: A) => void) =>
    (...args: A) => {
      task.reset();
      fn(...args);
    };

  const run = () =>
    task.run(async (progress) => {
      const out = await deletePages(bytes, selection.sorted, progress);
      return [{ name: `${base}_${t("edited.pdf")}`, blob: pdfBlob(out) }];
    });

  return (
    <WorkspaceLayout
      main={
        <>
          <FileSummary name={file.name} size={file.size} pageCount={pageCount} onReset={reset} disabled={task.busy} />
          <SelectionToolbar
            pageCount={pageCount}
            selected={selection.selected}
            verb="marked for deletion"
            onSelectAll={withReset(selection.selectAll)}
            onClear={withReset(selection.clear)}
            onInvert={withReset(selection.invert)}
            onReplace={withReset(selection.replace)}
          />
          <PageGrid
            doc={doc}
            items={items}
            tone="delete"
            selected={selection.selected}
            onPageClick={withReset(selection.toggle)}
          />
        </>
      }
      aside={
        <Panel title="Delete pages">
          <div className="space-y-5">
            <p className="text-sm text-muted-foreground">
              Click the pages you want to remove. Shift+click marks a range.
            </p>
            <div className="grid grid-cols-2 gap-2 text-center">
              <div className="rounded-lg bg-destructive/10 px-2 py-2.5">
                <p className="text-[11px] tracking-wide text-destructive uppercase">Removing</p>
                <p className="text-sm font-semibold tabular-nums">{count}</p>
              </div>
              <div className="rounded-lg bg-muted/60 px-2 py-2.5">
                <p className="text-[11px] tracking-wide text-muted-foreground uppercase">Remaining</p>
                <p className="text-sm font-semibold tabular-nums">{remaining}</p>
              </div>
            </div>
            <ActionArea
              task={task.state}
              actionLabel={count > 0 ? <span translate="no">{plural(count, "Delete {count} page", "Delete {count} pages")}</span> : "Delete pages"}
              onAction={run}
              disabledReason={
                count === 0
                  ? "Select the pages to delete."
                  : remaining === 0
                    ? "At least one page must remain."
                    : null
              }
              onBack={task.reset}
              onReset={reset}
              zipName={`${base}.zip`}
            />
          </div>
        </Panel>
      }
    />
  );
}
