"use client";

import { t } from "@/i18n";
import { useLocale } from "@/use-locale";
import { Message } from "@/components/workspace/message";
import { ImageIcon, X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import { Dropzone } from "@/components/workspace/dropzone";
import { DEFAULT_SCOPE, PageScopePicker, type PageScopeValue, resolveScope } from "@/components/workspace/page-scope";
import { PagePreview } from "@/components/workspace/page-preview";
import { ActionArea, FileSummary, OptionGroup, Panel, WorkspaceLayout } from "@/components/workspace/shell";
import { type LoadedPdf, SinglePdfTool } from "@/components/workspace/single-pdf-tool";
import { useTask } from "@/hooks/use-task";
import { message,
  detectImageKind,
  errorMessage,
  formatBytes,
  type ImageKind,
  looksLikeImageFile,
  pdfBlob,
  readFileBytes,
  UserFacingError,
} from "@/lib/files";
import { addImageWatermark, type ImagePosition } from "@/lib/pdf/operations";
import { cn } from "@/lib/utils";

interface WatermarkImage {
  file: File;
  bytes: Uint8Array;
  kind: ImageKind;
  url: string;
  width: number;
  height: number;
}

const GRID: ImagePosition[] = [
  "top-left",
  "top-center",
  "top-right",
  "middle-left",
  "center",
  "middle-right",
  "bottom-left",
  "bottom-center",
  "bottom-right",
];

async function loadImage(file: File): Promise<WatermarkImage> {
  if (!looksLikeImageFile(file)) throw new UserFacingError(message("“{name}” is not a PNG or JPG image.", { name: file.name }));
  const bytes = await readFileBytes(file);
  const kind = detectImageKind(bytes);
  if (!kind) throw new UserFacingError(message("“{name}” is not a valid PNG or JPG image.", { name: file.name }));
  const url = URL.createObjectURL(file);
  try {
    const { width, height } = await new Promise<{ width: number; height: number }>((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve({ width: img.naturalWidth, height: img.naturalHeight });
      img.onerror = () => reject(new UserFacingError(message("“{name}” could not be decoded. It may be damaged.", { name: file.name })));
      img.src = url;
    });
    return { file, bytes, kind, url, width, height };
  } catch (error) {
    URL.revokeObjectURL(url);
    throw error;
  }
}

export default function ImageWatermarkTool() {
  return <SinglePdfTool>{(pdf) => <ImageWatermarkWorkspace {...pdf} />}</SinglePdfTool>;
}

function ImageWatermarkWorkspace({ file, bytes, doc, pageCount, base, reset }: LoadedPdf) {
  useLocale();
  const [image, setImage] = useState<WatermarkImage | null>(null);
  const [scale, setScale] = useState(30);
  const [opacity, setOpacity] = useState(50);
  const [angle, setAngle] = useState(0);
  const [position, setPosition] = useState<ImagePosition>("center");
  const [margin, setMargin] = useState(24);
  const [scope, setScope] = useState<PageScopeValue>(DEFAULT_SCOPE);
  const task = useTask();

  // Revoke the preview URL when the image is replaced or the tool unmounts.
  useEffect(() => {
    if (!image) return;
    return () => URL.revokeObjectURL(image.url);
  }, [image]);

  const resolved = useMemo(() => resolveScope(scope, pageCount), [scope, pageCount]);
  const pages = resolved.pages ?? [];

  const set =
    <T,>(setter: (v: T) => void) =>
    (v: T) => {
      task.reset();
      setter(v);
    };

  const pickImage = async (files: File[]) => {
    const picked = files[0];
    if (!picked) return;
    try {
      const loaded = await loadImage(picked);
      task.reset();
      setImage(loaded);
    } catch (error) {
      toast.error(<Message value={errorMessage(error, "That image could not be used.")} />);
    }
  };

  const run = () =>
    task.run(async (progress) => {
      if (!image) throw new UserFacingError("Choose a watermark image first.");
      const out = await addImageWatermark(
        bytes,
        { name: image.file.name, bytes: image.bytes, kind: image.kind },
        { scale: scale / 100, opacity: opacity / 100, angle, position, margin, pages },
        progress,
      );
      return [{ name: `${base}_${t("watermarked.pdf")}`, blob: pdfBlob(out) }];
    });

  const renderOverlay = (page: { width: number; height: number }) => {
    if (!image) return null;
    const aspect = image.height / image.width;
    let w = page.width * (scale / 100);
    let h = w * aspect;
    if (h > page.height) {
      h = page.height * 0.98;
      w = h / aspect;
    }
    const m = Math.min(margin, page.width / 4, page.height / 4);
    const pctW = (w / page.width) * 100;
    const pctH = (h / page.height) * 100;
    const img = (key?: number) => (
      // eslint-disable-next-line @next/next/no-img-element -- local object URL
      <img
        key={key}
        src={image.url}
        alt=""
        className="max-w-none"
        style={{ width: `${pctW}cqw`, height: `${pctH}cqh`, opacity: opacity / 100, transform: `rotate(${-angle}deg)` }}
      />
    );
    if (position === "tiled") {
      return (
        <div
          className="absolute inset-0 grid place-items-center"
          style={{
            gridTemplateColumns: `repeat(auto-fill, ${pctW * 1.5}cqw)`,
            gridAutoRows: `${pctH * 1.5}cqh`,
          }}
        >
          {Array.from({ length: Math.min(200, Math.ceil(100 / (pctW * 1.5)) * Math.ceil(100 / (pctH * 1.5))) }, (_, i) =>
            img(i),
          )}
        </div>
      );
    }
    const [row, col] = position === "center" ? ["middle", "center"] : position.split("-");
    const cx = col === "left" ? m + w / 2 : col === "right" ? page.width - m - w / 2 : page.width / 2;
    const cy = row === "top" ? m + h / 2 : row === "bottom" ? page.height - m - h / 2 : page.height / 2;
    return (
      <div
        className="absolute"
        style={{
          left: `${(cx / page.width) * 100}%`,
          top: `${(cy / page.height) * 100}%`,
          transform: "translate(-50%, -50%)",
        }}
      >
        {img()}
      </div>
    );
  };

  return (
    <WorkspaceLayout
      main={
        <>
          <FileSummary name={file.name} size={file.size} pageCount={pageCount} onReset={reset} disabled={task.busy} />
          <div className="rounded-2xl border bg-muted/30 p-4 sm:p-8">
            <PagePreview doc={doc} pageIndex={pages[0] ?? 0} overlay={renderOverlay} />
            <p className="mt-4 text-center text-xs text-muted-foreground">
              {image ? t("Live preview of page {page}.", { page: (pages[0] ?? 0) + 1 }) : "Choose an image to see a preview."}
            </p>
          </div>
        </>
      }
      aside={
        <Panel title="Watermark options">
          <div className="space-y-5">
            <OptionGroup label="Watermark image">
              {image ? (
                <div className="flex items-center gap-3 rounded-lg border p-2">
                  <div className="checkerboard flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-md">
                    {/* eslint-disable-next-line @next/next/no-img-element -- local object URL */}
                    <img src={image.url} alt="" className="max-h-full max-w-full object-contain" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium" title={image.file.name} translate="no" dir="auto">
                      {image.file.name}
                    </p>
                    <p className="text-xs text-muted-foreground tabular-nums">
                      {image.width}×{image.height} · {formatBytes(image.file.size)}
                    </p>
                  </div>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    onClick={() => {
                      task.reset();
                      setImage(null);
                    }}
                    aria-label="Remove watermark image"
                  >
                    <X aria-hidden />
                  </Button>
                </div>
              ) : (
                <Dropzone
                  accept="image"
                  compact
                  onFiles={pickImage}
                  title="Drop a PNG or JPG"
                  description="Logo, stamp or signature"
                />
              )}
            </OptionGroup>

            <OptionGroup label="Position">
              <div className="grid grid-cols-3 gap-1.5 rounded-lg border bg-muted/40 p-1.5" role="radiogroup" dir="ltr" aria-label="Position">
                {GRID.map((pos) => (
                  <button
                    key={pos}
                    type="button"
                    role="radio"
                    aria-checked={position === pos}
                    aria-label={pos.replace("-", " ")}
                    onClick={() => set(setPosition)(pos)}
                    className={cn(
                      "flex h-8 items-center justify-center rounded-md border bg-background transition-colors",
                      position === pos ? "border-primary ring-2 ring-primary/30" : "hover:border-primary/40",
                    )}
                  >
                    <ImageIcon className={cn("size-3.5", position === pos ? "text-primary" : "text-muted-foreground/50")} aria-hidden />
                  </button>
                ))}
              </div>
              <Button
                variant={position === "tiled" ? "default" : "outline"}
                size="sm"
                className="w-full"
                onClick={() => set(setPosition)("tiled")}
                aria-pressed={position === "tiled"}
              >
                Tile across the page
              </Button>
            </OptionGroup>

            <OptionGroup label={`Size · ${scale}% of page width`}>
              <Slider value={[scale]} min={5} max={100} step={1} onValueChange={([v]) => set(setScale)(v)} aria-label="Size" />
            </OptionGroup>
            <OptionGroup label={`Opacity · ${opacity}%`}>
              <Slider value={[opacity]} min={5} max={100} step={5} onValueChange={([v]) => set(setOpacity)(v)} aria-label="Opacity" />
            </OptionGroup>
            <OptionGroup label={`Rotation · ${angle}°`}>
              <Slider value={[angle]} min={-180} max={180} step={5} onValueChange={([v]) => set(setAngle)(v)} aria-label="Rotation" />
            </OptionGroup>
            {position !== "center" && position !== "tiled" && (
              <OptionGroup label={`Margin · ${margin} pt`}>
                <Slider value={[margin]} min={0} max={96} step={2} onValueChange={([v]) => set(setMargin)(v)} aria-label="Margin" />
              </OptionGroup>
            )}
            <PageScopePicker value={scope} onChange={set(setScope)} pageCount={pageCount} error={resolved.error} />
            <ActionArea
              task={task.state}
              actionLabel="Add watermark"
              onAction={run}
              disabledReason={
                !image
                  ? "Choose a watermark image."
                  : (resolved.error ?? (pages.length === 0 ? "Choose at least one page." : null))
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
