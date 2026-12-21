"use client";

import { plural, t } from "@/i18n";
import { useLocale } from "@/use-locale";
import { Message } from "@/components/workspace/message";
import { ArrowDownAZ, FileText, Layers, Loader2 } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Dropzone } from "@/components/workspace/dropzone";
import { ActionArea, Panel, WorkspaceLayout } from "@/components/workspace/shell";
import { SortableFileGrid } from "@/components/workspace/sortable-file-grid";
import { validatePdfFile } from "@/hooks/use-pdf-file";
import { useTask } from "@/hooks/use-task";
import { message, pageCountLabel, baseName, errorMessage, formatBytes, pdfBlob } from "@/lib/files";
import { loadPdf, mergePdfs } from "@/lib/pdf/operations";
import { closePdfjsDocument, openPdfjsDocument, renderThumbnailUrl } from "@/lib/pdf/pdfjs";

interface MergeItem {
  id: string;
  file: File;
  bytes: Uint8Array;
  pageCount: number;
  thumbUrl: string | null;
}

let nextId = 0;

async function inspect(file: File): Promise<MergeItem> {
  const bytes = await validatePdfFile(file);
  await loadPdf(bytes, file.name); // rejects encrypted or unreadable files early
  const doc = await openPdfjsDocument(bytes);
  try {
    let thumbUrl: string | null = null;
    try {
      thumbUrl = await renderThumbnailUrl(doc, 0, 220);
    } catch {
      thumbUrl = null;
    }
    return { id: `m${nextId++}`, file, bytes, pageCount: doc.numPages, thumbUrl };
  } finally {
    void closePdfjsDocument(doc);
  }
}

export default function MergeTool() {
  useLocale();
  const [items, setItems] = useState<MergeItem[]>([]);
  const [adding, setAdding] = useState(0);
  const task = useTask();
  const resetTask = task.reset;
  const itemsRef = useRef(items);

  useEffect(() => {
    itemsRef.current = items;
  }, [items]);

  // Revoke every thumbnail URL when the tool unmounts.
  useEffect(
    () => () => {
      for (const item of itemsRef.current) if (item.thumbUrl) URL.revokeObjectURL(item.thumbUrl);
    },
    [],
  );

  const addFiles = useCallback(
    async (files: File[]) => {
      resetTask();
      setAdding((n) => n + files.length);
      for (const file of files) {
        try {
          const item = await inspect(file);
          setItems((prev) => [...prev, item]);
        } catch (error) {
          toast.error(<Message value={errorMessage(error, message("“{name}” could not be added.", { name: file.name }))} />);
        } finally {
          setAdding((n) => n - 1);
        }
      }
    },
    [resetTask],
  );

  const updateItems = (next: MergeItem[]) => {
    const keep = new Set(next.map((i) => i.id));
    for (const item of items) {
      if (!keep.has(item.id) && item.thumbUrl) URL.revokeObjectURL(item.thumbUrl);
    }
    task.reset();
    setItems(next);
  };

  const resetAll = () => updateItems([]);

  const totalPages = items.reduce((sum, i) => sum + i.pageCount, 0);
  const totalSize = items.reduce((sum, i) => sum + i.file.size, 0);

  if (items.length === 0 && adding === 0) {
    return <Dropzone accept="pdf" multiple onFiles={addFiles} />;
  }

  const merge = () =>
    task.run(async (progress) => {
      const bytes = await mergePdfs(
        items.map((i) => ({ name: i.file.name, bytes: i.bytes })),
        progress,
      );
      return [{ name: `${baseName(items[0].file.name)}_${t("merged.pdf")}`, blob: pdfBlob(bytes) }];
    });

  return (
    <WorkspaceLayout
      main={
        <>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-muted-foreground">
              Drag files to change their order. The first file appears first in the merged PDF.
            </p>
            <Button
              variant="outline"
              size="sm"
              onClick={() =>
                updateItems(
                  [...items].sort((a, b) =>
                    a.file.name.localeCompare(b.file.name, undefined, { numeric: true, sensitivity: "base" }),
                  ),
                )
              }
              disabled={items.length < 2 || task.busy}
            >
              <ArrowDownAZ aria-hidden />
              Sort by name
            </Button>
          </div>
          <SortableFileGrid
            items={items}
            onChange={updateItems}
            disabled={task.busy}
            title={(i) => i.file.name}
            renderMeta={(i) => ({
              name: i.file.name,
              detail: `${pageCountLabel(i.pageCount)} · ${formatBytes(i.file.size)}`,
            })}
            renderPreview={(i) => (
              <div className="flex aspect-square items-center justify-center p-3">
                {i.thumbUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element -- local object URL
                  <img
                    src={i.thumbUrl}
                    alt=""
                    className="max-h-full max-w-full rounded-[3px] bg-white shadow-[0_1px_3px_rgb(0_0_0/0.18)]"
                    draggable={false}
                  />
                ) : (
                  <FileText className="size-10 text-muted-foreground" aria-hidden />
                )}
              </div>
            )}
          />
          {adding > 0 && (
            <p className="flex items-center gap-2 text-sm text-muted-foreground" role="status">
              <Loader2 className="size-4 animate-spin text-primary" aria-hidden />
              <span translate="no">{plural(adding, "Reading {count} file…", "Reading {count} files…")}</span>
            </p>
          )}
          <Dropzone accept="pdf" multiple compact onFiles={addFiles} title="Add more PDF files" disabled={task.busy} />
        </>
      }
      aside={
        <Panel title="Merge summary" icon={<Layers className="size-4 text-primary" aria-hidden />}>
          <dl className="mb-4 grid grid-cols-3 gap-2 text-center">
            {[
              ["Files", items.length],
              ["Pages", totalPages],
              ["Size", formatBytes(totalSize)],
            ].map(([label, value]) => (
              <div key={label} className="min-w-0 rounded-lg bg-muted/60 px-2 py-2.5 [overflow-wrap:anywhere]">
                <dt className="text-[11px] tracking-wide text-muted-foreground uppercase">{label}</dt>
                <dd className="text-sm font-semibold tabular-nums">{value}</dd>
              </div>
            ))}
          </dl>
          <ActionArea
            task={task.state}
            actionLabel="Merge PDF"
            onAction={merge}
            disabledReason={
              adding > 0 ? "Waiting for files to finish loading…" : items.length < 2 ? "Add at least two PDF files." : null
            }
            onBack={task.reset}
            onReset={() => {
              task.reset();
              resetAll();
            }}
            zipName={t("merged.zip")}
          />
        </Panel>
      }
    />
  );
}
