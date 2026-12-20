"use client";

import { ArrowDownAZ, Images } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Dropzone } from "@/components/workspace/dropzone";
import { ActionArea, OptionGroup, Panel, Segmented, WorkspaceLayout } from "@/components/workspace/shell";
import { SortableFileGrid } from "@/components/workspace/sortable-file-grid";
import { useTask } from "@/hooks/use-task";
import {
  baseName,
  detectImageKind,
  errorMessage,
  formatBytes,
  type ImageKind,
  looksLikeImageFile,
  pdfBlob,
  readFileBytes,
  UserFacingError,
} from "@/lib/files";
import {
  imagesToPdf,
  type MarginOption,
  type OrientationOption,
  type PageSizeOption,
} from "@/lib/pdf/operations";

interface ImageItem {
  id: string;
  file: File;
  bytes: Uint8Array;
  kind: ImageKind;
  url: string;
}

let nextId = 0;

async function readImage(file: File): Promise<ImageItem> {
  if (!looksLikeImageFile(file)) {
    throw new UserFacingError(`“${file.name}” is not a JPG or PNG image.`);
  }
  const bytes = await readFileBytes(file);
  const kind = detectImageKind(bytes);
  if (!kind) {
    throw new UserFacingError(`“${file.name}” is not a valid JPG or PNG image. It may be damaged or mislabeled.`);
  }
  return { id: `i${nextId++}`, file, bytes, kind, url: URL.createObjectURL(file) };
}

export default function ImagesToPdfTool() {
  const [items, setItems] = useState<ImageItem[]>([]);
  const [pageSize, setPageSize] = useState<PageSizeOption>("a4");
  const [orientation, setOrientation] = useState<OrientationOption>("auto");
  const [margin, setMargin] = useState<MarginOption>("small");
  const task = useTask();
  const resetTask = task.reset;
  const itemsRef = useRef(items);

  useEffect(() => {
    itemsRef.current = items;
  }, [items]);
  useEffect(
    () => () => {
      for (const item of itemsRef.current) URL.revokeObjectURL(item.url);
    },
    [],
  );

  const addFiles = useCallback(
    async (files: File[]) => {
      resetTask();
      const added: ImageItem[] = [];
      for (const file of files) {
        try {
          added.push(await readImage(file));
        } catch (error) {
          toast.error(errorMessage(error, `“${file.name}” could not be added.`));
        }
      }
      if (added.length) {
        resetTask(); // a job started while these were being read does not include them
        setItems((prev) => [...prev, ...added]);
      }
    },
    [resetTask],
  );

  const updateItems = (next: ImageItem[]) => {
    const keep = new Set(next.map((i) => i.id));
    for (const item of items) if (!keep.has(item.id)) URL.revokeObjectURL(item.url);
    resetTask();
    setItems(next);
  };

  const option = <T,>(setter: (v: T) => void) => (v: T) => {
    resetTask();
    setter(v);
  };

  if (items.length === 0) {
    return <Dropzone accept="image" multiple onFiles={addFiles} />;
  }

  const run = () =>
    task.run(async (progress) => {
      const bytes = await imagesToPdf(
        items.map((i) => ({ name: i.file.name, bytes: i.bytes, kind: i.kind })),
        { pageSize, orientation, margin },
        progress,
      );
      const name = items.length === 1 ? baseName(items[0].file.name) : "images";
      return [{ name: `${name}.pdf`, blob: pdfBlob(bytes) }];
    });

  const totalSize = items.reduce((sum, i) => sum + i.file.size, 0);

  return (
    <WorkspaceLayout
      main={
        <>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-muted-foreground">Each image becomes one page. Drag to reorder.</p>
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
              detail: `${i.kind === "jpeg" ? "JPG" : "PNG"} · ${formatBytes(i.file.size)}`,
            })}
            renderPreview={(i) => (
              <div className="checkerboard flex aspect-square items-center justify-center p-2">
                {/* eslint-disable-next-line @next/next/no-img-element -- local object URL */}
                <img
                  src={i.url}
                  alt=""
                  className="max-h-full max-w-full object-contain shadow-sm"
                  draggable={false}
                  loading="lazy"
                  decoding="async"
                />
              </div>
            )}
          />
          <Dropzone accept="image" multiple compact onFiles={addFiles} title="Add more images" disabled={task.busy} />
        </>
      }
      aside={
        <Panel title="PDF options">
          <div className="space-y-5">
            <OptionGroup label="Page size">
              <Segmented
                name="page-size"
                value={pageSize}
                onChange={option(setPageSize)}
                options={[
                  { value: "a4", label: "A4" },
                  { value: "letter", label: "Letter" },
                  { value: "legal", label: "Legal" },
                  { value: "fit", label: "Fit image", title: "Each page matches its image size" },
                ]}
              />
            </OptionGroup>
            <OptionGroup
              label="Orientation"
              hint={pageSize === "fit" ? "Not used when pages fit their image." : "Auto picks per image."}
            >
              <Segmented
                name="orientation"
                value={orientation}
                onChange={option(setOrientation)}
                options={[
                  { value: "auto", label: "Auto" },
                  { value: "portrait", label: "Portrait" },
                  { value: "landscape", label: "Landscape" },
                ]}
              />
            </OptionGroup>
            <OptionGroup label="Margin">
              <Segmented
                name="margin"
                value={margin}
                onChange={option(setMargin)}
                options={[
                  { value: "none", label: "None" },
                  { value: "small", label: "Small" },
                  { value: "large", label: "Large" },
                ]}
              />
            </OptionGroup>
            <div className="flex items-center gap-2 rounded-lg bg-muted/60 px-3 py-2 text-xs text-muted-foreground">
              <Images className="size-4 shrink-0 text-primary" aria-hidden />
              {items.length} image{items.length === 1 ? "" : "s"} · {formatBytes(totalSize)}
            </div>
            <ActionArea
              task={task.state}
              actionLabel="Convert to PDF"
              onAction={run}
              onBack={resetTask}
              onReset={() => updateItems([])}
              zipName="images.zip"
            />
          </div>
        </Panel>
      }
    />
  );
}
