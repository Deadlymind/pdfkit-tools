"use client";

import { t } from "@/i18n";
import { useLocale } from "@/use-locale";
import { RotateCcw, RotateCw, Undo2 } from "lucide-react";
import { useMemo, useState } from "react";

import { Button } from "@/components/ui/button";
import { createPageItems, PageGrid, type PageItem } from "@/components/workspace/page-grid";
import { SelectionToolbar } from "@/components/workspace/selection-toolbar";
import { ActionArea, FileSummary, Panel, WorkspaceLayout } from "@/components/workspace/shell";
import { type LoadedPdf, SinglePdfTool } from "@/components/workspace/single-pdf-tool";
import { usePageSelection } from "@/hooks/use-page-selection";
import { useTask } from "@/hooks/use-task";
import { pdfBlob } from "@/lib/files";
import { rotatePages } from "@/lib/pdf/operations";

export default function RotateTool() {
  return <SinglePdfTool>{(pdf) => <RotateWorkspace {...pdf} />}</SinglePdfTool>;
}

function RotateWorkspace({ file, bytes, doc, pageCount, base, reset }: LoadedPdf) {
  useLocale();
  const [rotations, setRotations] = useState<number[]>(() => new Array(pageCount).fill(0));
  const selection = usePageSelection(pageCount);
  const task = useTask();
  const baseItems = useMemo(() => createPageItems(pageCount), [pageCount]);
  // Rotations accumulate freely (e.g. 450°) so the CSS transition always turns the short way.
  const items: PageItem[] = useMemo(
    () => baseItems.map((item) => ({ ...item, rotation: rotations[item.pageIndex] })),
    [baseItems, rotations],
  );
  const changed = rotations.some((r) => r % 360 !== 0);

  const rotate = (indices: number[], delta: number) => {
    task.reset();
    setRotations((prev) => {
      const next = [...prev];
      for (const i of indices) next[i] += delta;
      return next;
    });
  };
  const all = () => Array.from({ length: pageCount }, (_, i) => i);
  const withReset =
    <A extends unknown[]>(fn: (...args: A) => void) =>
    (...args: A) => {
      task.reset();
      fn(...args);
    };

  const run = () =>
    task.run(async (progress) => {
      const out = await rotatePages(bytes, rotations, progress);
      return [{ name: `${base}_${t("rotated.pdf")}`, blob: pdfBlob(out) }];
    });

  const targets = selection.selected.size > 0 ? selection.sorted : all();
  const targetLabel = selection.selected.size > 0
    ? t("{count} of {total} selected", { count: selection.selected.size, total: pageCount })
    : t("All pages");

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
          <PageGrid
            doc={doc}
            items={items}
            selected={selection.selected}
            onPageClick={withReset(selection.toggle)}
            caption={(item) => {
              const deg = (((rotations[item.pageIndex] % 360) + 360) % 360);
              return (
                <span>
                  <span translate="no">{t("Page {page}", { page: item.pageIndex + 1 })}</span>
                  {deg !== 0 && <span className="text-primary"> · {deg}°</span>}
                </span>
              );
            }}
            renderActions={(item) => (
              <>
                <Button
                  variant="secondary"
                  size="icon-sm"
                  className="shadow-sm"
                  onClick={() => rotate([item.pageIndex], -90)}
                  aria-label={t("Rotate page {page} counter-clockwise", { page: item.pageIndex + 1 })}
                >
                  <RotateCcw aria-hidden />
                </Button>
                <Button
                  variant="secondary"
                  size="icon-sm"
                  className="shadow-sm"
                  onClick={() => rotate([item.pageIndex], 90)}
                  aria-label={t("Rotate page {page} clockwise", { page: item.pageIndex + 1 })}
                >
                  <RotateCw aria-hidden />
                </Button>
              </>
            )}
          />
        </>
      }
      aside={
        <Panel title="Rotation">
          <div className="space-y-5">
            <p className="text-sm text-muted-foreground">
              Use the arrows on a page to rotate it, or select several pages and rotate them together.
              <span translate="no" className="mt-1 block font-medium text-foreground">{targetLabel}</span>
            </p>
            <div className="grid grid-cols-2 gap-2">
              <Button variant="outline" onClick={() => rotate(targets, -90)}>
                <RotateCcw aria-hidden />
                Left 90°
              </Button>
              <Button variant="outline" onClick={() => rotate(targets, 90)}>
                <RotateCw aria-hidden />
                Right 90°
              </Button>
              <Button variant="outline" onClick={() => rotate(targets, 180)}>
                <RotateCw aria-hidden />
                180°
              </Button>
              <Button
                variant="outline"
                onClick={() => {
                  task.reset();
                  setRotations(new Array(pageCount).fill(0));
                }}
                disabled={!changed}
              >
                <Undo2 aria-hidden />
                Reset
              </Button>
            </div>
            <ActionArea
              task={task.state}
              actionLabel="Apply rotation"
              onAction={run}
              disabledReason={changed ? null : "Rotate at least one page."}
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
