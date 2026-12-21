"use client";

import { t } from "@/i18n";
import { useLocale } from "@/use-locale";
import { ArrowDownUp, ChevronLeft, ChevronRight, Undo2 } from "lucide-react";
import { useMemo, useState } from "react";

import { Button } from "@/components/ui/button";
import { createPageItems, PageGrid, type PageItem } from "@/components/workspace/page-grid";
import { ActionArea, FileSummary, Panel, WorkspaceLayout } from "@/components/workspace/shell";
import { type LoadedPdf, SinglePdfTool } from "@/components/workspace/single-pdf-tool";
import { useTask } from "@/hooks/use-task";
import { pdfBlob } from "@/lib/files";
import { reorderPages } from "@/lib/pdf/operations";

export default function OrganizeTool() {
  return <SinglePdfTool>{(pdf) => <OrganizeWorkspace {...pdf} />}</SinglePdfTool>;
}

function OrganizeWorkspace({ file, bytes, doc, pageCount, base, reset }: LoadedPdf) {
  useLocale();
  const initial = useMemo(() => createPageItems(pageCount), [pageCount]);
  const [items, setItems] = useState<PageItem[]>(initial);
  const task = useTask();

  const changed = items.some((item, i) => item.pageIndex !== i);
  const update = (next: PageItem[]) => {
    task.reset();
    setItems(next);
  };
  const move = (from: number, to: number) => {
    if (to < 0 || to >= items.length) return;
    const next = [...items];
    const [moved] = next.splice(from, 1);
    next.splice(to, 0, moved);
    update(next);
  };

  const run = () =>
    task.run(async (progress) => {
      const out = await reorderPages(
        bytes,
        items.map((i) => i.pageIndex),
        progress,
      );
      return [{ name: `${base}_${t("reordered.pdf")}`, blob: pdfBlob(out) }];
    });

  return (
    <WorkspaceLayout
      main={
        <>
          <FileSummary name={file.name} size={file.size} pageCount={pageCount} onReset={reset} disabled={task.busy} />
          <p className="text-sm text-muted-foreground">
            Drag pages to reorder them, or use the arrow buttons. Keyboard: focus a page, press Space, move with the
            arrow keys, then press Space again.
          </p>
          <PageGrid
            doc={doc}
            items={items}
            sortable
            onReorder={update}
            caption={(item, position) => (
              <span>
                <span className="text-foreground">{position + 1}</span>
                {item.pageIndex !== position && <span className="opacity-70"> · {t("was {page}", { page: item.pageIndex + 1 })}</span>}
              </span>
            )}
            renderActions={(_item, position) => (
              <>
                <Button
                  variant="secondary"
                  size="icon-sm"
                  className="shadow-sm"
                  onClick={() => move(position, position - 1)}
                  disabled={position === 0 || task.busy}
                  aria-label={t("Move page in position {position} earlier", { position: position + 1 })}
                >
                  <ChevronLeft className="rtl:rotate-180" aria-hidden />
                </Button>
                <Button
                  variant="secondary"
                  size="icon-sm"
                  className="shadow-sm"
                  onClick={() => move(position, position + 1)}
                  disabled={position === items.length - 1 || task.busy}
                  aria-label={t("Move page in position {position} later", { position: position + 1 })}
                >
                  <ChevronRight className="rtl:rotate-180" aria-hidden />
                </Button>
              </>
            )}
          />
        </>
      }
      aside={
        <Panel title="Page order">
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-2">
              <Button variant="outline" onClick={() => update([...items].reverse())} disabled={task.busy}>
                <ArrowDownUp aria-hidden />
                Reverse
              </Button>
              <Button variant="outline" onClick={() => update(initial)} disabled={!changed || task.busy}>
                <Undo2 aria-hidden />
                Reset
              </Button>
            </div>
            <ActionArea
              task={task.state}
              actionLabel="Save new order"
              onAction={run}
              disabledReason={changed ? null : "Move at least one page to change the order."}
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
